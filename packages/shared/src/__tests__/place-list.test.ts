import { describe, expect, it } from 'vitest';
import {
  buildPlaceListGuide,
  buildPlaceListSlug,
  collectConfirmedPlaces,
  distanceMeters,
  formatDistance,
  nearbySavedPlaces,
  PLACE_LIST_MIN,
} from '../utils/place-list';

const now = new Date('2026-12-17T00:00:00Z');
const fresh = '2026-12-16T00:00:00Z';
const captures = [
  { id: 1, title: '성수 카페 모음', summary: '성수 카페 두 곳', places: [
    { name: '오브젝트 성수', address: '서울 성동구', lat: 37.5446, lng: 127.0557, geocodedAt: fresh },
    { name: '후보 가게' },
  ] },
  { id: 2, title: '해운대', summary: '바다 앞 카페', places: [
    { name: '해운대 카페', address: '부산 해운대구', lat: 35.1587, lng: 129.1604, geocodedAt: fresh },
    { name: '못 찾은 곳', geocodedAt: fresh },
  ] },
  { id: 3, title: '중복', summary: '', places: [{ name: '오브젝트 성수', address: '서울 성동구', lat: 37.5446, lng: 127.0557, geocodedAt: fresh }] },
];

describe('확인된 장소 모으기', () => {
  it('좌표를 받은 장소만, 같은 이름·주소는 한 번만 모읍니다', () => {
    const places = collectConfirmedPlaces(captures, now);
    expect(places.map((p) => p.place.name)).toEqual(['오브젝트 성수', '해운대 카페']);
    expect(places[0].captureIds).toEqual([1, 3]);
  });
});

describe('장소 목록 공유', () => {
  it('확인된 장소로 링크로 볼 수 있는 목록을 만듭니다', () => {
    const guide = buildPlaceListGuide(captures, { slug: 'my-list-abcdefghij', title: '내 저장 장소', now });
    expect(guide.slug).toBe('my-list-abcdefghij');
    expect(guide.places).toHaveLength(2);
    expect(guide.places[0]).toMatchObject({ name: '오브젝트 성수', address: '서울 성동구', coordinates: { latitude: 37.5446, longitude: 127.0557 }, sourceCaptureIds: [1, 3], sequence: 1 });
    expect(guide.connectRoute).toBe(false);
    expect(guide.description).toContain('2곳');
  });

  it('확인된 장소가 둘보다 적으면 만들지 않습니다', () => {
    expect(PLACE_LIST_MIN).toBe(2);
    expect(() => buildPlaceListGuide([captures[0]], { slug: 'my-list-abcdefghij', title: 'x', now })).toThrow('PLACE_LIST_TOO_SMALL');
  });

  it('12곳까지만 담습니다', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ id: i + 10, title: '', summary: '', places: [{ name: `장소 ${i}`, lat: 37 + i / 100, lng: 127, geocodedAt: fresh }] }));
    expect(buildPlaceListGuide(many, { slug: 'my-list-abcdefghij', title: 'x', now }).places).toHaveLength(12);
  });

  it('추측하기 어려운 24자 주소를 편향 없이 만듭니다', () => {
    const slug = buildPlaceListSlug((n) => new Uint8Array(Array.from({ length: n }, (_, i) => i)));
    expect(slug).toBe('my-list-abcdefghijklmnopqrstuvwx');
    expect(slug).toMatch(/^my-list-[a-z0-9]{24}$/);
  });

  it('252 이상인 바이트는 버리고 다시 뽑습니다', () => {
    let calls = 0;
    const slug = buildPlaceListSlug((n) => new Uint8Array(n).fill(calls++ === 0 ? 255 : 1));
    expect(calls).toBe(2);
    expect(slug).toBe('my-list-' + 'b'.repeat(24));
  });
});

describe('근처 저장 장소', () => {
  it('두 지점 사이 거리를 미터로 셉니다', () => {
    expect(Math.round(distanceMeters({ lat: 37.5446, lng: 127.0557 }, { lat: 37.5446, lng: 127.0557 }))).toBe(0);
    const km = distanceMeters({ lat: 37.5665, lng: 126.978 }, { lat: 35.1796, lng: 129.0756 }) / 1000;
    expect(km).toBeGreaterThan(320);
    expect(km).toBeLessThan(330);
  });

  it('지금 위치에서 가까운 순서로, 반경 안의 확인된 장소만 보여 줍니다', () => {
    const near = nearbySavedPlaces(captures, { lat: 37.545, lng: 127.056 }, now, { radiusKm: 5 });
    expect(near.map((n) => n.place.name)).toEqual(['오브젝트 성수']);
    expect(near[0].distanceM).toBeLessThan(100);
    const all = nearbySavedPlaces(captures, { lat: 37.545, lng: 127.056 }, now, { radiusKm: 1000 });
    expect(all.map((n) => n.place.name)).toEqual(['오브젝트 성수', '해운대 카페']);
  });

  it('거리를 읽기 쉽게 적습니다', () => {
    expect(formatDistance(80)).toBe('80m');
    expect(formatDistance(1234)).toBe('1.2km');
    expect(formatDistance(25400)).toBe('25km');
  });
});
