import { expect, it } from 'vitest';
import { countInIssue, issueRange } from '@/lib/archive-issue';

it('counts local calendar month boundaries across years', () => {
  const range = issueRange(new Date(2026, 11, 31));
  const rows = [new Date(2025, 11, 1), new Date(2026, 11, 1), new Date(2026, 11, 31, 23, 59), new Date(2027, 0, 1)]
    .map(date => ({ createdAt: date.toISOString() }));
  expect(countInIssue(rows, range)).toBe(2);
});
