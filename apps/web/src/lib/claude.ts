import { AI_CLAUDE_GUIDE_MODEL, AI_CLAUDE_VISION_MODEL } from '@scrave/shared';

// Gemini 요청을 Claude API로 보내고, 답을 Gemini 응답 모양으로 바꿔 돌려줍니다.
// 호출하는 쪽은 어느 회사 모델이 답했는지 몰라도 됩니다.

export type AiFeature = 'vision' | 'guide';
type AiFetch = (url: string, init: RequestInit) => Promise<Response>;

interface GeminiStyleBody {
  systemInstruction?: { parts: { text: string }[] };
  contents?: { parts: object[] }[];
  generationConfig?: { maxOutputTokens?: number; responseMimeType?: string };
}

const CLAUDE_ENDPOINT = 'https://api.anthropic.com/v1/messages';
const CLAUDE_VERSION = '2023-06-01';
const CLAUDE_TIMEOUT_MS = { vision: 45_000, guide: 30_000 };
const DEFAULT_MAX_TOKENS = 8192;

/** 설정값이 claude이고 키가 있을 때만 씁니다. 설정하지 않으면 Gemini를 그대로 씁니다. */
export function usesClaude(feature: AiFeature): boolean {
  const provider = feature === 'guide' ? process.env.AI_GUIDE_PROVIDER : process.env.AI_VISION_PROVIDER;
  return provider === 'claude' && Boolean(process.env.ANTHROPIC_API_KEY);
}

function toContentBlock(part: object) {
  const { text, inlineData } = part as { text?: string; inlineData?: { mimeType: string; data: string } };
  return inlineData
    ? { type: 'image', source: { type: 'base64', media_type: inlineData.mimeType, data: inlineData.data } }
    : { type: 'text', text: text ?? '' };
}

/** 실패하거나 답이 잘리면 null을 돌려주고, 호출한 쪽이 Gemini로 넘깁니다. */
export async function postClaude(feature: AiFeature, request: object, fetchImpl: AiFetch): Promise<Response | null> {
  const body = request as GeminiStyleBody;
  const system = [
    ...(body.systemInstruction?.parts.map(({ text }) => text) ?? []),
    ...(body.generationConfig?.responseMimeType === 'application/json' ? ['설명이나 코드 블록 없이 JSON만 출력합니다.'] : []),
  ].join('\n\n');

  try {
    const response = await fetchImpl(CLAUDE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY ?? '',
        'anthropic-version': CLAUDE_VERSION,
      },
      body: JSON.stringify({
        model: feature === 'guide' ? AI_CLAUDE_GUIDE_MODEL : AI_CLAUDE_VISION_MODEL,
        max_tokens: body.generationConfig?.maxOutputTokens ?? DEFAULT_MAX_TOKENS,
        ...(system ? { system } : {}),
        messages: (body.contents ?? []).map(({ parts }) => ({ role: 'user', content: parts.map(toContentBlock) })),
        output_config: { effort: 'low' },
        // 사진 분석은 출력 한도가 작아 생각 과정을 끕니다. 가이드 모델(Sonnet)은 끄는 설정을 받지 않습니다.
        ...(feature === 'vision' ? { thinking: { type: 'disabled' } } : {}),
      }),
      signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS[feature]),
    });
    if (!response.ok) {
      console.warn('[claude] request failed, using Gemini:', response.status);
      return null;
    }
    const data = (await response.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
    const text = (data.content ?? []).map((block) => (block.type === 'text' ? block.text ?? '' : '')).join('');
    if (data.stop_reason !== 'end_turn' || !text) {
      console.warn('[claude] unusable answer, using Gemini:', data.stop_reason);
      return null;
    }
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  } catch (error) {
    console.warn('[claude] request failed, using Gemini:', error instanceof Error ? error.name : 'unknown');
    return null;
  }
}
