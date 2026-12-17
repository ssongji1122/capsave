import { expect, it } from 'vitest';
import { posterColors } from '@/lib/vault-poster';

it('assigns positive and guest ids reproducibly across all five colors', () => {
  const ids = Array.from({ length: 40 }, (_, i) => i - 20);
  const colors = ids.map(id => posterColors([id])[0]);
  expect(new Set(colors)).toEqual(new Set(['sky', 'cobalt', 'charcoal', 'butter', 'forest']));
  expect(ids.map(id => posterColors([id])[0])).toEqual(colors);
});

it('advances a collision by one palette step, using the previous displayed color', () => {
  const palette = ['sky', 'cobalt', 'charcoal', 'butter', 'forest'];
  const [base, advanced, third] = posterColors([-7, -7, -7]);
  expect(advanced).toBe(palette[(palette.indexOf(base) + 1) % palette.length]);
  expect(third).toBe(base);
});
