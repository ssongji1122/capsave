import {
  buildPlaceListGuide,
  buildPlaceListSlug,
  collectConfirmedPlaces,
  nearbySavedPlaces,
  PLACE_LIST_MAX,
  type ConfirmedPlace,
  type GuideVisibility,
  type LatLng,
  type PlaceListCapture,
  type PublicGuide,
} from '@scrave/shared';

export interface SharePlaceListDeps {
  save: (guide: PublicGuide, visibility: GuideVisibility) => Promise<{ shareUrl: string }>;
  randomBytes: (length: number) => Uint8Array;
  now: Date;
}

/** 확인된 장소를 링크를 받은 사람만 보는 목록으로 저장하고 공유 주소를 돌려줍니다. */
export async function sharePlaceList(captures: PlaceListCapture[], { save, randomBytes, now }: SharePlaceListDeps): Promise<string> {
  const count = Math.min(collectConfirmedPlaces(captures, now).length, PLACE_LIST_MAX);
  const guide = buildPlaceListGuide(captures, { slug: buildPlaceListSlug(randomBytes), title: `내 저장 장소 ${count}곳`, now });
  return (await save(guide, 'unlisted')).shareUrl;
}

export interface LocationDeps {
  requestPermission: () => Promise<boolean>;
  currentPosition: () => Promise<LatLng>;
}

export type NearbyResult =
  | { status: 'ok'; places: (ConfirmedPlace & { distanceM: number })[]; origin: LatLng }
  | { status: 'denied' }
  | { status: 'failed' };

/** 사용 중일 때만 위치 권한을 묻고, 반경 안의 확인된 저장 장소를 가까운 순서로 찾습니다. 위치는 서버로 보내지 않습니다. */
export async function findNearbySaved(captures: PlaceListCapture[], radiusKm: number, deps: LocationDeps): Promise<NearbyResult> {
  if (!(await deps.requestPermission())) return { status: 'denied' };
  try {
    const origin = await deps.currentPosition();
    return { status: 'ok', origin, places: nearbySavedPlaces(captures, origin, new Date(), { radiusKm }) };
  } catch {
    return { status: 'failed' };
  }
}
