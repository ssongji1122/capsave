import { describe, expect, it } from 'vitest';
import { isPendingAnalysisResult, PENDING_ANALYSIS_TAG, PENDING_ANALYSIS_TITLE } from '../ai/pending-analysis';
import { parseAnalysisResult } from '../ai/parse-result';

describe('isPendingAnalysisResult', () => {
  it('제목·태그·신뢰도 0이 모두 맞는 서버 대기 결과만 대기로 봅니다', () => {
    expect(isPendingAnalysisResult({ title: PENDING_ANALYSIS_TITLE, tags: [PENDING_ANALYSIS_TAG], confidence: 0 })).toBe(true);
    expect(isPendingAnalysisResult({ title: '카페', tags: [PENDING_ANALYSIS_TAG], confidence: 0.9 })).toBe(false);
    expect(isPendingAnalysisResult(null)).toBe(false);
  });

  it('모델 결과에 예약 태그가 들어와도 지워서 대기열을 막지 않습니다', () => {
    const parsed = parseAnalysisResult(JSON.stringify({
      category: 'text', title: PENDING_ANALYSIS_TITLE, summary: '', places: [], extractedText: '', links: [],
      tags: [PENDING_ANALYSIS_TAG, '카페'], source: 'other', confidence: 0, sourceAccountId: null,
    }));
    expect(parsed.tags).toEqual(['카페']);
    expect(isPendingAnalysisResult(parsed)).toBe(false);
  });
});
