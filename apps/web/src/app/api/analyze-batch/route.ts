import { NextRequest, NextResponse } from 'next/server';
import {
  SYSTEM_PROMPT,
  BATCH_ANALYSIS_INSTRUCTION,
  parseBatchAnalysisResult,
  AI_MODEL_ENDPOINT,
  countUserCaptures,
  MAX_FREE_CAPTURES,
} from '@scrave/shared';
import { extractGeminiText } from '@/lib/gemini';
import { getAuthUserAndTouch } from '@/lib/api-auth';
import { createPendingAnalysisResult, shouldReturnPendingAnalysis } from '@/lib/analysis-fallback';
import { consumeGuestRateLimit } from '@/lib/rate-limit';
import { ANALYZE_IMAGE_SIZE_ERROR, validateBatchAnalyzeImagesInput } from '@/lib/analyze-input';
import { getJsonRecord, parseJsonBody } from '@/lib/http-json';
import { createClient } from '@/lib/supabase/server';

async function getRemainingCapacity(userId: string): Promise<number> {
  const supabase = await createClient();
  const count = await countUserCaptures(supabase, userId);
  return Math.max(0, MAX_FREE_CAPTURES - count);
}

export async function POST(request: NextRequest) {
  try {
    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.valid) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const body = getJsonRecord(parsedBody.body);
    const imagesInput: unknown = body.images;
    const validation = validateBatchAnalyzeImagesInput(imagesInput);
    if (!validation.valid) {
      const status = validation.error === ANALYZE_IMAGE_SIZE_ERROR ? 413 : 400;
      return NextResponse.json({ error: validation.error }, { status });
    }

    const images = imagesInput as string[];
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Gemini API key not configured' }, { status: 500 });
    }

    const user = await getAuthUserAndTouch(request);

    if (!user) {
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
      const rateLimit = await consumeGuestRateLimit(ip, images.length);
      if (!rateLimit.allowed) {
        return NextResponse.json({ error: '일일 체험 한도를 초과했습니다' }, { status: 429 });
      }
    }

    if (user) {
      // Authenticated: reject only when no save capacity remains.
      // The client blocks saving when the independent results exceed the remaining capacity.
      const remaining = await getRemainingCapacity(user.id);
      if (remaining === 0) {
        return NextResponse.json(
          { error: `무료 플랜 저장 한도(${MAX_FREE_CAPTURES}개)에 도달했습니다` },
          { status: 403 }
        );
      }
    }

    // Images are already resized + base64-encoded on the client
    const imageParts = images.map((base64Data) => {
      return {
        inlineData: {
          mimeType: 'image/jpeg',
          data: base64Data,
        },
      };
    });

    // Build Gemini request with multiple images
    const parts = [
      { text: `${BATCH_ANALYSIS_INSTRUCTION}\n\nI'm uploading ${images.length} screenshots. Analyze each screenshot independently.` },
      ...imageParts,
    ];

    const response = await fetch(
      `${AI_MODEL_ENDPOINT}?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 16384,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[batch-analyze] Gemini API error:', response.status, errorText);
      if (shouldReturnPendingAnalysis(response.status)) {
        return NextResponse.json({
          results: [
            createPendingAnalysisResult(images.map((_, index) => index)),
          ],
        });
      }
      return NextResponse.json(
        { error: `Gemini API error: ${response.status}` },
        { status: 502 }
      );
    }

    const data = await response.json();
    const content = extractGeminiText(data.candidates);

    if (!content) {
      console.error('[batch-analyze] Empty AI response, raw candidates:', JSON.stringify(data.candidates));
      return NextResponse.json({ error: 'Empty AI response' }, { status: 502 });
    }

    const results = parseBatchAnalysisResult(content);
    return NextResponse.json({ results });
  } catch (error) {
    console.error('Batch analyze error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Batch analysis failed' },
      { status: 500 }
    );
  }
}
