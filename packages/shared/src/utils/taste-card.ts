const MAX_TAGS = 3;
const MIN_MATCHES = 2;
const MAX_TAG_LENGTH = 16;
const CONTACT_OR_LINK = /[@:/]|(?:\d[\s.-]*){6}|www\./i;

function cleanTag(raw: string) {
  return raw.normalize('NFKC').trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ');
}

export function commonTags(captures: readonly { id: number; tags: string[] }[]) {
  const tags = new Map<string, { label: string; count: number }>();
  const seen = new Set<number>();
  for (const capture of captures) {
    if (seen.has(capture.id)) continue;
    seen.add(capture.id);
    const counted = new Set<string>();
    for (const raw of capture.tags) {
      if (typeof raw !== 'string') continue;
      const label = cleanTag(raw);
      const key = label.toLowerCase();
      if (!label || label.length > MAX_TAG_LENGTH || CONTACT_OR_LINK.test(label) || counted.has(key))
        continue;
      counted.add(key);
      const match = tags.get(key);
      if (match) match.count++;
      else tags.set(key, { label, count: 1 });
    }
  }
  return [...tags.values()]
    .filter((tag) => tag.count >= MIN_MATCHES)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_TAGS);
}

// Portrait screenshots fit side by side. Keep the final row close in size to the first.
export function cardRows<T>(items: readonly T[]): T[][] {
  const rows = items.length <= 3 ? 1 : items.length <= 6 ? 2 : 3;
  const result: T[][] = [];
  let offset = 0;
  for (let remaining = rows; remaining > 0; remaining--) {
    const size = Math.ceil((items.length - offset) / remaining);
    result.push(items.slice(offset, offset + size));
    offset += size;
  }
  return result;
}

// One horizontal strip per row. Search the possible row breaks for at most ten photos.
const GAP = 6;
const MAX_COLUMNS = 4;
const MAX_ROWS = 4;
const MAX_ASPECT = 2.6;
const MIN_ASPECT = 0.35;
const TARGET_HEIGHT_RATIO = 1.12;
const ROW_BALANCE_WEIGHT = 0.32;
const MAX_HEIGHT_RATIO = 2;
const EXCESS_HEIGHT_WEIGHT = 6;
type Tile = { left: number; top: number; width: number; height: number };

export function arrangePhotos(ratios: readonly number[], width: number) {
  const aspects = ratios.map((r) =>
    Number.isFinite(r) && r > 0 ? Math.max(MIN_ASPECT, Math.min(r, MAX_ASPECT)) : 1,
  );
  const tiles: Tile[] = [];
  let best = { height: 0, tiles: [] as Tile[] };
  let bestScore = Infinity;
  function visit(start: number, top: number, heights: number[]) {
    if (start === aspects.length) {
      const height = top - GAP;
      const imbalance = (Math.max(...heights) - Math.min(...heights)) / width;
      const score =
        Math.abs(height / width - TARGET_HEIGHT_RATIO) +
        imbalance * ROW_BALANCE_WEIGHT +
        Math.max(0, height / width - MAX_HEIGHT_RATIO) * EXCESS_HEIGHT_WEIGHT;
      if (score < bestScore) {
        bestScore = score;
        best = { height, tiles: tiles.slice() };
      }
      return;
    }
    if (heights.length === MAX_ROWS) return;
    for (let count = 1; count <= MAX_COLUMNS && start + count <= aspects.length; count++) {
      const row = aspects.slice(start, start + count);
      const height = (width - GAP * (count - 1)) / row.reduce((sum, r) => sum + r, 0);
      let left = 0;
      for (const ratio of row) {
        tiles.push({ left, top, width: height * ratio, height });
        left += height * ratio + GAP;
      }
      visit(start + count, top + height + GAP, [...heights, height]);
      tiles.length = start;
    }
  }
  if (aspects.length) visit(0, 0, []);
  return best;
}

