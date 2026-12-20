// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ auth: vi.fn(), client: vi.fn(), consume: vi.fn() }));
vi.mock('@/lib/api-auth', () => ({ getAuthUserAndTouch: mocks.auth }));
vi.mock('@/lib/supabase/request-client', () => ({ createRequestClient: mocks.client }));
vi.mock('@/lib/rate-limit', () => ({ consumeSpaceBackfillLimit: mocks.consume }));
import { GET, POST } from '@/app/api/capture-space/route';

const request = (method: string) => new NextRequest('http://localhost/api/capture-space', { method });
const geminiAnswer = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));

/** 조회 조건과 저장 내용을 기록하는 최소 Supabase 대역입니다. */
function fakeClient(rows: Record<string, unknown>[]) {
  const filters: unknown[][] = [];
  const updates: { values: Record<string, unknown>; where: unknown[][] }[] = [];
  const from = () => {
    let update: (typeof updates)[number] | null = null;
    const builder: Record<string, unknown> = {
      then: (resolve: (value: unknown) => void) => resolve({ data: rows, count: rows.length, error: null }),
    };
    for (const name of ['select', 'eq', 'is', 'neq', 'not', 'like', 'lt', 'order', 'limit']) {
      builder[name] = (...args: unknown[]) => {
        (update ? update.where : filters).push([name, ...args]);
        return builder;
      };
    }
    builder.update = (values: Record<string, unknown>) => {
      update = { values, where: [] };
      updates.push(update);
      return builder;
    };
    return builder;
  };
  const download = vi.fn(async () => ({ data: new Blob(['x'], { type: 'image/png' }), error: null }));
  return { client: { from, storage: { from: () => ({ download }) } }, filters, updates };
}

describe('/api/capture-space', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    process.env.GEMINI_API_KEY = 'test-key';
    mocks.auth.mockResolvedValue({ id: 'owner' });
    mocks.consume.mockResolvedValue({ allowed: true });
  });

  it('로그인하지 않으면 조회와 분석을 모두 거절합니다', async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await GET(request('GET'))).status).toBe(401);
    expect((await POST(request('POST'))).status).toBe(401);
    expect(mocks.client).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('내 사진 중 세 번 미만 실패한 것만 셉니다', async () => {
    const { client, filters } = fakeClient([{ id: 1 }]);
    mocks.client.mockResolvedValue(client);
    const response = await GET(request('GET'));
    expect(await response.json()).toEqual({ remaining: 1, deviceOnly: 1 });
    expect(filters).toContainEqual(['eq', 'user_id', 'owner']);
    expect(filters).toContainEqual(['lt', 'space_features_attempts', 3]);
  });

  it('분석한 특징과 확인 시각을 내 캡처에만 저장합니다', async () => {
    const { client, updates } = fakeClient([{ id: 4, image_url: 'owner/a.png', space_features_attempts: 0 }]);
    mocks.client.mockResolvedValue(client);
    fetchMock.mockResolvedValue(geminiAnswer('{"spaceFeatures":["통창"]}'));
    const response = await POST(request('POST'));
    expect(await response.json()).toMatchObject({ processed: 1, failed: 0, stopped: null });
    expect(mocks.consume).toHaveBeenCalledWith('owner');
    expect(updates).toHaveLength(1);
    expect(updates[0].values).toMatchObject({ space_features: ['통창'], space_features_checked_at: expect.any(String) });
    expect(updates[0].where).toEqual([['eq', 'id', 4], ['eq', 'user_id', 'owner']]);
  });

  it('하루 한도가 차면 Gemini를 부르지 않습니다', async () => {
    const { client, updates } = fakeClient([{ id: 4, image_url: 'owner/a.png', space_features_attempts: 0 }]);
    mocks.client.mockResolvedValue(client);
    mocks.consume.mockResolvedValue({ allowed: false });
    const response = await POST(request('POST'));
    expect(await response.json()).toMatchObject({ processed: 0, stopped: 'daily-limit' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(updates).toHaveLength(0);
  });

  it('Gemini 요청 제한은 사진 실패로 남기지 않고, 사진 오류만 횟수를 올립니다', async () => {
    const { client, updates } = fakeClient([{ id: 4, image_url: 'owner/a.png', space_features_attempts: 1 }]);
    mocks.client.mockResolvedValue(client);
    fetchMock.mockResolvedValueOnce(new Response('', { status: 429 }));
    expect(await (await POST(request('POST'))).json()).toMatchObject({ stopped: 'unavailable' });
    expect(updates).toHaveLength(0);

    // 최신 모델과 대체 모델이 모두 거절해야 사진 오류로 봅니다.
    fetchMock.mockResolvedValueOnce(new Response('', { status: 400 }));
    fetchMock.mockResolvedValueOnce(new Response('', { status: 400 }));
    expect(await (await POST(request('POST'))).json()).toMatchObject({ failed: 1, stopped: null });
    expect(updates[0].values).toEqual({ space_features_attempts: 2 });
  });

  it('API 키가 없으면 사진 실패를 남기지 않고 503을 돌려줍니다', async () => {
    delete process.env.GEMINI_API_KEY;
    expect((await POST(request('POST'))).status).toBe(503);
    expect(mocks.client).not.toHaveBeenCalled();
  });
});
