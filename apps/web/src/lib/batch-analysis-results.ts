import type { AnalysisResult } from '@scrave/shared';

const SEPARATE_RESULTS_ERROR = '각 사진을 따로 분석하지 못했습니다. 해당 사진만 다시 분석해 주세요.';

export function remapBatchAnalysisResults(
  results: AnalysisResult[],
  requestSourceIndices: number[]
): AnalysisResult[] {
  if (results.length !== requestSourceIndices.length) {
    throw new Error(SEPARATE_RESULTS_ERROR);
  }

  const usedLocalIndices = new Set<number>();
  const remapped = results.map((result, resultIndex) => {
    const localIndices = result.sourceIndices?.length ? result.sourceIndices : [resultIndex];
    if (localIndices.length !== 1) throw new Error(SEPARATE_RESULTS_ERROR);

    const localIndex = localIndices[0];
    if (
      !Number.isInteger(localIndex)
      || localIndex < 0
      || localIndex >= requestSourceIndices.length
      || usedLocalIndices.has(localIndex)
    ) {
      throw new Error(SEPARATE_RESULTS_ERROR);
    }

    usedLocalIndices.add(localIndex);
    return {
      ...result,
      sourceIndices: [requestSourceIndices[localIndex]],
    };
  });

  if (usedLocalIndices.size !== requestSourceIndices.length) {
    throw new Error(SEPARATE_RESULTS_ERROR);
  }

  return remapped;
}
