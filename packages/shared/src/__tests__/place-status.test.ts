import { describe, expect, it } from 'vitest';
import { correctPlace, getPlaceStatus, PLACE_STATUS_LABELS, summarizePlaceStatuses } from '../utils/place-status';

const now = new Date('2026-12-17T00:00:00Z');

describe('getPlaceStatus', () => {
  it('좌표를 받은 장소는 확인됨입니다', () => {
    expect(getPlaceStatus({ name: '해운대 카페', lat: 35.1, lng: 129.1, geocodedAt: '2026-12-10T00:00:00Z' }, now)).toBe('confirmed');
  });

  it('지오코딩 없이 들어온 좌표도 확인됨입니다', () => {
    expect(getPlaceStatus({ name: '가이드 저장 장소', lat: 37.5, lng: 127 }, now)).toBe('confirmed');
  });

  it('찾아봤지만 좌표가 없으면 못 찾음입니다', () => {
    expect(getPlaceStatus({ name: '없는 가게', geocodedAt: '2026-12-16T00:00:00Z' }, now)).toBe('not_found');
  });

  it('아직 찾아보지 않은 장소는 후보입니다', () => {
    expect(getPlaceStatus({ name: '성수 팝업' }, now)).toBe('candidate');
  });

  it('30일이 지나 좌표가 지워질 장소는 다시 찾을 후보입니다', () => {
    expect(getPlaceStatus({ name: '오래된 장소', lat: 1, lng: 2, geocodedAt: '2026-10-01T00:00:00Z' }, now)).toBe('candidate');
  });

  it('세 상태 모두 화면 문구가 있습니다', () => {
    expect(PLACE_STATUS_LABELS).toEqual({ confirmed: '확인됨', candidate: '후보', not_found: '못 찾음' });
  });
});

describe('summarizePlaceStatuses', () => {
  it('상태별 개수를 셉니다', () => {
    expect(
      summarizePlaceStatuses(
        [{ name: 'a', lat: 1, lng: 2 }, { name: 'b' }, { name: 'c', geocodedAt: '2026-12-16T00:00:00Z' }, { name: 'd' }],
        now
      )
    ).toEqual({ confirmed: 1, candidate: 2, not_found: 1 });
  });
});

describe('correctPlace', () => {
  const places = [
    { name: '잘못 읽은 이름', address: '부산', lat: 1, lng: 2, placeId: 'old', geocodedAt: '2026-12-16T00:00:00Z', date: '12.31까지' },
    { name: '그대로 둘 장소', lat: 3, lng: 4 },
  ];

  it('고친 이름과 주소를 넣고 이전 좌표와 검색 기록을 지웁니다', () => {
    const next = correctPlace(places, 0, { name: ' 해운대 블루라인 카페 ', address: ' 부산 해운대구 중동 ' });
    expect(next[0]).toEqual({ name: '해운대 블루라인 카페', address: '부산 해운대구 중동', date: '12.31까지' });
    expect(next[1]).toBe(places[1]);
  });

  it('주소를 비우면 주소 없이 이름으로만 다시 찾습니다', () => {
    expect(correctPlace(places, 0, { name: '새 이름', address: '  ' })[0]).toEqual({ name: '새 이름', date: '12.31까지' });
  });

  it('이름이 비면 고치지 않습니다', () => {
    expect(() => correctPlace(places, 0, { name: ' ', address: '' })).toThrow('PLACE_NAME_REQUIRED');
  });

  it('없는 장소 번호는 고치지 않습니다', () => {
    expect(() => correctPlace(places, 5, { name: 'x' })).toThrow('PLACE_INDEX_OUT_OF_RANGE');
  });
});
