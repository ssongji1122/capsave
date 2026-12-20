// Single source of truth for AI model configuration.
// All server routes and test fixtures must reference this constant.
// Never hardcode the model string anywhere else.
// 구글이 같은 등급(Flash-Lite)의 최신 모델로 연결해 주는 이름입니다. 새 모델이 나오면 코드 수정 없이 바뀝니다.
export const AI_MODEL = 'gemini-flash-lite-latest';
// 최신 모델이 요청 형식을 받지 않을 때 대신 쓰는, 호출을 확인한 버전입니다(2026-12-20 확인).
export const AI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
// 3.5 세대는 예전 설정(thinkingBudget: 0)을 400으로 거절합니다.
export const AI_THINKING_CONFIG = { thinkingLevel: 'minimal' } as const;
// 가이드 초안은 한국어 글과 날짜 배분이 중요해 한 등급 위인 Gemini Helium을 먼저 씁니다.
// 시간 안에 답이 없으면 AI_MODEL로 넘깁니다.
export const AI_GUIDE_MODEL = 'gemini-helium';
export const AI_GUIDE_THINKING_CONFIG = { thinkingLevel: 'low' } as const;
export const AI_GUIDE_TIMEOUT_MS = 30_000;
// AI_VISION_PROVIDER · AI_GUIDE_PROVIDER를 claude로 두었을 때 쓰는 모델입니다.
export const AI_CLAUDE_VISION_MODEL = 'claude-haiku-5-5';
export const AI_CLAUDE_GUIDE_MODEL = 'claude-sonnet-5-5';

// Gemini 무료 등급의 자료 이용 조건입니다. 유료 등급으로 바꾸면 이 문구를 함께 고칩니다.
export const AI_DATA_USE_NOTICE = '보낸 자료는 구글의 제품 개선에 쓰일 수 있어요.';

const modelEndpoint = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
export const AI_MODEL_ENDPOINT = modelEndpoint(AI_MODEL);
export const AI_FALLBACK_MODEL_ENDPOINT = modelEndpoint(AI_FALLBACK_MODEL);
export const AI_GUIDE_MODEL_ENDPOINT = modelEndpoint(AI_GUIDE_MODEL);
