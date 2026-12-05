import { resizeImageFile } from './image-utils';
import { ANALYZE_MAX_WIDTH, ANALYZE_JPEG_QUALITY } from './constants';

// base64 본문과 JSON 껍데기를 합쳐 호스팅 플랫폼의 요청 한도(4.5 MB)를 넘지 않게 합니다.
export const SINGLE_IMAGE_MAX_BASE64_LENGTH = 3_800_000;

// 첫 단계가 기본 화질입니다. 용량이 넘을 때만 다음 단계로 내려갑니다.
const ANALYSIS_COPY_LADDER = [
  { width: ANALYZE_MAX_WIDTH, quality: ANALYZE_JPEG_QUALITY },
  { width: ANALYZE_MAX_WIDTH, quality: 0.85 },
  { width: 1600, quality: 0.85 },
  { width: 1280, quality: 0.8 },
  { width: 1024, quality: 0.7 },
] as const;

export const SINGLE_IMAGE_TOO_LARGE =
  '이미지 용량이 커서 분석 서버로 보낼 수 없습니다. 긴 캡처는 나누어 추가해 주세요.';
export const SINGLE_IMAGE_UNREADABLE =
  '이미지를 열지 못했습니다. JPG, PNG, WebP 파일인지 확인해 주세요.';

type EncodeCopy = (file: File, width: number, quality: number) => Promise<string>;

const encodeAnalysisCopy: EncodeCopy = async (file, width, quality) => {
  let blob: Blob;
  try {
    blob = await resizeImageFile(file, width, quality);
  } catch {
    throw new Error(SINGLE_IMAGE_UNREADABLE);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(new Error(SINGLE_IMAGE_UNREADABLE));
    reader.readAsDataURL(blob);
  });
};

export async function prepareSingleAnalysisImage(
  file: File,
  encode: EncodeCopy = encodeAnalysisCopy
): Promise<string> {
  for (const setting of ANALYSIS_COPY_LADDER) {
    const image = await encode(file, setting.width, setting.quality);
    if (image.length <= SINGLE_IMAGE_MAX_BASE64_LENGTH) return image;
  }
  throw new Error(SINGLE_IMAGE_TOO_LARGE);
}

export async function singleAnalysisError(response: Response): Promise<string> {
  if (response.status === 413) return SINGLE_IMAGE_TOO_LARGE;
  if (response.status === 504 || response.status === 408) {
    return '분석 응답 시간이 초과됐습니다. 잠시 후 다시 시도해 주세요.';
  }
  const data = await response.json().catch(() => null);
  if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  return `분석 서버에서 응답을 받지 못했습니다 (${response.status}). 잠시 후 다시 시도해 주세요.`;
}
