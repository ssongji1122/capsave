import { fixMobileCapturePlace, requestMobileCaptureCoordinates } from '../place-fix';

const capture = { id: 7, places: [{ name: '돌담카페', geocodedAt: '2026-12-16T00:00:00Z' }, { name: '그대로' }] };

function deps(overrides: Partial<Parameters<typeof fixMobileCapturePlace>[3]> = {}) {
  return {
    savePlaces: jest.fn(async (_id: number, places: any[]) => places),
    serverUrl: 'https://scrave.test',
    getToken: jest.fn(async () => 'token'),
    fetchImpl: jest.fn(async () => ({ ok: true, json: async () => ({ places: [{ name: '제주 돌담 카페', address: '제주 애월읍', lat: 33.4, lng: 126.3 }, { name: '그대로' }] }) })) as any,
    ...overrides,
  };
}

it('고친 장소를 저장한 뒤 같은 계정으로 서버에 다시 찾아 달라고 합니다', async () => {
  const d = deps();
  const places = await fixMobileCapturePlace(capture, 0, { name: '제주 돌담 카페', address: '제주 애월읍' }, d);
  expect(d.savePlaces).toHaveBeenCalledWith(7, [{ name: '제주 돌담 카페', address: '제주 애월읍' }, { name: '그대로' }]);
  expect(d.fetchImpl).toHaveBeenCalledWith('https://scrave.test/api/geocode/capture', expect.objectContaining({
    method: 'POST',
    headers: expect.objectContaining({ Authorization: 'Bearer token' }),
    body: JSON.stringify({ captureId: 7 }),
  }));
  expect(places[0].lat).toBe(33.4);
});

it('다시 찾기가 실패해도 고친 이름은 저장된 그대로 돌려줍니다', async () => {
  const d = deps({ fetchImpl: jest.fn(async () => ({ ok: false, json: async () => ({}) })) as any });
  const places = await fixMobileCapturePlace(capture, 0, { name: '제주 돌담 카페' }, d);
  expect(places[0]).toEqual({ name: '제주 돌담 카페' });
});

it('로그인 토큰이 없으면 서버에 묻지 않습니다', async () => {
  const d = deps({ getToken: jest.fn(async () => null) });
  await fixMobileCapturePlace(capture, 0, { name: '제주 돌담 카페' }, d);
  expect(d.fetchImpl).not.toHaveBeenCalled();
});

it('저장 직후에도 같은 경로로 좌표를 찾아 달라고 요청합니다', async () => {
  const d = deps();
  const places = await requestMobileCaptureCoordinates(9, d);
  expect(d.fetchImpl).toHaveBeenCalledWith('https://scrave.test/api/geocode/capture', expect.objectContaining({ body: JSON.stringify({ captureId: 9 }) }));
  expect(places?.[0].lat).toBe(33.4);
});
