import { describe, expect, it } from 'vitest';
import { extractCaptureActions, pickPrimaryAction, type CaptureActionItem } from '../utils/capture-actions';

function action(kind: CaptureActionItem['kind'], href?: string): CaptureActionItem {
  return { id: kind, kind, label: kind, value: kind, href };
}

describe('pickPrimaryAction', () => {
  const candidates = [
    action('search_naver', 'https://example.org/search'),
    action('date', 'https://example.org/calendar'),
    action('phone', 'tel:0212345678'),
    action('link', 'https://example.org'),
  ];

  it('prefers link, phone, date, then Naver search regardless of input order', () => {
    candidates.forEach((expected, index) => {
      expect(pickPrimaryAction(candidates.slice(0, index + 1))).toBe(expected);
    });
  });

  it('skips actions without a destination and excludes unsupported kinds', () => {
    expect(pickPrimaryAction([action('link'), candidates[2]])).toBe(candidates[2]);
    expect(pickPrimaryAction([action('phone', ''), action('search_google', 'https://example.org')])).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(pickPrimaryAction([])).toBeNull();
  });
});

describe('extractCaptureActions — 장소에 붙은 링크', () => {
  const base = { title: '카페', summary: '', extractedText: '', links: [], tags: [] };
  it('장소 안의 예약 링크를 원문 링크 행동으로 꺼내고, 서버가 만든 검색 링크는 넣지 않습니다', () => {
    const actions = extractCaptureActions({
      ...base,
      places: [{ name: '성수 로우키 커피', address: null, links: [
        'https://booking.naver.com/lowkey',
        'https://search.naver.com/search.naver?query=%EC%84%B1%EC%88%98',
      ] }],
    } as never);
    const links = actions.filter((a) => a.kind === 'link');
    expect(links.map((a) => a.href)).toEqual(['https://booking.naver.com/lowkey']);
    expect(links[0].label).toBe('성수 로우키 커피 링크 열기');
    expect(pickPrimaryAction(actions)?.href).toBe('https://booking.naver.com/lowkey');
  });
});
