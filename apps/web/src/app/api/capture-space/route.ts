import { NextRequest, NextResponse } from 'next/server';
import { extractStoragePath, LOCAL_ASSET_PREFIX, SPACE_FEATURES_PROMPT } from '@scrave/shared';
import { getAuthUserAndTouch } from '@/lib/api-auth';
import { callGemini, extractGeminiText } from '@/lib/gemini';
import {
  isModelUnavailable,
  parseSpaceFeaturesText,
  runSpaceBackfill,
  SpaceModelUnavailableError,
  SPACE_BACKFILL_MAX_ATTEMPTS,
} from '@/lib/capture-space-backfill';
import { consumeSpaceBackfillLimit } from '@/lib/rate-limit';
import { createRequestClient } from '@/lib/supabase/request-client';

/** 사진 10장을 차례로 받아 분석하는 시간을 넉넉히 둡니다. */
export const maxDuration = 120;

const SPACE_MAX_OUTPUT_TOKENS = 200;
type Client = Awaited<ReturnType<typeof createRequestClient>>;

function pending(client: Client, userId: string, head = false) {
  return client
    .from('captures')
    .select('id, image_url, space_features_attempts', { count: 'exact', head })
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('space_features_checked_at', null)
    .lt('space_features_attempts', SPACE_BACKFILL_MAX_ATTEMPTS)
    .neq('image_url', '');
}

async function counts(client: Client, userId: string) {
  const [stored, local] = await Promise.all([
    pending(client, userId, true).not('image_url', 'like', `${LOCAL_ASSET_PREFIX}%`),
    pending(client, userId, true).like('image_url', `${LOCAL_ASSET_PREFIX}%`),
  ]);
  if (stored.error) throw stored.error;
  if (local.error) throw local.error;
  return { remaining: stored.count ?? 0, deviceOnly: local.count ?? 0 };
}

/** 사진 속 공간 특징을 아직 보지 않은 내 캡처 수입니다. 자동 가져오기 사진은 서버에 원본이 없어 따로 셉니다. */
export async function GET(request: NextRequest) {
  const user = await getAuthUserAndTouch(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    return NextResponse.json(await counts(await createRequestClient(request), user.id));
  } catch (error) {
    console.error('[GET /api/capture-space] failed:', error);
    return NextResponse.json({ error: 'Failed to count captures' }, { status: 500 });
  }
}

/** 내 캡처 한 묶음(10장)을 Gemini로 다시 보내 공간 특징을 채웁니다. 사용자가 누를 때만 실행하고, 계정마다 하루 한도를 씁니다. */
export async function POST(request: NextRequest) {
  const user = await getAuthUserAndTouch(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: 'Gemini API key not configured' }, { status: 503 });
  }
  try {
    const client = await createRequestClient(request);
    const result = await runSpaceBackfill({
      listTargets: async (limit) => {
        const { data, error } = await pending(client, user.id)
          .not('image_url', 'like', `${LOCAL_ASSET_PREFIX}%`)
          .order('space_features_attempts', { ascending: true })
          .order('created_at', { ascending: false })
          .limit(limit);
        if (error) throw error;
        return (data ?? []).map((row) => ({
          id: row.id as number,
          imageUrl: row.image_url as string,
          attempts: row.space_features_attempts as number,
        }));
      },
      download: async (imageUrl) => {
        const { data, error } = await client.storage.from('captures').download(extractStoragePath(imageUrl));
        if (error || !data) throw error ?? new Error('IMAGE_DOWNLOAD_FAILED');
        return { mimeType: data.type || 'image/jpeg', base64: Buffer.from(await data.arrayBuffer()).toString('base64') };
      },
      consumeQuota: async () => (await consumeSpaceBackfillLimit(user.id)).allowed,
      analyze: async ({ mimeType, base64 }) => {
        const res = await callGemini(
          [{ inlineData: { mimeType, data: base64 } }],
          SPACE_MAX_OUTPUT_TOKENS,
          SPACE_FEATURES_PROMPT,
        ).catch(() => {
          throw new SpaceModelUnavailableError();
        });
        if (!res.ok) {
          console.error('[POST /api/capture-space] Gemini status:', res.status);
          if (isModelUnavailable(res.status, await res.text())) throw new SpaceModelUnavailableError();
          return null;
        }
        const text = extractGeminiText((await res.json())?.candidates);
        return text ? parseSpaceFeaturesText(text) : null;
      },
      save: async (id, features) => {
        const { error } = await client
          .from('captures')
          .update({ space_features: features, space_features_checked_at: new Date().toISOString() })
          .eq('id', id)
          .eq('user_id', user.id);
        if (error) throw error;
      },
      recordFailure: async (id, attempts) => {
        const { error } = await client
          .from('captures')
          .update({ space_features_attempts: attempts })
          .eq('id', id)
          .eq('user_id', user.id);
        if (error) throw error;
      },
    });
    return NextResponse.json({ ...result, ...(await counts(client, user.id)) });
  } catch (error) {
    console.error('[POST /api/capture-space] failed:', error);
    return NextResponse.json({ error: 'Failed to analyze captures' }, { status: 500 });
  }
}
