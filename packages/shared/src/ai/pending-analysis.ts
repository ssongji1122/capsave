// AI 한도에 걸렸을 때 서버가 돌려주는 「분석 대기」 결과를 웹과 모바일이 같은 기준으로 알아봅니다.
export const PENDING_ANALYSIS_TITLE = '분석 대기 캡처';
export const PENDING_ANALYSIS_TAG = '분석대기';

export function isPendingAnalysisResult(result: { tags?: readonly string[] | null } | null | undefined): boolean {
  return Boolean(result?.tags?.includes(PENDING_ANALYSIS_TAG));
}
