import type { PlaceInfo } from '../types/capture';
import type { GuidePlace, PublicGuide } from '../types/guide';
import { getPlaceStatus } from './place-status';

/** 공유 목록은 공개 가이드 저장 규칙(2~12곳)을 그대로 따릅니다. */
export const PLACE_LIST_MIN = 2;
export const PLACE_LIST_MAX = 12;
export const NEARBY_DEFAULT_RADIUS_KM = 3;
const SLUG_PREFIX = 'my-list-';
// 링크만 알면 볼 수 있는 목록이라 추측할 수 없게 약 124비트(36진수 24자)를 씁니다.
const SLUG_RANDOM_LENGTH = 24;
// 256을 36으로 나눈 나머지 편향을 없애려고 252 이상 바이트는 버립니다.
const UNBIASED_BYTE_LIMIT = 252;
const SLUG_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const EARTH_RADIUS_M = 6_371_000;

export interface PlaceListCapture {
  id: number;
  title: string;
  summary: string;
  places: PlaceInfo[];
}

export interface ConfirmedPlace {
  place: PlaceInfo & { lat: number; lng: number };
  captureIds: number[];
  summary: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** 좌표를 받은(확인됨) 장소만 모읍니다. 같은 이름·주소는 한 번만 넣고 어느 캡처에서 왔는지 남깁니다. */
export function collectConfirmedPlaces(captures: PlaceListCapture[], now: Date): ConfirmedPlace[] {
  const byKey = new Map<string, ConfirmedPlace>();
  for (const capture of captures) {
    for (const place of capture.places) {
      if (getPlaceStatus(place, now) !== 'confirmed') continue;
      const key = `${place.name.trim()}|${place.address?.trim() ?? ''}`;
      const found = byKey.get(key);
      if (found) {
        if (!found.captureIds.includes(capture.id)) found.captureIds.push(capture.id);
        continue;
      }
      byKey.set(key, {
        place: place as ConfirmedPlace['place'],
        captureIds: [capture.id],
        summary: capture.summary || capture.title,
      });
    }
  }
  return [...byKey.values()];
}

/** randomBytes는 암호학적으로 안전한 난수(crypto.getRandomValues, expo-crypto)를 넘겨야 합니다. */
export function buildPlaceListSlug(randomBytes: (length: number) => Uint8Array): string {
  let suffix = '';
  while (suffix.length < SLUG_RANDOM_LENGTH) {
    for (const byte of randomBytes(SLUG_RANDOM_LENGTH)) {
      if (byte >= UNBIASED_BYTE_LIMIT) continue;
      suffix += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
      if (suffix.length === SLUG_RANDOM_LENGTH) break;
    }
  }
  return SLUG_PREFIX + suffix;
}

/**
 * 확인된 장소로 링크를 받은 사람이 같은 목록을 볼 수 있는 가이드를 만듭니다.
 * 인공지능 설명 없이 저장한 이름·주소·요약만 씁니다.
 */
export function buildPlaceListGuide(
  captures: PlaceListCapture[],
  { slug, title, now }: { slug: string; title: string; now: Date },
): PublicGuide {
  const confirmed = collectConfirmedPlaces(captures, now).slice(0, PLACE_LIST_MAX);
  if (confirmed.length < PLACE_LIST_MIN) throw new Error('PLACE_LIST_TOO_SMALL');
  const places: GuidePlace[] = confirmed.map(({ place, captureIds, summary }, i) => ({
    id: `place-${i + 1}`,
    sequence: i + 1,
    name: place.name,
    localName: place.name,
    category: 'food',
    address: place.address ?? '',
    coordinates: { latitude: place.lat, longitude: place.lng },
    scene: '',
    summary,
    visitWindow: '',
    practicalNote: '',
    references: [],
    sourceCaptureIds: captureIds,
    ...(place.geocodedAt ? { geocodedAt: place.geocodedAt } : {}),
  }));
  const center = {
    latitude: places.reduce((sum, p) => sum + p.coordinates.latitude, 0) / places.length,
    longitude: places.reduce((sum, p) => sum + p.coordinates.longitude, 0) / places.length,
  };
  return {
    slug,
    status: 'ready',
    title,
    eyebrow: 'SHARED LIST',
    description: `저장한 장소 ${places.length}곳을 같은 목록으로 봐요.`,
    location: places[0].address,
    countryCode: '',
    center,
    updatedAt: now.toISOString().slice(0, 10),
    curator: 'Scrave 스크레이브',
    routeEyebrow: `${places.length} PLACES`,
    routeTitle: title,
    mapLabel: 'SHARED LIST',
    connectRoute: false,
    shareTitleLines: [title],
    places,
  };
}

/** 두 지점 사이 거리(미터)를 하버사인 공식으로 셉니다. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)}m`;
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`;
}

/** 지금 위치에서 반경 안에 있는 확인된 저장 장소를 가까운 순서로 돌려줍니다. */
export function nearbySavedPlaces(
  captures: PlaceListCapture[],
  origin: LatLng,
  now: Date,
  { radiusKm = NEARBY_DEFAULT_RADIUS_KM }: { radiusKm?: number } = {},
): (ConfirmedPlace & { distanceM: number })[] {
  return collectConfirmedPlaces(captures, now)
    .map((entry) => ({ ...entry, distanceM: distanceMeters(origin, entry.place) }))
    .filter((entry) => entry.distanceM <= radiusKm * 1000)
    .sort((a, b) => a.distanceM - b.distanceM);
}
