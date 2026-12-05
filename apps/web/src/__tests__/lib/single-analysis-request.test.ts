import { describe, it, expect, vi } from 'vitest';
import {
  prepareSingleAnalysisImage,
  singleAnalysisError,
  SINGLE_IMAGE_MAX_BASE64_LENGTH,
} from '@/lib/single-analysis-request';

const oversized = 'A'.repeat(SINGLE_IMAGE_MAX_BASE64_LENGTH + 4);

describe('single analysis transport', () => {
  it('keeps the default quality when the first copy fits', async () => {
    const encode = vi.fn().mockResolvedValue('AAAA');
    expect(await prepareSingleAnalysisImage(new File(['x'], 'a.png'), encode)).toBe('AAAA');
    expect(encode).toHaveBeenCalledTimes(1);
    expect(encode.mock.calls[0].slice(1)).toEqual([2048, 0.92]);
  });

  it('steps down until the copy fits the request limit', async () => {
    const encode = vi.fn().mockResolvedValueOnce(oversized).mockResolvedValueOnce(oversized).mockResolvedValueOnce('AAAA');
    expect(await prepareSingleAnalysisImage(new File(['x'], 'a.png'), encode)).toBe('AAAA');
    expect(encode.mock.calls.map(([, width, quality]) => [width, quality])).toEqual([[2048, 0.92], [2048, 0.85], [1600, 0.85]]);
  });

  it('stops with a clear message when no copy fits', async () => {
    const encode = vi.fn().mockResolvedValue(oversized);
    await expect(prepareSingleAnalysisImage(new File(['x'], 'a.png'), encode)).rejects.toThrow('나누어');
    expect(encode).toHaveBeenCalledTimes(5);
  });

  it('explains platform failures that carry no JSON body', async () => {
    expect(await singleAnalysisError(new Response('FUNCTION_PAYLOAD_TOO_LARGE', { status: 413 }))).toContain('용량');
    expect(await singleAnalysisError(new Response('timeout', { status: 504 }))).toContain('시간');
    expect(await singleAnalysisError(new Response(JSON.stringify({ error: '일일 체험 한도를 초과했습니다' }), { status: 429 }))).toContain('체험 한도');
    expect(await singleAnalysisError(new Response('oops', { status: 502 }))).toContain('502');
  });
});
