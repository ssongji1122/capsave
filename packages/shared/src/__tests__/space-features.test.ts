import { describe, expect, it } from 'vitest';
import { normalizeSpaceFeatures, SPACE_FEATURES_MAX } from '../utils/space-features';
import { parseAnalysisResult } from '../ai/parse-result';
import { mapCaptureToRow, mapRowToCapture } from '../supabase/mappers';
import { SPACE_FEATURES_PROMPT, SYSTEM_PROMPT } from '../ai/prompts';

describe('사진 속 공간 특징', () => {
  it('짧은 단어만 남기고 # 과 중복을 지우며 6개까지 둡니다', () => {
    expect(SPACE_FEATURES_MAX).toBe(6);
    expect(normalizeSpaceFeatures(['#통창', '통창', ' 루프탑 ', '', 3, '우드톤', '좌식', '오션뷰', '높은 층고', '테라스', '너무 길어서 검색어가 될 수 없는 설명 문장'])).toEqual(['통창', '루프탑', '우드톤', '좌식', '오션뷰', '높은 층고']);
    expect(normalizeSpaceFeatures('통창')).toEqual([]);
  });

  it('같은 뜻의 다른 표기를 하나로 모읍니다', () => {
    expect(normalizeSpaceFeatures(['쇼파', '소파', '현대적', '카페트'])).toEqual(['소파', '모던', '카펫']);
  });

  it('새로 저장할 때와 다시 분석할 때 같은 조명 기준을 씁니다', () => {
    for (const prompt of [SYSTEM_PROMPT, SPACE_FEATURES_PROMPT]) expect(prompt).toContain('"간접조명" only when');
  });

  it('분석 결과에서 공간 특징을 읽습니다', () => {
    const result = parseAnalysisResult(JSON.stringify({ category: 'place', title: '카페', summary: '', places: [{ name: '카페' }], extractedText: '', links: [], tags: [], source: 'instagram', confidence: 0.9, spaceFeatures: ['통창', '#우드톤'] }));
    expect(result.spaceFeatures).toEqual(['통창', '우드톤']);
  });

  it('공간이 아닌 캡처는 빈 목록입니다', () => {
    const result = parseAnalysisResult(JSON.stringify({ category: 'text', title: '메모', summary: '', places: [], extractedText: '', links: [], tags: [], source: 'other', confidence: 0.9 }));
    expect(result.spaceFeatures).toEqual([]);
  });

  it('저장·불러오기에서 공간 특징을 그대로 옮깁니다', () => {
    expect(mapCaptureToRow({ spaceFeatures: ['통창'] }).space_features).toEqual(['통창']);
    const row = { id: 1, category: 'place', title: '', summary: '', places: [], extracted_text: '', links: [], tags: [], source: 'other', image_url: '', created_at: '', user_id: null, confidence: null, reclassified_at: null, deleted_at: null, source_account_id: null };
    expect(mapRowToCapture({ ...row, space_features: ['루프탑'] }).spaceFeatures).toEqual(['루프탑']);
    expect(mapRowToCapture(row).spaceFeatures).toEqual([]);
  });

  it('분석 지시문이 공간 특징을 요청합니다', () => {
    expect(SYSTEM_PROMPT).toContain('spaceFeatures');
  });
});
