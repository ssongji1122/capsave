import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readSingleAnalysis,
  readBatchAnalysis,
  readableServerReason,
  postAnalysis,
  ANALYSIS_UNREADABLE_RESULT,
  ANALYSIS_BUSY_ERROR,
} from '@/lib/analysis-response';

const valid = { category: 'place', title: '블루보틀 성수', summary: '', places: [], tags: [], links: [], extractedText: '', source: 'other', confidence: 1, sourceAccountId: null };

afterEach(() => vi.unstubAllGlobals());

describe('analysis response guards', () => {
  it('accepts a complete single result', () => {
    expect(readSingleAnalysis(valid)).toBe(valid);
  });

  it('rejects responses the screen cannot draw instead of crashing later', () => {
    for (const payload of [null, {}, { foo: 1 }, { ...valid, tags: undefined }, { ...valid, places: 'x' }, { ...valid, category: 'other' }, [valid]]) {
      expect(() => readSingleAnalysis(payload)).toThrow(ANALYSIS_UNREADABLE_RESULT);
    }
  });

  it('does not hand the screen a rate-limit placeholder to save', () => {
    const pending = { ...valid, category: 'text', title: '분석 대기 캡처', tags: ['분석대기'], confidence: 0 };
    expect(() => readSingleAnalysis(pending)).toThrow(ANALYSIS_BUSY_ERROR);
    expect(() => readBatchAnalysis({ results: [valid, pending] })).toThrow(ANALYSIS_BUSY_ERROR);
  });

  it('rejects empty or malformed batch results', () => {
    expect(readBatchAnalysis({ results: [valid, valid] })).toHaveLength(2);
    for (const payload of [null, {}, { results: [] }, { results: [valid, { foo: 1 }] }, { results: 'x' }]) {
      expect(() => readBatchAnalysis(payload)).toThrow(ANALYSIS_UNREADABLE_RESULT);
    }
  });

  it('keeps readable reasons and hides internal error text', () => {
    expect(readableServerReason('일일 체험 한도를 초과했습니다', 429)).toBe('일일 체험 한도를 초과했습니다');
    for (const raw of ['Gemini API error: 503', 'Empty AI response', 'Gemini API key not configured', undefined]) {
      const message = readableServerReason(raw, 502);
      expect(message).toContain('일시적인 문제');
      expect(message).toContain('502');
      expect(message).not.toMatch(/Gemini|Empty/);
    }
  });

  it('turns a dropped connection and a timeout into readable errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(postAnalysis('/api/analyze', '{}')).rejects.toThrow('인터넷 연결');

    const timeout = new Error('timed out');
    timeout.name = 'TimeoutError';
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(timeout));
    await expect(postAnalysis('/api/analyze', '{}')).rejects.toThrow('시간이 초과');
  });
});
