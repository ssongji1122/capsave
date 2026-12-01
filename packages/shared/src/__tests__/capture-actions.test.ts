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

describe('실제 스크린샷에서 나온 행동', () => {
  const base = { summary: '', links: [] as string[], tags: [] as string[], places: [] as never[] };

  it('저장한 날보다 앞선 날짜(원글 작성일)는 일정 행동으로 만들지 않습니다', () => {
    const actions = extractCaptureActions({
      ...base,
      title: '초보와 고수의 프롬프트 차이',
      extractedText: '원글 X @calebfahlgren · 2026.11.12',
      createdAt: '2026-12-01T01:00:00.000Z',
    });
    expect(actions.some((a) => a.kind === 'date')).toBe(false);
    expect(pickPrimaryAction(actions)?.kind).toBe('search_naver');
  });

  it('저장한 날 이후 날짜는 그대로 일정 행동이 됩니다', () => {
    const actions = extractCaptureActions({
      ...base,
      title: '전시',
      extractedText: '전시 기간 2026.12.20',
      createdAt: '2026-12-01T01:00:00.000Z',
    });
    expect(actions.find((a) => a.kind === 'date')?.value).toBe('2026-12-20');
  });

  it('모바일 DB의 현지 시각 문자열도 저장한 날로 읽습니다', () => {
    const actions = extractCaptureActions({
      ...base,
      title: '영상',
      extractedText: '2026.11.30 업로드 · 2026.12.01 공개',
      createdAt: '2026-12-01 09:30:00',
    });
    expect(actions.filter((a) => a.kind === 'date').map((a) => a.value)).toEqual(['2026-12-01']);
  });

  it('해외 주소는 구글 지도, 한글 주소는 네이버 지도로 열고 지도를 검색보다 먼저 고릅니다', () => {
    const overseas = extractCaptureActions({
      ...base,
      title: '비트윈 아워스 커피',
      extractedText: '',
      places: [{ name: 'Between Hours Coffee', address: '421 Casa Clementi' }] as never[],
    });
    const map = overseas.find((a) => a.kind === 'address');
    expect(map?.href).toBe('https://www.google.com/maps/search/?api=1&query=Between%20Hours%20Coffee%20421%20Casa%20Clementi');
    expect(pickPrimaryAction(overseas)).toBe(map);

    const local = extractCaptureActions({
      ...base,
      title: '성수 카페',
      extractedText: '',
      places: [{ name: '성수소바', address: '서울 성동구 연무장길 45' }] as never[],
    });
    expect(local.find((a) => a.kind === 'address')?.href).toMatch(/^https:\/\/map\.naver\.com\/v5\/search\//);
  });
});
