import { expect, it } from 'vitest';
import { nextUpcomingCapture } from '@/lib/upcoming-capture';

const today = new Date(2026, 11, 6, 23, 59);
const place = { id: 1, category: 'place' as const, title: '예약', summary: '', extractedText: '', tags: [], links: [], places: [] };

it.each(['2026-12-09', '2026.12.09', '2026년 12월 9일', '12월 9일'])('reads %s in stored analysis', date => {
  expect(nextUpcomingCapture([{ ...place, extractedText: date }], today)?.daysAway).toBe(3);
});

it('selects the closest date across places and captures, including today and day seven', () => {
  const last = { ...place, places: [{ name: '서울', date: '2026-12-13' }] };
  const first = { ...place, id: 2, summary: '오늘 일정 2026.12.06' };
  expect(nextUpcomingCapture([last], today)?.daysAway).toBe(7);
  expect(nextUpcomingCapture([last, first], today)).toEqual({ capture: first, daysAway: 0 });
});

it.each(['12/9', '12.09', '다음 주', '2026-12-14', '2026-12-05', '2026-11-36',
  '25년 12월 9일', '2025년 12월 9일', '12026-12-09', '2026-12-099', '2026-12.09',
  '2026.12.09.4', '12월 9일 또는 11일', '12월 9일~11일', '12월 8일 또는 12월 9일'])('omits invalid, out-of-window or ambiguous dates: %s', title => {
  expect(nextUpcomingCapture([{ ...place, title }], today)).toBeNull();
});

it('uses structured place dates ahead of unrelated dates in surrounding text', () => {
  expect(nextUpcomingCapture([{ ...place, title: '12월 6일 발급', places: [{ name: '서울', date: '12월 9일' }] }], today)?.daysAway).toBe(3);
});

it('matches a yearless January date across New Year and rejects impossible days', () => {
  expect(nextUpcomingCapture([{ ...place, title: '1월 2일' }], new Date(2026, 11, 30))?.daysAway).toBe(3);
  expect(nextUpcomingCapture([{ ...place, title: '2026.02.29' }], new Date(2026, 1, 28))).toBeNull();
});

it('limits free-text dates to place or travel captures', () => {
  const note = { ...place, category: 'text' as const, title: '상품 12월 9일', tags: [], links: [] };
  expect(nextUpcomingCapture([note], today)).toBeNull();
  expect(nextUpcomingCapture([{ ...note, title: '항공권 12월 9일' }], today)?.daysAway).toBe(3);
});

it('does not assemble a date from fragments in different fields', () => {
  expect(nextUpcomingCapture([{ ...place, title: '12월', summary: '9일' }], today)).toBeNull();
});
