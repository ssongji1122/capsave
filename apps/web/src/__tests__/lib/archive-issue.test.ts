import { expect, it } from 'vitest';
import { countInIssue, groupBySavedMonth, issueRange } from '@/lib/archive-issue';

it('counts local calendar month boundaries across years', () => {
  const range = issueRange(new Date(2026, 11, 31));
  const rows = [new Date(2025, 11, 1), new Date(2026, 11, 1), new Date(2026, 11, 31, 23, 59), new Date(2027, 0, 1)]
    .map(date => ({ createdAt: date.toISOString() }));
  expect(countInIssue(rows, range)).toBe(2);
});

it('groups the recent list by local year and month without changing card order', () => {
  const rows = [
    new Date(2027, 0, 1, 0, 1), new Date(2026, 11, 31, 23, 59),
    new Date(2026, 11, 1), new Date(2025, 11, 1),
  ].map((date, id) => ({ createdAt: date.toISOString(), id }));
  expect(groupBySavedMonth(rows)).toEqual([
    { key: '2027-1', label: '1월', items: [rows[0]] },
    { key: '2026-12', label: '12월', items: [rows[1], rows[2]] },
    { key: '2025-12', label: '12월', items: [rows[3]] },
  ]);
});

it('keeps undated legacy captures and omits empty months', () => {
  const undated = { createdAt: '' };
  expect(groupBySavedMonth([undated])).toEqual([{ key: 'undated', label: '날짜 미상', items: [undated] }]);
  expect(groupBySavedMonth([])).toEqual([]);
});
