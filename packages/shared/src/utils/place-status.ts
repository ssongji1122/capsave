import type { PlaceInfo } from '../types/capture';
import { hasFreshCoordinates, needsGeocoding } from './place-geocoding';

/**
 * 장소 하나가 지도에서 얼마나 믿을 만한지 나눕니다.
 * - confirmed: 좌표를 받았습니다.
 * - not_found: 찾아봤지만 좌표를 받지 못했습니다.
 * - candidate: 아직 찾아보지 않았거나, 오래된 좌표라 다시 찾아야 합니다.
 */
export type PlaceStatus = 'confirmed' | 'candidate' | 'not_found';

export const PLACE_STATUS_LABELS: Record<PlaceStatus, string> = {
  confirmed: '확인됨',
  candidate: '후보',
  not_found: '못 찾음',
};

export const PLACE_STATUS_HINTS: Record<PlaceStatus, string> = {
  confirmed: '지도에서 위치를 찾았어요.',
  candidate: '사진에서 읽은 이름이에요. 아직 지도에서 확인하지 않았어요.',
  not_found: '지도에서 찾지 못했어요. 이름이나 주소를 고쳐 주세요.',
};

export function getPlaceStatus(place: PlaceInfo, now: Date): PlaceStatus {
  if (hasFreshCoordinates(place, now)) return 'confirmed';
  if (place.geocodedAt && !needsGeocoding(place, now)) return 'not_found';
  return 'candidate';
}

export function summarizePlaceStatuses(places: PlaceInfo[], now: Date): Record<PlaceStatus, number> {
  const counts: Record<PlaceStatus, number> = { confirmed: 0, candidate: 0, not_found: 0 };
  for (const place of places) counts[getPlaceStatus(place, now)] += 1;
  return counts;
}

export interface PlaceCorrection {
  name: string;
  address?: string;
}

/**
 * 사용자가 고친 이름·주소로 장소를 바꾸고, 이전 좌표와 검색 기록을 지워 다시 찾게 합니다.
 * 나머지 장소와 날짜·링크는 그대로 둡니다.
 */
export function correctPlace(places: PlaceInfo[], index: number, input: PlaceCorrection): PlaceInfo[] {
  if (!Number.isInteger(index) || index < 0 || index >= places.length) throw new Error('PLACE_INDEX_OUT_OF_RANGE');
  const name = input.name.trim();
  if (!name) throw new Error('PLACE_NAME_REQUIRED');
  const address = input.address?.trim();
  const { lat: _lat, lng: _lng, placeId: _placeId, geocodedAt: _geocodedAt, address: _address, name: _name, ...rest } =
    places[index];
  const corrected: PlaceInfo = { name, ...(address ? { address } : {}), ...rest };
  return places.map((place, i) => (i === index ? corrected : place));
}
