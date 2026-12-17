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
  const token = await getToken();
  if (!token) return saved;
  try {
    const res = await fetchImpl(`${serverUrl.replace(/\/$/, '')}/api/geocode/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ captureId: capture.id }),
    });
    if (!res.ok) return saved;
    const body = await res.json();
    return Array.isArray(body?.places) ? (body.places as PlaceInfo[]) : saved;
  } catch {
    return saved;
  }
}
