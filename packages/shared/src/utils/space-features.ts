/** 사진에 보이는 공간 특징(통창·루프탑·우드톤 등)은 검색어로 쓰므로 짧은 단어 몇 개만 둡니다. */
export const SPACE_FEATURES_MAX = 6;
const SPACE_FEATURE_MAX_LENGTH = 12;
/** 같은 뜻의 다른 표기를 하나로 모아 검색에서 빠지지 않게 합니다. */
const SPACE_FEATURE_ALIASES: Record<string, string> = { 쇼파: '소파', 현대적: '모던', 카페트: '카펫' };

export function normalizeSpaceFeatures(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const word = item.replace(/^#+/, '').trim();
    if (!word || word.length > SPACE_FEATURE_MAX_LENGTH) continue;
    seen.add(SPACE_FEATURE_ALIASES[word] ?? word);
    if (seen.size === SPACE_FEATURES_MAX) break;
  }
  return [...seen];
}
