import { isPendingAnalysisResult, type AnalysisResult } from '@scrave/shared';

export const ANALYSIS_TIMEOUT_MS = 90_000;

export const ANALYSIS_UNREADABLE_RESULT = '분석 결과를 읽지 못했습니다. 다시 시도해 주세요.';
export const ANALYSIS_NETWORK_ERROR = '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
export const ANALYSIS_TIMEOUT_ERROR = '분석 응답 시간이 초과됐습니다. 잠시 후 다시 시도해 주세요.';
export const ANALYSIS_BUSY_ERROR = '지금 AI 분석 요청이 많아 캡처를 읽지 못했습니다. 잠시 후 다시 시도해 주세요.';
export const ANALYSIS_SERVER_ERROR = '분석 서버에 일시적인 문제가 있습니다. 잠시 후 다시 시도해 주세요.';

const HANGUL = /[가-힣]/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 화면이 그대로 그릴 수 있는 분석 결과인지 확인합니다. */
export function isAnalysisResult(value: unknown): value is AnalysisResult {
  return (
    isRecord(value) &&
    typeof value.title === 'string' &&
    (value.category === 'place' || value.category === 'text') &&
    Array.isArray(value.places) &&
    Array.isArray(value.tags)
  );
}

export function readSingleAnalysis(payload: unknown): AnalysisResult {
  if (!isAnalysisResult(payload)) throw new Error(ANALYSIS_UNREADABLE_RESULT);
  // AI 한도 때 서버가 주는 「분석 대기」 결과는 웹에서 다시 분석할 방법이 없어 저장하지 않습니다.
  if (isPendingAnalysisResult(payload)) throw new Error(ANALYSIS_BUSY_ERROR);
  return payload;
}

export function readBatchAnalysis(payload: unknown): AnalysisResult[] {
  const results = isRecord(payload) ? payload.results : null;
  if (!Array.isArray(results) || results.length === 0 || !results.every(isAnalysisResult)) {
    throw new Error(ANALYSIS_UNREADABLE_RESULT);
  }
  if (results.some(isPendingAnalysisResult)) throw new Error(ANALYSIS_BUSY_ERROR);
  return results;
}

/**
 * 서버가 준 사유가 사용자가 읽을 수 있는 문장이면 그대로 쓰고,
 * 내부 오류 원문(영어)은 상태 번호만 남긴 안내로 바꿉니다.
 */
export function readableServerReason(reason: unknown, status: number): string {
  if (typeof reason === 'string' && HANGUL.test(reason)) return reason.trim();
  return `${ANALYSIS_SERVER_ERROR} (오류 ${status})`;
}

/** 분석 요청을 보냅니다. 연결 실패와 시간 초과를 읽을 수 있는 오류로 바꿉니다. */
export async function postAnalysis(url: string, body: string): Promise<Response> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(ANALYSIS_TIMEOUT_MS),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    throw new Error(name === 'TimeoutError' || name === 'AbortError' ? ANALYSIS_TIMEOUT_ERROR : ANALYSIS_NETWORK_ERROR);
  }
}
