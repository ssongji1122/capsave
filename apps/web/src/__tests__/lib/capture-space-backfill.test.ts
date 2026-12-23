import { describe, expect, it, vi } from 'vitest';
import {
  isModelUnavailable,
  parseSpaceFeaturesText,
  runSpaceBackfill,
  SpaceModelUnavailableError,
  SPACE_BACKFILL_BATCH,
  type SpaceBackfillDeps,
} from '@/lib/capture-space-backfill';

function deps(count: number, overrides: Partial<SpaceBackfillDeps> = {}) {
  const targets = Array.from({ length: count }, (_, i) => ({ id: i + 1, imageUrl: `u/${i}.jpg`, attempts: 0 }));
  return {
    listTargets: vi.fn(async (limit: number) => targets.slice(0, limit)),
    download: vi.fn(async () => ({ mimeType: 'image/jpeg', base64: 'AAA' })),
    consumeQuota: vi.fn(async () => true),
    analyze: vi.fn(async (): Promise<string[] | null> => ['통창']),
    save: vi.fn(async () => undefined),
    recordFailure: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('기존 캡처 공간 특징 다시 분석', () => {
  it('모델 답에서 공간 특징만 읽습니다', () => {
    expect(parseSpaceFeaturesText('```json\n{"spaceFeatures":["통창","#우드톤"]}\n```')).toEqual(['통창', '우드톤']);
    expect(parseSpaceFeaturesText('읽을 수 없는 답')).toBeNull();
  });

  it('한 번에 10장까지만 분석하고 한 장마다 하루 한도를 씁니다', async () => {
    expect(SPACE_BACKFILL_BATCH).toBe(10);
    const d = deps(12);
    expect(await runSpaceBackfill(d)).toEqual({ processed: 10, failed: 0, stopped: null });
    expect(d.listTargets).toHaveBeenCalledWith(10);
    expect(d.consumeQuota).toHaveBeenCalledTimes(10);
    expect(d.analyze).toHaveBeenCalledTimes(10);
    expect(d.save).toHaveBeenCalledWith(1, ['통창']);
  });

  it('하루 한도가 차면 유료 호출 없이 멈추고 실패로 세지 않습니다', async () => {
    const d = deps(5, { consumeQuota: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false) });
    expect(await runSpaceBackfill(d)).toEqual({ processed: 1, failed: 0, stopped: 'daily-limit' });
    expect(d.analyze).toHaveBeenCalledTimes(1);
    expect(d.recordFailure).not.toHaveBeenCalled();
  });

  it('사진을 받지 못하면 한도를 쓰지 않고 실패 횟수를 남깁니다', async () => {
    const d = deps(2, {
      download: vi.fn().mockRejectedValueOnce(new Error('gone')).mockResolvedValue({ mimeType: 'image/png', base64: 'B' }),
    });
    expect(await runSpaceBackfill(d)).toEqual({ processed: 1, failed: 1, stopped: null });
    expect(d.consumeQuota).toHaveBeenCalledTimes(1);
    expect(d.recordFailure).toHaveBeenCalledWith(1, 1);
  });

  it('답을 읽지 못한 사진은 실패 횟수를 하나 올리고 다음 사진으로 넘어갑니다', async () => {
    const d = deps(2, {
      listTargets: vi.fn(async () => [{ id: 7, imageUrl: 'a', attempts: 1 }, { id: 8, imageUrl: 'b', attempts: 0 }]),
      analyze: vi.fn().mockResolvedValueOnce(null).mockResolvedValue(['좌식']),
    });
    expect(await runSpaceBackfill(d)).toEqual({ processed: 1, failed: 1, stopped: null });
    expect(d.recordFailure).toHaveBeenCalledWith(7, 2);
    expect(d.save).toHaveBeenCalledWith(8, ['좌식']);
  });

  it('분석 서비스가 막히면 사진 탓으로 세지 않고 바로 멈춥니다', async () => {
    const d = deps(5, { analyze: vi.fn().mockRejectedValue(new SpaceModelUnavailableError()) });
    expect(await runSpaceBackfill(d)).toEqual({ processed: 0, failed: 0, stopped: 'unavailable' });
    expect(d.analyze).toHaveBeenCalledTimes(1);
    expect(d.recordFailure).not.toHaveBeenCalled();
  });

  it('저장에 실패하면 유료 호출을 이어 가지 않고 오류를 알립니다', async () => {
    const d = deps(5, { save: vi.fn().mockRejectedValue(new Error('db')) });
    await expect(runSpaceBackfill(d)).rejects.toThrow('db');
    expect(d.analyze).toHaveBeenCalledTimes(1);
  });

  it('사진 자체의 문제(400)와 서비스 문제를 나눕니다', () => {
    expect([400, 413].map((status) => isModelUnavailable(status, ''))).toEqual([false, false]);
    expect([401, 403, 404, 429, 500, 503].every((status) => isModelUnavailable(status, ''))).toBe(true);
    expect(isModelUnavailable(400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}')).toBe(true);
  });
});
