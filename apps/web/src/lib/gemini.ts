import { AI_MODEL_ENDPOINT, SYSTEM_PROMPT } from '@scrave/shared';

export type GeminiInputPart = { text: string } | { inlineData: { mimeType: string; data: string } };

const DEFAULT_MAX_OUTPUT_TOKENS = 4096;

export function callGemini(parts: GeminiInputPart[], maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS, systemPrompt = SYSTEM_PROMPT): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Gemini API key not configured');
  return fetch(`${AI_MODEL_ENDPOINT}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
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
