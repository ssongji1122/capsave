import { createClient } from '@/lib/supabase/browser';
import { UPLOAD_STORAGE_FAILED_MESSAGE } from '@/lib/upload-error-message';

// 이 크기까지는 서버를 거쳐 올립니다. 넘으면 호스팅 플랫폼의 요청 한도(4.5 MB)에
// 걸리므로 저장소로 바로 올립니다.
export const SERVER_UPLOAD_MAX_BYTES = 4_000_000;

const UPLOAD_FAILED_FALLBACK = '이미지 업로드 실패';

async function readError(response: Response): Promise<string> {
  const data = await response.json().catch(() => null);
  return typeof data?.error === 'string' && data.error.trim() ? data.error : UPLOAD_FAILED_FALLBACK;
}

async function uploadThroughServer(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch('/api/upload', { method: 'POST', body: form });
  if (!response.ok) throw new Error(await readError(response));
  const { path } = await response.json();
  return path;
}

async function uploadDirectToStorage(file: File, digest?: string): Promise<string> {
  const signResponse = await fetch('/api/upload/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType: file.type, size: file.size, digest }),
  });
  if (!signResponse.ok) throw new Error(await readError(signResponse));
  const { path, token } = await signResponse.json();

  const { error } = await createClient()
    .storage.from('captures')
    .uploadToSignedUrl(path, token, file, { contentType: file.type });
  if (error) throw new Error(UPLOAD_STORAGE_FAILED_MESSAGE);
  return path;
}

/** 캡처 이미지를 저장소에 올리고 저장 경로를 돌려줍니다. 원본을 줄이지 않습니다. */
export function uploadCaptureFile(file: File, digest?: string): Promise<string> {
  return file.size > SERVER_UPLOAD_MAX_BYTES ? uploadDirectToStorage(file, digest) : uploadThroughServer(file);
}
