// AI 한도에 걸렸을 때 서버가 돌려주는 「분석 대기」 결과를 웹과 모바일이 같은 기준으로 알아봅니다.
export const PENDING_ANALYSIS_TITLE = '분석 대기 캡처';
export const PENDING_ANALYSIS_TAG = '분석대기';

// 태그만 보지 않고 서버 대기 결과의 세 표시(제목·태그·신뢰도 0)가 모두 맞을 때만 대기로 봅니다.
export function isPendingAnalysisResult(
  result: { title?: string | null; tags?: readonly string[] | null; confidence?: number | null } | null | undefined,
): boolean {
  return Boolean(
    result?.title === PENDING_ANALYSIS_TITLE && result.tags?.includes(PENDING_ANALYSIS_TAG) && result.confidence === 0,
  );
}
