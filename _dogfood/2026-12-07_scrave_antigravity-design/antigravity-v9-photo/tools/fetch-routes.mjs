// 가이드에 쓰는 장소 사이 도로 경로를 네이버 길찾기(Directions 5)에서 받아 screens/route-cache.js에 저장합니다.
// 실행: NAVER_MAP_KEY_ID=... NAVER_MAP_KEY=... node tools/fetch-routes.mjs
// 키는 환경 변수로만 넘깁니다(값은 apps/web/.env.local). 이 파일과 결과 파일에는 키가 들어가지 않습니다.
// 호출 수는 장소 n곳에 n×(n-1)번입니다. 유료 API이므로 MAX_CALLS를 넘으면 멈춥니다.
// 2026-12-08 기준: 키가 없어 한 번도 실행해 보지 못했습니다. 첫 실행 때 응답 모양을 확인해야 합니다.
import { writeFileSync } from 'node:fs';

const ENDPOINT = 'https://maps.apigw.ntruss.com/map-direction/v1/driving';
const MAX_CALLS = 30;
const MS_PER_MIN = 60000;
// 장소 id → [위도, 경도]. 바다를 건너는 제주(2)는 자동차 경로가 없어 뺍니다.
const PLACES = { 1: [37.5446, 127.0561], 5: [37.5359, 127.0018], 7: [37.5627, 126.9236], 6: [37.4492, 126.4510] };

const id = process.env.NAVER_MAP_KEY_ID, key = process.env.NAVER_MAP_KEY;
if (!id || !key) { console.error('NAVER_MAP_KEY_ID와 NAVER_MAP_KEY 환경 변수가 필요합니다.'); process.exit(1); }

const ids = Object.keys(PLACES);
const pairs = ids.flatMap(a => ids.filter(b => b !== a).map(b => [a, b]));
if (pairs.length > MAX_CALLS) { console.error(`호출 ${pairs.length}번이 상한 ${MAX_CALLS}번을 넘습니다.`); process.exit(1); }

const out = {};
for (const [a, b] of pairs) {
  const q = new URLSearchParams({ start: `${PLACES[a][1]},${PLACES[a][0]}`, goal: `${PLACES[b][1]},${PLACES[b][0]}`, option: 'traoptimal' });
  const res = await fetch(`${ENDPOINT}?${q}`, { headers: { 'x-ncp-apigw-api-key-id': id, 'x-ncp-apigw-api-key': key } });
  const data = await res.json();
  const route = data?.route?.traoptimal?.[0];
  if (!res.ok || !route) { console.error(`${a}-${b} 실패: HTTP ${res.status} ${data?.message ?? data?.error?.message ?? ''}`); continue; }
  out[`${a}-${b}`] = { km: +(route.summary.distance / 1000).toFixed(1), min: Math.round(route.summary.duration / MS_PER_MIN), path: route.path.map(([lng, lat]) => [+lat.toFixed(5), +lng.toFixed(5)]) };
  console.log(`${a}-${b} ${out[`${a}-${b}`].km}km ${out[`${a}-${b}`].min}분 ${route.path.length}점`);
}
const head = `// 장소 사이 도로 경로를 미리 받아 둔 값입니다. ${new Date().toISOString().slice(0, 10)}에 네이버 길찾기(자동차 기준)에서 받았습니다.\n// 키는 "출발id-도착id" 입니다.\n`;
writeFileSync(new URL('../screens/route-cache.js', import.meta.url), `${head}window.ROUTE_LEGS = ${JSON.stringify(out)};\n`);
console.log(`저장: ${Object.keys(out).length}/${pairs.length}구간`);
