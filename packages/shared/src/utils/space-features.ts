/** 사진에 보이는 공간 특징(통창·루프탑·우드톤 등)은 검색어로 쓰므로 짧은 단어 몇 개만 둡니다. */
export const SPACE_FEATURES_MAX = 6;
const SPACE_FEATURE_MAX_LENGTH = 12;

export function normalizeSpaceFeatures(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const word = item.replace(/^#+/, '').trim();
    if (!word || word.length > SPACE_FEATURE_MAX_LENGTH) continue;
    seen.add(word);
    if (seen.size === SPACE_FEATURES_MAX) break;
  }
  return [...seen];
}
