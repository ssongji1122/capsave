import { afterEach, expect, it, vi } from 'vitest';
import { AI_FALLBACK_MODEL_ENDPOINT, AI_MODEL_ENDPOINT } from '@scrave/shared';
import { postGemini } from '@/lib/gemini';

afterEach(() => vi.restoreAllMocks());

it.each([400, 404])('최신 모델이 %i로 거절하면 확인된 버전으로 한 번만 다시 보냅니다', async (status) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const fetchImpl = vi.fn()
    .mockResolvedValueOnce(new Response('', { status }))
    .mockResolvedValueOnce(new Response('{}'));
  const response = await postGemini('k', { contents: [] }, fetchImpl);
  expect(response.status).toBe(200);
  expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual([`${AI_MODEL_ENDPOINT}?key=k`, `${AI_FALLBACK_MODEL_ENDPOINT}?key=k`]);
  expect(fetchImpl.mock.calls[1][1]).toEqual(fetchImpl.mock.calls[0][1]);
});

it.each([200, 429, 500])('%i 응답은 다시 보내지 않습니다', async (status) => {
  const fetchImpl = vi.fn().mockResolvedValue(new Response('', { status }));
  expect((await postGemini('k', {}, fetchImpl)).status).toBe(status);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
