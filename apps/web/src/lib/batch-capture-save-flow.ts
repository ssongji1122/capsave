import type { AnalysisResult } from '@scrave/shared';

interface SaveBatchCaptureFilesOptions {
  isGuest: boolean;
  results: AnalysisResult[];
  guestImageUrls: string[];
  uploadFilesForResults: () => Promise<string[]>;
  deleteUploadedFiles: (paths: string[]) => Promise<unknown>;
  onSave: (results: AnalysisResult[], imageUrls: string[]) => void | Promise<void>;
}

/**
 * 묶음의 일부만 저장된 채 멈췄을 때 던집니다. 이미 저장된 캡처가 쓰는 이미지는
 * 정리 대상에서 빼야 하므로 그 경로를 함께 싣습니다.
 */
export class BatchPartialSaveError extends Error {
  readonly savedImageUrls: string[];

  constructor(message: string, savedImageUrls: string[]) {
    super(message);
    this.name = 'BatchPartialSaveError';
    this.savedImageUrls = savedImageUrls;
  }
}

export async function saveBatchCaptureFiles({
  isGuest,
  results,
  guestImageUrls,
  uploadFilesForResults,
  deleteUploadedFiles,
  onSave,
}: SaveBatchCaptureFilesOptions): Promise<string[]> {
  const imageUrls = isGuest ? guestImageUrls : await uploadFilesForResults();

  try {
    await onSave(results, imageUrls);
  } catch (error) {
    // 저장에 성공한 캡처가 가리키는 이미지는 지우지 않습니다.
    const inUse = new Set(error instanceof BatchPartialSaveError ? error.savedImageUrls : []);
    const unreferenced = imageUrls.filter((url) => !inUse.has(url));
    if (!isGuest && unreferenced.length > 0) {
      try {
        await deleteUploadedFiles(unreferenced);
      } catch {
        // Preserve the original save error; cleanup is best-effort compensation.
      }
    }
    throw error;
  }

  return imageUrls;
}
