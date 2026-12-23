import { digestHex, findDuplicate, type CaptureItem } from '@scrave/shared';
import { MAX_BATCH_FILES } from './constants';
import { validateUploadFile } from './upload-validation';
import { uploadCaptureFile } from './capture-upload';
import { draftResult } from './journal-entry';
import { saveSingleCaptureFile } from './single-capture-flow';

export type PickedPhoto = {
  file: File;
  digest?: string;
  reason?: string;
  selected: boolean;
  saved?: boolean;
  failed?: boolean;
};
export async function photoDigest(file: File) {
  const validation = validateUploadFile(file);
  if (!validation.valid) throw Error(validation.error);
  if (!globalThis.crypto?.subtle) throw Error('사진 중복을 확인할 수 없어요. 보안 연결을 확인해 주세요.');
  return digestHex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
}
export async function reviewPhotos(files: File[], existing: CaptureItem[]) {
  if (files.length > MAX_BATCH_FILES) throw Error(`사진을 한 번에 ${MAX_BATCH_FILES}장까지 골라 주세요.`);
  const seen = new Set<string>();
  const photos: PickedPhoto[] = [];
  for (const file of files) {
    try {
      const digest = await photoDigest(file);
      const match = findDuplicate(existing, { summary: '', links: [] }, digest);
      const reason = match ? '이미 보관한 사진' : seen.has(digest) ? '이번에 두 번 고른 사진' : undefined;
      seen.add(digest);
      photos.push({ file, digest, reason, selected: !reason });
    } catch (error) {
      photos.push({
        file,
        selected: false,
        reason:
          error instanceof Error && /[가-힣]/.test(error.message)
            ? error.message
            : '읽을 수 없는 사진이에요.',
      });
    }
  }
  return photos;
}

export async function writePhoto(
  file: File,
  digest: string | undefined,
  write: (path: string) => Promise<CaptureItem>,
) {
  let written: CaptureItem | undefined;
  await saveSingleCaptureFile({
    file,
    imageUrl: '',
    isGuest: false,
    result: draftResult({ file }),
    uploadFile: (selected) => uploadCaptureFile(selected, digest),
    onSave: async (_, path) => {
      written = await write(path);
    },
    deleteUploadedFile: (path) =>
      fetch('/api/upload', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths: [path] }),
      }),
  });
  if (!written) throw Error('저장 결과를 확인할 수 없어요.');
  return written;
}
