import { expect, it } from 'vitest';
import { commonTags, cardRows, averageColor, arrangePhotos, describeTaste } from '../utils/taste-card';

it('counts distinct captures, normalizes tags and breaks ties by selection order', () => {
  expect(
    commonTags([
      { id: 1, tags: [' #Cafe ', 'CAFE', '나무', '조명', '책'] },
      { id: 2, tags: ['cafe', '책', '조명', '나무'] },
      { id: 3, tags: ['나무'] },
    ]),
  ).toEqual([
    { label: '나무', count: 3 },
    { label: 'Cafe', count: 2 },
    { label: '조명', count: 2 },
  ]);
});
it('ignores one-offs, repeated IDs, and contact details', () => {
  const first = {
    id: 1,
    tags: ['개별', '개별', '010-1234-1234', 'me@example.com', 'https://example.org', ''],
  };
  expect(commonTags([first, first, { id: 2, tags: first.tags.slice(2) }])).toEqual([]);
});
it('keeps every image in order and balances row sizes', () => {
  for (let count = 2; count <= 10; count++) {
    const ids = Array.from({ length: count }, (_, i) => i);
    const rows = cardRows(ids);
    expect(rows.flat()).toEqual(ids);
    const lengths = rows.map((row) => row.length);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(1);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(4);
  }
});

it('fits mixed ratios without trimming, changing order or leaving empty rows', () => {
  for (let n = 2; n <= 10; n++) {
    for (const aspect of [
      Array(n).fill(0.48),
      Array(n).fill(1.5),
      [1.4, 1.6, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8].slice(0, n),
    ]) {
      const { height, tiles } = arrangePhotos(aspect, 338);
      expect(tiles).toHaveLength(n);
      expect(height).toBeLessThan(720);
      tiles.forEach((tile, i) => {
        expect(tile.width / tile.height).toBeCloseTo(aspect[i], 3);
        expect(tile.left + tile.width).toBeLessThanOrEqual(338.01);
        if (i) {
          const prev = tiles[i - 1];
          if (tile.top === prev.top) expect(tile.left).toBeGreaterThan(prev.left + prev.width);
          else expect(tile.top).toBeGreaterThan(prev.top + prev.height);
        }
      });
      expect(tiles.reduce((area, t) => area + t.width * t.height, 0) / (338 * height)).toBeGreaterThan(
        0.85,
      );
    }
  }
});
it('reads average color from BlurHash and rejects malformed data', () => {
  expect(averageColor('000000')).toBe('#000000');
  expect(averageColor('00TSUA')).toBe('#ffffff');
  expect(averageColor('!')).toBeNull();
  expect(averageColor(null)).toBeNull();
});
it('bases the caption on a majority, avoids speculative text and keeps raw labels private', () => {
  const dessert = [{ label: '디저트', count: 3 }];
  expect(describeTaste(dessert, ['#e9b481', '#a37050', '#4759a9'])).toMatchObject({
    title: '달콤한 한입',
    sentence: expect.stringContaining('따뜻한'),
  });
  expect(describeTaste([], ['#2255ee', '#314886']).sentence).toContain('푸른');
  expect(describeTaste([{ label: '홍길동', count: 2 }], [null, null])).toEqual({
    title: 'my craves',
    sentence: '',
  });
  expect(describeTaste(dessert, [null, null, null]).sentence).not.toContain('색');
  expect(describeTaste(dessert, [null, null, null, null, null, null, null]).title).toBe('my craves');
});

it('uses only the photos carrying the theme when describing its colors', () => {
  const colors = ['#ffbb88', '#ffbc73', '#4360bb', '#0151c1', '#2244ff'];
  const subjects = [['카페'], ['#카페'], ['카페'], ['바다'], ['바다']];
  expect(describeTaste([{ label: '카페', count: 3 }], colors, subjects).sentence).toBe(
    '카페 사진 3장 중 2장에 따뜻한 색이 감돌아요.',
  );
  expect(describeTaste([], colors, subjects).sentence).not.toContain('카페');
  expect(describeTaste([], ['#777777', '#888888']).sentence).not.toContain('모두이');
  expect(describeTaste([], ['#546273', '#546273']).sentence).toContain('비슷');
});
