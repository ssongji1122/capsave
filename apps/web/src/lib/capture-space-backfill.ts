import { normalizeSpaceFeatures } from '@scrave/shared';

/** 한 번 누를 때 다시 분석하는 캡처 수입니다. 유료 호출이 한꺼번에 몰리지 않게 묶음을 작게 둡니다. */
export const SPACE_BACKFILL_BATCH = 10;
/** 이 횟수만큼 실패한 사진은 건너뛰어, 읽을 수 없는 사진이 나머지 사진을 막지 않게 합니다. */
export const SPACE_BACKFILL_MAX_ATTEMPTS = 3;

/** 사진이 아니라 분석 서비스 쪽 문제(요청 제한·장애·인증)일 때 던집니다. */
export class SpaceModelUnavailableError extends Error {}

export interface SpaceBackfillTarget {
  id: number;
  imageUrl: string;
  attempts: number;
}

export interface SpaceBackfillDeps {
  listTargets: (limit: number) => Promise<SpaceBackfillTarget[]>;
  download: (imageUrl: string) => Promise<{ mimeType: string; base64: string }>;
  /** 유료 호출 직전에 하루 한도를 한 장 씁니다. 한도가 찼으면 false입니다. */
  consumeQuota: () => Promise<boolean>;
  /** 공간 특징을 돌려주고, 답을 읽지 못하면 null입니다. */
  analyze: (image: { mimeType: string; base64: string }) => Promise<string[] | null>;
  save: (id: number, features: string[]) => Promise<void>;
  recordFailure: (id: number, attempts: number) => Promise<void>;
}

export interface SpaceBackfillResult {
  processed: number;
  failed: number;
  stopped: 'daily-limit' | 'unavailable' | null;
}

/** 400(읽을 수 없는 사진)과 413(너무 큰 사진)만 사진 탓으로 봅니다. API 키 오류도 400으로 오므로 본문으로 가려냅니다. */
export function isModelUnavailable(status: number, body: string): boolean {
  if (status === 413) return false;
  return status !== 400 || body.includes('API_KEY_INVALID');
}

export function parseSpaceFeaturesText(text: string): string[] | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as { spaceFeatures?: unknown };
    return Array.isArray(parsed.spaceFeatures) ? normalizeSpaceFeatures(parsed.spaceFeatures) : null;
  } catch {
    return null;
  }
}

/** 공간 특징을 아직 보지 않은 캡처를 한 묶음 다시 분석합니다. 저장 오류는 같은 사진에 비용을 거듭 쓰지 않게 그대로 던집니다. */
export async function runSpaceBackfill(deps: SpaceBackfillDeps): Promise<SpaceBackfillResult> {
  let processed = 0;
  let failed = 0;
  for (const target of await deps.listTargets(SPACE_BACKFILL_BATCH)) {
    const image = await deps.download(target.imageUrl).catch(() => null);
    let features: string[] | null = null;
    if (image) {
      if (!(await deps.consumeQuota())) return { processed, failed, stopped: 'daily-limit' };
      try {
        features = await deps.analyze(image);
      } catch (error) {
        if (error instanceof SpaceModelUnavailableError) return { processed, failed, stopped: 'unavailable' };
        throw error;
      }
    }
    if (features) {
      await deps.save(target.id, features);
      processed += 1;
    } else {
      await deps.recordFailure(target.id, target.attempts + 1);
      failed += 1;
    }
  }
  return { processed, failed, stopped: null };
}
