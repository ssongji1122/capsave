import { describe, expect, it, vi } from 'vitest';
import { estimateSpaceBackfillCost, parseSpaceFeaturesText, runSpaceBackfill, SPACE_BACKFILL_BATCH } from '@/lib/capture-space-backfill';

describe('기존 캡처 공간 특징 다시 분석', () => {
  it('모델 답에서 공간 특징만 읽습니다', () => {
    expect(parseSpaceFeaturesText('```json\n{"spaceFeatures":["통창","#우드톤"]}\n```')).toEqual(['통창', '우드톤']);
    expect(parseSpaceFeaturesText('읽을 수 없는 답')).toBeNull();
  });

  it('한 번에 10장까지만 분석하고 결과와 확인 시각을 저장합니다', async () => {
    expect(SPACE_BACKFILL_BATCH).toBe(10);
    const targets = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, imageUrl: `u/${i}.jpg` }));
    const listTargets = vi.fn(async (limit: number) => targets.slice(0, limit));
    const download = vi.fn(async () => ({ mimeType: 'image/jpeg', base64: 'AAA' }));
    const analyze = vi.fn(async () => ['통창']);
    const save = vi.fn(async () => undefined);
    const result = await runSpaceBackfill({ listTargets, download, analyze, save });
    expect(listTargets).toHaveBeenCalledWith(10);
    expect(analyze).toHaveBeenCalledTimes(10);
    expect(save).toHaveBeenCalledWith(1, ['통창']);
    expect(result).toEqual({ processed: 10, failed: 0 });
  });

  it('사진을 못 받거나 분석이 실패하면 저장하지 않고 다음 캡처로 넘어갑니다', async () => {
    const download = vi.fn().mockRejectedValueOnce(new Error('gone')).mockResolvedValue({ mimeType: 'image/png', base64: 'B' });
    const analyze = vi.fn().mockResolvedValueOnce(null);
    const save = vi.fn(async () => undefined);
    const result = await runSpaceBackfill({
      listTargets: async () => [{ id: 1, imageUrl: 'a' }, { id: 2, imageUrl: 'b' }],
      download,
      analyze,
      save,
    });
    expect(save).not.toHaveBeenCalled();
    expect(result).toEqual({ processed: 0, failed: 2 });
  });

  it('남은 장수로 예상 비용을 원화로 어림합니다', () => {
    expect(estimateSpaceBackfillCost(0)).toBe(0);
    expect(estimateSpaceBackfillCost(100)).toBeGreaterThan(0);
    expect(estimateSpaceBackfillCost(100)).toBeLessThan(500);
  });
});
