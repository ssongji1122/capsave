import { afterEach, describe, it, expect, vi } from 'vitest';
import type { AnalysisResult } from '@scrave/shared';
import {
  prepareBatchAnalysisChunks,
  offsetChunkResults,
  analyzeBatchFiles,
  batchAnalysisError,
  BATCH_REQUEST_MAX_BYTES,
} from '@/lib/batch-analysis-request';

const files = (count: number) => Array.from({ length: count }, (_, i) => new File(['x'], `${i}.png`));
const result = (sourceIndices?: number[]) => ({ category: 'text', title: 't', summary: '', places: [], extractedText: '', links: [], tags: [], source: 'other', confidence: 1, sourceAccountId: null, ...(sourceIndices && { sourceIndices }) }) as AnalysisResult;
// 실제 화면 캡처 한 장의 분석용 사본 크기(약 1.2 MB)입니다.
const SCREENSHOT = 'A'.repeat(1_200_000);

afterEach(() => vi.unstubAllGlobals());

describe('batch analysis transport', () => {
  it('keeps one request when everything fits', async () => {
    const chunks = await prepareBatchAnalysisChunks(files(3), vi.fn().mockResolvedValue('AAAA'));
    expect(chunks).toEqual([{ startIndex: 0, images: ['AAAA', 'AAAA', 'AAAA'] }]);
  });

  it('splits seven full-quality screenshots into requests under the limit instead of failing', async () => {
    const encode = vi.fn().mockResolvedValue(SCREENSHOT);
    const chunks = await prepareBatchAnalysisChunks(files(7), encode);
    expect(encode).toHaveBeenCalledTimes(7);
    expect(chunks.map((c) => [c.startIndex, c.images.length])).toEqual([[0, 3], [3, 3], [6, 1]]);
    for (const chunk of chunks) {
      expect(JSON.stringify({ images: chunk.images }).length).toBeLessThanOrEqual(BATCH_REQUEST_MAX_BYTES);
    }
  });

  it('gives an image that fills a request on its own a request of its own', async () => {
    const encode = vi.fn().mockResolvedValueOnce('A'.repeat(BATCH_REQUEST_MAX_BYTES - 20)).mockResolvedValue('AAAA');
    const chunks = await prepareBatchAnalysisChunks(files(3), encode);
    expect(chunks.map((c) => [c.startIndex, c.images.length])).toEqual([[0, 1], [1, 2]]);
  });

  it('rejects empty and oversized selections', async () => {
    await expect(prepareBatchAnalysisChunks([], vi.fn())).rejects.toThrow('1~10장');
    await expect(prepareBatchAnalysisChunks(files(11), vi.fn())).rejects.toThrow('1~10장');
  });

  it('renumbers source images to the whole selection', () => {
    const chunk = { startIndex: 3, images: ['a', 'b', 'c'] };
    expect(offsetChunkResults([result([0, 2]), result([1])], chunk).map((r) => r.sourceIndices)).toEqual([[3, 5], [4]]);
    expect(offsetChunkResults([result(), result(), result(), result()], chunk).map((r) => r.sourceIndices)).toEqual([[3], [4], [5], [5]]);
  });

  it('sends the requests in order and merges the results', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [result([0, 1]), result([2])] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [result([0])] })));
    vi.stubGlobal('fetch', fetchMock);
    const merged = await analyzeBatchFiles(files(4), vi.fn().mockResolvedValue(SCREENSHOT));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).images).toHaveLength(3);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).images).toHaveLength(1);
    expect(merged.map((r) => r.sourceIndices)).toEqual([[0, 1], [2], [3]]);
  });

  it('stops at the first failed request with its reason', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [result([0])] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: '일일 체험 한도를 초과했습니다' }), { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(analyzeBatchFiles(files(6), vi.fn().mockResolvedValue(SCREENSHOT))).rejects.toThrow('체험 한도');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries a request once when the server stumbles, then keeps going', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: '필수 필드가 누락되었습니다.' }), { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [result([0])] })));
    vi.stubGlobal('fetch', fetchMock);
    const merged = await analyzeBatchFiles(files(1), vi.fn().mockResolvedValue('AAAA'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(merged.map((r) => r.sourceIndices)).toEqual([[0]]);
  });

  it('gives up after the second server failure and does not retry refusals', async () => {
    const failing = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ error: '필수 필드가 누락되었습니다.' }), { status: 500 }));
    vi.stubGlobal('fetch', failing);
    await expect(analyzeBatchFiles(files(1), vi.fn().mockResolvedValue('AAAA'))).rejects.toThrow('필수 필드');
    expect(failing).toHaveBeenCalledTimes(2);

    const refused = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ error: '일일 체험 한도를 초과했습니다' }), { status: 429 }));
    vi.stubGlobal('fetch', refused);
    await expect(analyzeBatchFiles(files(1), vi.fn().mockResolvedValue('AAAA'))).rejects.toThrow('체험 한도');
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('explains plaintext platform failures', async () => {
    expect(await batchAnalysisError(new Response('FUNCTION_PAYLOAD_TOO_LARGE', { status: 413 }))).toContain('용량');
    expect(await batchAnalysisError(new Response('timeout', { status: 504 }))).toContain('시간');
    expect(await batchAnalysisError(new Response(JSON.stringify({ error: '일일 체험 한도를 초과했습니다' }), { status: 429 }))).toContain('체험 한도');
  });
});
