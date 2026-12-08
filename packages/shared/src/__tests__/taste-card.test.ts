import { expect, it } from 'vitest';
import { commonTags, cardRows } from '../utils/taste-card';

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