// The four Base83 characters after the size and contrast contain the sRGB mean.
const BASE83 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
export function averageColor(hash: string | null): string | null {
  if (!hash || hash.length < 6) return null;
  let value = 0;
  for (const char of hash.slice(2, 6)) {
    const digit = BASE83.indexOf(char);
    if (digit < 0) return null;
    value = value * BASE83.length + digit;
  }
  return value > 0xffffff ? null : '#' + value.toString(16).padStart(6, '0');
}

const THEMES = new Map([
  ['디저트', '달콤한 한입'],
  ['도넛', '동그란 달콤함'],
  ['빵', '빵 한 조각'],
  ['커피', '커피 한 잔'],
  ['카페', '카페 풍경'],
  ['여행', '여행의 장면들'],
  ['바다', '바다의 색'],
  ['서점', '책이 있는 공간'],
  ['인테리어', '머물고 싶은 공간'],
  ['건축', '공간의 표정'],
  ['패션', '옷장에 담은 색'],
  ['꽃', '꽃의 색'],
  ['풍경', '눈에 담은 풍경'],
  ['사진', '사진으로 남긴 순간'],
  ['음식', '한 접시의 기록'],
]);
const TONE_GAP = 18;
const BRIGHT_MEAN = 185;
const DARK_MEAN = 95;
const SIMILAR_CHANNEL_RANGE = 14;
export function describeTaste(
  tags: readonly { label: string; count: number }[],
  colors: readonly (string | null)[],
  photoTags?: readonly string[][],
) {
  const theme = tags.find((tag) => tag.count > colors.length / 2 && THEMES.has(tag.label));
  const title = theme ? THEMES.get(theme.label)! : 'my craves';
  // A color trend in the full selection need not hold for the photos with the leading tag.
  const scoped =
    theme && photoTags
      ? colors.filter((_, i) =>
          photoTags[i]?.some((tag) => typeof tag === 'string' && cleanTag(tag) === theme.label),
        )
      : colors;
  const total = scoped.length;
  if (total < 2 || scoped.some((color) => !color)) return { title, sentence: '' };
  const samples = scoped.map((color) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color!.slice(i, i + 2), 16));
    return { r, g, b, light: (r + g + b) / 3 };
  });
  const subject = theme && photoTags ? theme.label + ' 사진' : '고른 사진';
  const similar = (['r', 'g', 'b'] as const).every((channel) => {
    const values = samples.map((sample) => sample[channel]);
    return Math.max(...values) - Math.min(...values) <= SIMILAR_CHANNEL_RANGE;
  });
  const observations: [string, number][] = [
    ['따뜻한 색이 감돌아요', samples.filter(({ r, g, b }) => r - b >= TONE_GAP && r >= g).length],
    ['푸른빛이 감돌아요', samples.filter(({ r, g, b }) => b - r >= TONE_GAP && b >= g).length],
    ['밝은 색이 주를 이뤄요', samples.filter(({ light }) => light >= BRIGHT_MEAN).length],
    ['어두운 색이 주를 이뤄요', samples.filter(({ light }) => light <= DARK_MEAN).length],
  ];
  const tone = observations.find(([, count]) => count > total / 2);
  if (tone) {
    const [description, count] = tone;
    const scope = count === total ? '모두' : total + '장 중 ' + count + '장';
    const similarity = similar && count === total && description.includes('감돌아요') ? '비슷한 ' : '';
    return { title, sentence: subject + ' ' + scope + '에 ' + similarity + description + '.' };
  }
  if (similar) return { title, sentence: subject + ' ' + total + '장의 평균색이 서로 비슷해요.' };
  const lights = samples.map((sample) => sample.light);
  const range = Math.max(...lights) - Math.min(...lights);
  const sentence =
    range >= BRIGHT_MEAN - DARK_MEAN
      ? '밝은 사진과 어두운 사진이 뚜렷한 대비를 이뤄요.'
      : '사진마다 다른 빛과 색을 한자리에 모았어요.';
  return { title, sentence };
}
