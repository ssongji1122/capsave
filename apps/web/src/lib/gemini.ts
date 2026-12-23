import {
  AI_FALLBACK_MODEL_ENDPOINT,
  AI_GUIDE_MODEL_ENDPOINT,
  AI_GUIDE_THINKING_CONFIG,
  AI_GUIDE_TIMEOUT_MS,
  AI_MODEL_ENDPOINT,
  AI_THINKING_CONFIG,
  SYSTEM_PROMPT,
} from '@scrave/shared';
import { postClaude, usesClaude } from './claude';

export type GeminiInputPart = { text: string } | { inlineData: { mimeType: string; data: string } };

const DEFAULT_MAX_OUTPUT_TOKENS = 4096;

type GeminiFetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * 최신 모델로 보내고, 모델이 바뀌어 요청을 받지 않으면(400·404) 확인된 버전으로 한 번 더 보냅니다.
 * 요청 제한(429)이나 장애(5xx)는 다시 보내지 않습니다.
 */
async function sendGemini(apiKey: string, body: object, fetchImpl: GeminiFetch): Promise<Response> {
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
  const response = await fetchImpl(`${AI_MODEL_ENDPOINT}?key=${apiKey}`, init);
  if (response.status !== 400 && response.status !== 404) return response;
  console.warn('[gemini] latest model rejected the request, using the fallback model:', response.status);
  return fetchImpl(`${AI_FALLBACK_MODEL_ENDPOINT}?key=${apiKey}`, init);
}

/** 사진과 링크 분석에 씁니다. AI_VISION_PROVIDER가 claude이면 Claude로 먼저 보내고 실패하면 Gemini로 넘깁니다. */
export async function postGemini(apiKey: string, body: object, fetchImpl: GeminiFetch = fetch): Promise<Response> {
  const claude = usesClaude('vision') ? await postClaude('vision', body, fetchImpl) : null;
  return claude ?? sendGemini(apiKey, body, fetchImpl);
}

/**
 * 가이드 초안은 Helium으로 먼저 보냅니다. 시간 초과·한도 초과·장애로 실패하면 Flash-Lite로 한 번 더 보냅니다.
 * AI_GUIDE_PROVIDER가 claude이면 Helium 대신 Claude로 먼저 보냅니다.
 */
export async function postGuideGemini(
  apiKey: string,
  body: { contents: object[]; generationConfig: object },
  fetchImpl: GeminiFetch = fetch,
): Promise<Response> {
  const withThinking = (thinkingConfig: object) => ({
    ...body,
    generationConfig: { ...body.generationConfig, thinkingConfig },
  });
  if (usesClaude('guide')) {
    const claude = await postClaude('guide', body, fetchImpl);
    return claude ?? sendGemini(apiKey, withThinking(AI_THINKING_CONFIG), fetchImpl);
  }
  try {
    const response = await fetchImpl(`${AI_GUIDE_MODEL_ENDPOINT}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withThinking(AI_GUIDE_THINKING_CONFIG)),
      signal: AbortSignal.timeout(AI_GUIDE_TIMEOUT_MS),
    });
    if (response.ok) return response;
    console.warn('[gemini] guide model failed, using the default model:', response.status);
  } catch (error) {
    // 오류 문구에 키가 든 주소가 섞일 수 있어 종류만 남깁니다.
    console.warn('[gemini] guide model failed, using the default model:', error instanceof Error ? error.name : 'unknown');
  }
  return sendGemini(apiKey, withThinking(AI_THINKING_CONFIG), fetchImpl);
}

export function callGemini(parts: GeminiInputPart[], maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS, systemPrompt = SYSTEM_PROMPT): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Gemini API key not configured');
  return postGemini(apiKey, {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ parts }],
    generationConfig: { temperature: 0.1, maxOutputTokens, thinkingConfig: AI_THINKING_CONFIG },
  });
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
  [key: string]: unknown;
}

interface GeminiCandidate {
  content?: {
    parts?: GeminiPart[];
  };
}

export function extractGeminiText(candidates: GeminiCandidate[] | undefined | null): string | null {
  if (!candidates || candidates.length === 0) return null;

  const parts = candidates[0]?.content?.parts;
  if (!parts || parts.length === 0) return null;

  const textPart = parts.find((p) => p.text && !p.thought);
  return textPart?.text ?? null;
}
