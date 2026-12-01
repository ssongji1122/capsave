import { AI_MODEL_ENDPOINT, SYSTEM_PROMPT } from '@scrave/shared';

export type GeminiInputPart = { text: string } | { inlineData: { mimeType: 'image/jpeg'; data: string } };

export function callGemini(parts: GeminiInputPart[]): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Gemini API key not configured');
  return fetch(`${AI_MODEL_ENDPOINT}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 4096,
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
