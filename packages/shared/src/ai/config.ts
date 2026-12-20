// Single source of truth for AI model configuration.
// All server routes and test fixtures must reference this constant.
// Never hardcode the model string anywhere else.
// 구글이 같은 등급(Flash-Lite)의 최신 모델로 연결해 주는 이름입니다. 새 모델이 나오면 코드 수정 없이 바뀝니다.
export const AI_MODEL = 'gemini-flash-lite-latest';
// 최신 모델이 요청 형식을 받지 않을 때 대신 쓰는, 호출을 확인한 버전입니다(2026-12-20 확인).
export const AI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
// 3.5 세대는 예전 설정(thinkingBudget: 0)을 400으로 거절합니다.
export const AI_THINKING_CONFIG = { thinkingLevel: 'minimal' } as const;

const modelEndpoint = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
export const AI_MODEL_ENDPOINT = modelEndpoint(AI_MODEL);
export const AI_FALLBACK_MODEL_ENDPOINT = modelEndpoint(AI_FALLBACK_MODEL);
