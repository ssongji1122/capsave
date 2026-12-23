import { correctPlace, type PlaceCorrection, type PlaceInfo } from '@scrave/shared';

type FetchLike = (input: string, init?: RequestInit) => Promise<Pick<Response, 'ok' | 'json'>>;

export interface PlaceFixDeps {
  /** 고친 장소 목록을 계정에 저장하고, 저장된 목록을 돌려줍니다. */
  savePlaces: (captureId: number, places: PlaceInfo[]) => Promise<PlaceInfo[]>;
  serverUrl: string;
  getToken: () => Promise<string | null>;
  fetchImpl?: FetchLike;
}

/**
 * 장소 이름·주소를 고쳐 저장하고, 웹과 같은 서버 경로로 지도 좌표를 다시 찾습니다.
 * 다시 찾기가 실패해도 고친 내용은 저장된 그대로 남고 「후보」로 보입니다.
 */
export async function fixMobileCapturePlace(
  capture: { id: number; places: PlaceInfo[] },
  index: number,
  input: PlaceCorrection,
  { savePlaces, serverUrl, getToken, fetchImpl = fetch }: PlaceFixDeps,
): Promise<PlaceInfo[]> {
  const saved = await savePlaces(capture.id, correctPlace(capture.places, index, input));
  return (await requestMobileCaptureCoordinates(capture.id, { serverUrl, getToken, fetchImpl })) ?? saved;
}

/**
 * 웹과 같은 서버 경로로 캡처 한 건의 장소 좌표를 찾아 저장해 달라고 요청합니다.
 * 로그인 토큰이 없거나 실패하면 null을 돌려주고 저장 흐름을 막지 않습니다.
 */
export async function requestMobileCaptureCoordinates(
  captureId: number,
  { serverUrl, getToken, fetchImpl = fetch }: Omit<PlaceFixDeps, 'savePlaces'>,
): Promise<PlaceInfo[] | null> {
  const token = await getToken();
  if (!token) return null;
  try {
    const res = await fetchImpl(`${serverUrl.replace(/\/$/, '')}/api/geocode/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ captureId }),
    });
    if (!res.ok) return null;
    const body = await res.json();
    return Array.isArray(body?.places) ? (body.places as PlaceInfo[]) : null;
  } catch {
    return null;
  }
}
