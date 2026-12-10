// Cloudflare Pages 함수: 넣은 사진을 Claude로 읽어 제목·분류·요약·값·장소를 돌려줍니다(tools/serve.py의 /api/analyze와 같은 일).
// 키는 Pages 비밀값 ANTHROPIC_API_KEY에서만 읽고 화면 코드로 내보내지 않습니다.
// Cloudflare Access 로그인을 통과한 요청만 받습니다. Access 설정(ACCESS_TEAM, ACCESS_AUD)이 없으면 분석을 열지 않습니다.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-5';
const MAX_BODY = 4 * 1024 * 1024; // 요청 크기 상한(사진은 화면에서 긴 변 1000px로 줄여 보냅니다)
const MAX_TOKENS = 4000;
const CERTS_TTL_MS = 60 * 60 * 1000;
const DAILY_CAP = 40; // 하루(한국 시간) 분석 호출 상한. 로컬 서버의 MAX_CALLS와 같은 비용 상한입니다
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const CATEGORIES = ['갈 곳', '여행', '궁금한 정보', '물건', '기타'];
const PROMPT =
  '사용자가 저장한 캡처 사진입니다. 사진에 실제로 보이는 내용만 정리하세요. ' +
  '보이지 않는 가격·주소·영업시간·예약번호는 만들지 말고 비워 두세요. ' +
  'title은 이 캡처를 다시 찾을 때 쓸 짧은 이름(20자 안), summary는 무엇인지 한두 문장(해요체), ' +
  'facts는 사진에 적힌 가격·시간·예약번호·연락처 같은 값, places는 사진에 이름이나 주소가 보이는 장소입니다.';
const PAIR = (a, b) => ({ type: 'object', properties: { [a]: { type: 'string' }, [b]: { type: 'string' } }, required: [a, b], additionalProperties: false });
const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    category: { type: 'string', enum: CATEGORIES },
    summary: { type: 'string' },
    facts: { type: 'array', items: PAIR('key', 'value') },
    places: { type: 'array', items: PAIR('name', 'address') },
  },
  required: ['title', 'category', 'summary', 'facts', 'places'],
  additionalProperties: false,
};

const json = (code, obj) => new Response(JSON.stringify(obj), { status: code, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// Access가 붙여 주는 로그인 증표(JWT)를 팀의 공개 키로 확인합니다
let certs = null;
async function accessKeys(team) {
  if (certs && certs.team === team && Date.now() - certs.at < CERTS_TTL_MS) return certs.keys;
  const r = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  const { keys } = await r.json();
  certs = { team, at: Date.now(), keys };
  return keys;
}
const b64urlBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
async function verifyAccess(request, env) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return false;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return false;
  const [h, p, sig] = token.split('.');
  if (!h || !p || !sig) return false;
  const header = JSON.parse(new TextDecoder().decode(b64urlBytes(h)));
  const payload = JSON.parse(new TextDecoder().decode(b64urlBytes(p)));
  const jwk = (await accessKeys(env.ACCESS_TEAM)).find(k => k.kid === header.kid);
  if (!jwk) return false;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  return ok && aud.includes(env.ACCESS_AUD) && payload.iss === `https://${env.ACCESS_TEAM}.cloudflareaccess.com` && payload.exp * 1000 > Date.now();
}

export async function onRequestPost({ request, env }) {
  if (!(await verifyAccess(request, env))) return json(403, { error: 'login' });
  if (!env.ANTHROPIC_API_KEY) return json(503, { error: 'no-key' });
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return json(413, { error: 'too-large' });
  const body = await request.text();
  if (body.length > MAX_BODY) return json(413, { error: 'too-large' });
  let image;
  try { ({ image } = JSON.parse(body)); } catch { return json(400, { error: 'badjson' }); }
  if (typeof image !== 'string' || !image.startsWith('data:image/') || image.length > MAX_BODY) return json(400, { error: 'noimage' });
  // 하루 호출 수를 D1에서 한 문장으로 더하고 확인합니다. 상한에 닿았으면 더하지 않고 행도 돌려주지 않으므로 동시 요청에도 넘지 않습니다
  if (!env.USAGE_DB) return json(503, { error: 'no-key' });
  const day = new Date(Date.now() + KST_OFFSET_MS).toISOString().slice(0, 10);
  const row = await env.USAGE_DB.prepare('INSERT INTO usage (day, n) VALUES (?1, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1 WHERE n < ?2 RETURNING n').bind(day, DAILY_CAP).first();
  if (!row) return json(429, { error: 'limit' });
  const used = row.n - 1;
  const [head, b64] = image.split(',', 2);
  const media = head.split(';')[0].split(':')[1];
  try {
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    // 안전 분류기가 거절하면 서버가 다른 모델로 다시 돌립니다(fallbacks default)
    const res = await client.beta.messages.create({
      model: MODEL,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      max_tokens: MAX_TOKENS,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: media, data: b64 } },
        { type: 'text', text: PROMPT },
      ] }],
    });
    if (res.stop_reason === 'refusal') return json(422, { error: 'refusal' });
    const text = res.content.find(b => b.type === 'text').text;
    console.log(`[analyze] ${used + 1}/${DAILY_CAP} in=${res.usage.input_tokens} out=${res.usage.output_tokens}`);
    return json(200, JSON.parse(text));
  } catch (e) {
    console.log('[analyze] error', e.status || '', e.message);
    return json(502, { error: 'upstream' });
  }
}
