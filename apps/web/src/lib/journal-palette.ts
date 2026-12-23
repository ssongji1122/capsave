export type Tone = { label: string; hex: string };
const SAMPLE_SIZE = 48;
const MIN_OPACITY = 128;
const CHROMA_THRESHOLD = 20;
const NEUTRAL_SPREAD = 12;
const SAND_SPREAD = 68;
const BROWN_BRIGHTNESS = 154;
const UI_WHITE = 242;
const UI_BLACK = 18;
const BIN_WIDTH = 40;
const MIN_COLOR_SHARE = 0.035;
const HUE_SECTOR = 60;
const FULL_CIRCLE = 360;
const HUES = [
  [15, '빨강'],
  [44, '주황'],
  [68, '노랑'],
  [160, '초록'],
  [195, '청록'],
  [253, '파랑'],
  [289, '보라'],
  [344, '분홍'],
  [360, '빨강'],
] as const;

function describe(r: number, g: number, b: number) {
  const high = Math.max(r, g, b),
    range = high - Math.min(r, g, b);
  if (range < NEUTRAL_SPREAD) return '무채색';
  const sector = high === r ? (g - b) / range : high === g ? (b - r) / range + 2 : (r - g) / range + 4;
  const hue = (sector * HUE_SECTOR + FULL_CIRCLE) % FULL_CIRCLE;
  if (hue >= 15 && hue < 48) {
    if (high < BROWN_BRIGHTNESS) return '갈색';
    if (range < SAND_SPREAD) return '베이지';
  }
  return HUES.find(([limit]) => hue < limit)![1];
}

// Group nearby pixels before averaging so contrasting colors don't turn into grey.
export function extractTone(pixels: Uint8ClampedArray): Tone | null {
  const bins = new Map<string, { rgb: number[]; score: number; count: number; chroma: number }>();
  let opaque = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < MIN_OPACITY) continue;
    opaque++;
    const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const high = Math.max(...rgb),
      low = Math.min(...rgb),
      chroma = high - low;
    const key = rgb.map((c) => Math.floor(c / BIN_WIDTH)).join(':');
    const bin = bins.get(key) ?? { rgb: [0, 0, 0], score: 0, count: 0, chroma: 0 };
    const matte = low > UI_WHITE || high < UI_BLACK;
    bin.score += matte ? 0.015 : 1 + chroma / CHROMA_THRESHOLD;
    bin.chroma += chroma;
    bin.count++;
    rgb.forEach((c, j) => (bin.rgb[j] += c));
    bins.set(key, bin);
  }
  const ranked = [...bins.values()].sort((a, b) => b.score - a.score);
  const peak =
    ranked.find((b) => b.count >= opaque * MIN_COLOR_SHARE && b.chroma >= CHROMA_THRESHOLD * b.count) ??
    ranked[0];
  if (!peak) return null;
  const rgb = peak.rgb.map((c) => Math.round(c / peak.count));
  return {
    label: describe(rgb[0], rgb[1], rgb[2]),
    hex: '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join(''),
  };
}

export function sampleImage(image: HTMLImageElement): Tone | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SAMPLE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  try {
    ctx.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    return extractTone(ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
  } catch {
    return null;
  }
}

export function groupTones(items: readonly { id: string; tone: Tone | null }[]) {
  const groups = new Map<string, { label: string; ids: string[]; colors: string[] }>();
  for (const { id, tone } of items) {
    if (!tone) continue;
    const group = groups.get(tone.label) ?? { label: tone.label, ids: [], colors: [] };
    group.ids.push(id);
    group.colors.push(tone.hex);
    groups.set(tone.label, group);
  }
  return [...groups.values()].sort((a, b) => b.ids.length - a.ids.length);
}
export function byDay<T extends { createdAt: string }>(items: readonly T[]) {
  const days = new Map<string, { date: Date; entries: T[] }>();
  for (const item of [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    const date = new Date(item.createdAt);
    const key = date.toDateString();
    const day = days.get(key) ?? { date, entries: [] };
    day.entries.push(item);
    days.set(key, day);
  }
  return [...days.values()];
}

export function paletteSummary(
  items: readonly { id: string; title: string; section: string }[],
  group: ReturnType<typeof groupTones>[number],
) {
  const first = items.find((x) => x.id === group.ids[0]);
  const matches = new Set(group.ids);
  const other = items.find((x) => x.section !== first?.section && matches.has(x.id));
  if (first && other && first.title.length + other.title.length <= 40) {
    return (
      '‘' +
      first.title +
      '’부터 ‘' +
      other.title +
      '’까지, 서로 다른 주제에서 ' +
      group.label +
      ' 계열을 모았어요.'
    );
  }
  return group.ids.length > 1
    ? group.label + ' 계열이 ' + group.ids.length + '장에 담겼어요.'
    : '사진마다 대표색을 하나씩 모았어요.';
}
