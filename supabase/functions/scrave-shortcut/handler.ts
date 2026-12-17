import { readScreenshotText } from '../../../packages/shared/src/utils/screenshot-reading.ts';

type Send = (path: string, init: RequestInit) => Promise<Response>;
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_TEXT = 32000;
const MAX_BODY = Math.ceil(MAX_IMAGE / 3) * 4 + MAX_TEXT * 6;
const PNG = [137, 80, 78, 71, 13, 10, 26, 10];
const INVALID = 'Scrave 연결을 확인해 주세요.';
const FAILED = '저장을 확인하지 못했어요. 보관함을 확인해 주세요.';

function reply(status: number, message: string) {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
async function digest(input: Uint8Array<ArrayBuffer>) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
async function payload(request: Request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY || !request.body) return;
  const stream = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  while (true) {
    const { done, value } = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await stream.cancel();
      return;
    }
    chunks.push(value as Uint8Array<ArrayBuffer>);
  }
  const data = JSON.parse(await new Blob(chunks).text());
  if (typeof data?.image !== 'string' || (data.text != null && typeof data.text !== 'string')) return;
  const text = (data.text || '').replaceAll('\0', '').slice(0, MAX_TEXT);
  const binary = atob(data.image);
  if (binary.length > MAX_IMAGE || binary.length < 32) return;
  const bytes = Uint8Array.from(binary, (x) => x.charCodeAt(0));
  const png = PNG.every((v, i) => bytes[i] === v) && binary.slice(12, 16) === 'IHDR' &&
    binary.slice(-8, -4) === 'IEND';
  const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.at(-2) === 255 &&
    bytes.at(-1) === 217;
  if (!png && !jpg) return;
  return { bytes, text, ext: png ? 'png' : 'jpg', type: png ? 'image/png' : 'image/jpeg' };
}
export async function handle(request: Request, send: Send) {
  if (request.method !== 'POST') return reply(405, 'POST');
  const key = request.headers.get('x-scrave-key')?.trim();
  if (!key || !/^sc1_[a-f0-9]{64}$/.test(key)) return reply(401, INVALID);
  try {
    const hash = await digest(new TextEncoder().encode(key));
    const auth = await send(
      '/rest/v1/shortcut_connections?select=user_id&key_hash=eq.' + hash + '&expires_at=gt.now&limit=1',
      { method: 'GET' },
    );
    if (!auth.ok) return reply(503, FAILED);
    const owner = (await auth.json())[0]?.user_id;
    if (!owner || !/^[a-f0-9-]{36}$/.test(owner)) return reply(401, INVALID);
    const input = await payload(request).catch(() => undefined);
    if (!input) return reply(400, '5MB 이하의 PNG 또는 JPEG 화면을 보내 주세요.');
    const path = owner + '/' + crypto.randomUUID() + '_' + await digest(input.bytes) + '.' + input.ext;
    const storage = '/storage/v1/object/captures/' + path;
    const upload = await send(storage, {
      method: 'POST',
      headers: { 'content-type': input.type, 'x-upsert': 'false' },
      body: input.bytes,
    });
    if (!upload.ok) return reply(502, FAILED);
    const reading = readScreenshotText(input.text);
    const write = await send('/rest/v1/rpc/save_shortcut_capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_hash: hash,
        p_path: path,
        p_title: reading?.title || '아이폰 캡처',
        p_text: reading?.text || input.text,
        p_category: reading?.isPlace ? 'place' : 'text',
      }),
    });
    // On a transport failure the transaction may have committed. Never remove a live image.
    const status = write.ok ? await write.json() : write.status < 500 ? 'rejected' : 'unknown';
    if (status === 'saved') {
      return reply(200, reading ? 'Scrave에 저장했어요.' : '글을 찾지 못해 사진만 저장했어요.');
    }
    if (['duplicate', 'full', 'invalid', 'rejected'].includes(status)) {
      const cleanup = await send(storage, { method: 'DELETE' });
      if (!cleanup.ok) return reply(502, FAILED);
    }
    if (status === 'duplicate') return reply(200, '보관함에 있는 사진이에요.');
    if (status === 'full') return reply(409, '보관함이 가득 찼어요.');
    if (status === 'invalid') return reply(401, INVALID);
    return reply(502, FAILED);
  } catch {
    return reply(503, FAILED);
  }
}
