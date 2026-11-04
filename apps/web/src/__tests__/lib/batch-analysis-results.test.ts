import { describe, expect, it } from 'vitest';
import type { AnalysisResult } from '@scrave/shared';
import { remapBatchAnalysisResults } from '@/lib/batch-analysis-results';

const result = (title: string, sourceIndices?: number[]): AnalysisResult => ({
  category: 'text',
  title,
  summary: '',
  places: [],
  extractedText: '',
  links: [],
  tags: [],
  source: 'other',
  confidence: 1,
  sourceAccountId: null,
  sourceIndices,
});

describe('remapBatchAnalysisResults', () => {
  it('maps each chunk-local image index back to the original ten-photo order', () => {
    expect(remapBatchAnalysisResults([
      result('일곱 번째', [0]),
      result('여덟 번째', [1]),
    ], [6, 7])).toEqual([
      result('일곱 번째', [6]),
      result('여덟 번째', [7]),
    ]);
  });

  it('rejects merged or missing results instead of silently losing a photo', () => {
    expect(() => remapBatchAnalysisResults([result('합쳐진 결과', [0, 1])], [3, 4]))
      .toThrow('각 사진을 따로 분석하지 못했습니다');
    expect(() => remapBatchAnalysisResults([result('한 장만', [0])], [3, 4]))
      .toThrow('각 사진을 따로 분석하지 못했습니다');
  });

  it('uses result order when the model omits source indices', () => {
    expect(remapBatchAnalysisResults([result('첫째'), result('둘째')], [8, 9]))
      .toEqual([result('첫째', [8]), result('둘째', [9])]);
  });
});
