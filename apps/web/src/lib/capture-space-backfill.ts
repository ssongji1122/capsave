import { normalizeSpaceFeatures } from '@scrave/shared';

/** 한 번 누를 때 다시 분석하는 캡처 수입니다. 유료 호출이 한꺼번에 몰리지 않게 묶음을 작게 둡니다. */
export const SPACE_BACKFILL_BATCH = 10;
/**
 * 사진 한 장을 짧은 지시문으로 보낼 때의 대략적인 비용(원)입니다.
 * gemini-2.5-flash 입력 약 1,300토큰(사진)·출력 약 50토큰 기준으로 넉넉히 잡았습니다. 화면 안내용 어림값입니다.
 */
const ESTIMATED_KRW_PER_IMAGE = 1;

export interface SpaceBackfillTarget {
  id: number;
  imageUrl: string;
}

export interface SpaceBackfillDeps {
  listTargets: (limit: number) => Promise<SpaceBackfillTarget[]>;
  download: (imageUrl: string) => Promise<{ mimeType: string; base64: string }>;
  /** 공간 특징을 돌려주고, 답을 읽지 못하면 null입니다. */
  analyze: (image: { mimeType: string; base64: string }) => Promise<string[] | null>;
  save: (id: number, features: string[]) => Promise<void>;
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

export function estimateSpaceBackfillCost(remaining: number): number {
  return remaining * ESTIMATED_KRW_PER_IMAGE;
}

/** 공간 특징을 아직 보지 않은 캡처를 한 묶음 다시 분석합니다. 실패한 캡처는 다음에 다시 시도할 수 있게 두고 넘어갑니다. */
export async function runSpaceBackfill(deps: SpaceBackfillDeps): Promise<{ processed: number; failed: number }> {
  let processed = 0;
  let failed = 0;
  for (const target of await deps.listTargets(SPACE_BACKFILL_BATCH)) {
    try {
      const features = await deps.analyze(await deps.download(target.imageUrl));
      if (!features) throw new Error('SPACE_FEATURES_UNREADABLE');
      await deps.save(target.id, features);
      processed += 1;
    } catch {
      failed += 1;
    }
  }
  return { processed, failed };
}
