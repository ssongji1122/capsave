import type { AnalysisResult } from '@scrave/shared';

const TITLE_LIMIT = 56;
const MIN_CHARACTERS = 3;
const SCREEN_CONTROLS =
  /^(?:\d{1,2}:\d{2}|[←<>]|https?:\/\/)|팔로우|좋아요|댓글 달기|좋아합니다|더 보기|^.{0,3}(@|#)\w+/i;
const PLACE_HINT =
  /영업\s*시간|영업\s*중|매장\s*정보|길찾기|방문자\s*리뷰|네이버\s*지도|카카오\s*맵|도로명\s*주소/;
const PLACE_TYPE = /카페|맛집|식당|음식점|베이커리|미술관|전시장|공원|서점|박물관|[가-힣]+(?:로|길)\s*\d+/;

export function applyReading(original: AnalysisResult, text: string, file: File): AnalysisResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  const readable = lines.filter((line) => (line.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= MIN_CHARACTERS);
  if (!readable.length) return original;
  const candidates = readable.filter((line) => !SCREEN_CONTROLS.test(line));
  const heading = candidates.find((line) => /[가-힣]{2}/.test(line)) ?? candidates[0] ?? readable[0];
  const isPlace = PLACE_HINT.test(text) && PLACE_TYPE.test(text);
  return {
    ...original,
    title: original.title === file.name ? heading.slice(0, TITLE_LIMIT) : original.title,
    category: isPlace ? 'place' : original.category,
    extractedText: [original.extractedText, lines.join('\n')].filter(Boolean).join('\n\n'),
  };
}

export function photoMatch(text: string | undefined, query: string, title: string) {
  if (!text || !query) return;
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lines = text.split('\n');
  for (const term of terms) {
    if (title.toLowerCase().includes(term)) continue;
    const line = lines.find((value) => value.toLowerCase().includes(term));
    if (line) return { line, term };
  }
}
