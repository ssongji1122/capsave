import { describe, expect, it } from 'vitest';
import { extractTone, groupTones, byDay, paletteSummary } from '../lib/journal-palette';
const pixels = (...colors: number[][]) => new Uint8ClampedArray(colors.flat());
const red = [201, 44, 52, 255],
  green = [51, 110, 66, 255];
describe('저장한 자료의 색', () => {
  it('흰 여백과 투명한 영역보다 사진의 색을 우선한다', () => {
    const sample = pixels(...Array(12).fill([255, 255, 255, 255]), [30, 50, 90, 0], red, red);
    expect(extractTone(sample)).toEqual({ label: '빨강', hex: '#c92c34' });
  });
  it('유채색이 없는 원본은 무채색으로 두고 투명한 사진은 제외한다', () => {
    expect(extractTone(pixels([56, 56, 56, 255]))?.label).toBe('무채색');
    expect(extractTone(pixels([82, 10, 23, 0]))).toBeNull();
  });
  it('대표색을 사진에서 직접 가져오고 같은 계열의 다른 사진도 다시 찾는다', () => {
    const first = extractTone(pixels(green))!,
      second = extractTone(pixels([32, 80, 45, 255]))!;
    expect(first.hex).not.toBe(second.hex);
    const entries = [
      { id: 'a', tone: first },
      { id: 'b', tone: second },
      { id: 'link', tone: null },
    ];
    expect(groupTones(entries).map((g) => g.ids)).toEqual([['a', 'b']]);
    expect(groupTones(entries.slice(1))[0].ids).toEqual(['b']);
    expect(groupTones([])).toEqual([]);
  });
  it('가장 자주 저장한 색부터 누적하고 없는 자료를 세지 않는다', () => {
    const tones = [red, green, green].map((rgb, i) => ({ id: String(i), tone: extractTone(pixels(rgb)) }));
    expect(groupTones(tones).map((g) => g.ids.length)).toEqual([2, 1]);
  });
  it('같은 날짜라도 연도와 월을 구분하고 최신순으로 묶는다', () => {
    const rows = ['2025-12-01', '2026-12-01', '2026-11-01', '2026-12-01'].map((d) => ({
      createdAt: d + 'T12:00:00',
    }));
    expect(byDay(rows).map((g) => g.entries.length)).toEqual([2, 1, 1]);
  });
});
it('낮은 채도에서도 옅은 초록과 베이지를 구분한다', () => {
  expect(extractTone(pixels([169, 183, 171, 255]))?.label).toBe('초록');
  expect(extractTone(pixels([168, 153, 134, 255]))?.label).toBe('베이지');
});

it('같은 색에 속한 다른 주제의 기록만 연결한다', () => {
  const rows = [
    { id: '1', section: 'places', title: '숲길' },
    { id: '2', section: 'travel', title: '바다' },
    { id: '3', section: 'shopping', title: '스탠드' },
  ];
  const summary = paletteSummary(rows, { label: '초록', ids: ['1', '3'], colors: [] });
  expect(summary).toContain('숲길');
  expect(summary).toContain('스탠드');
  expect(summary).not.toContain('바다');
});
