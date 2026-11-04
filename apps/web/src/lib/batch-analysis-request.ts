import { resizeImageFile } from './image-utils';
import { ANALYZE_MAX_WIDTH, ANALYZE_JPEG_QUALITY, MAX_BATCH_FILES } from './constants';

// Keep the complete ASCII JSON payload below the hosting platform's 4.5 MB limit.
export const BATCH_REQUEST_MAX_BYTES = 3_800_000;
const ANALYSIS_COPY_SETTINGS = [
  {width: ANALYZE_MAX_WIDTH, quality: ANALYZE_JPEG_QUALITY},
  {width: ANALYZE_MAX_WIDTH, quality: 0.85},
  {width: 1800, quality: 0.82},
  {width: 1600, quality: 0.78},
] as const;
const IMAGE_TOO_LARGE = '사진 한 장의 전송 용량이 너무 큽니다. 해당 사진만 다시 캡처해 주세요.';
const BATCH_TRANSPORT_ERROR = '사진 전송 용량을 자동으로 나눴지만 전송에 실패했습니다. 잠시 후 다시 시도해 주세요.';
type EncodeCopy = (file:File,width:number,quality:number)=>Promise<string>;
export interface PreparedBatchAnalysisRequest {
  body: string;
  sourceIndices: number[];
}

const encodeAnalysisCopy:EncodeCopy = async (file,width,quality) => {
  const blob = await resizeImageFile(file,width,quality);
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload=()=>resolve((reader.result as string).split(',')[1]);
    reader.onerror=()=>reject(new Error('사진을 읽지 못했습니다. 다시 선택해 주세요.'));
    reader.readAsDataURL(blob);
  });
};

function buildRequestBody(images: string[]): string {
  return JSON.stringify({ images });
}

async function encodeWithinRequestLimit(file: File, encode: EncodeCopy): Promise<string> {
  for (const setting of ANALYSIS_COPY_SETTINGS) {
    const image = await encode(file, setting.width, setting.quality);
    if (buildRequestBody([image]).length <= BATCH_REQUEST_MAX_BYTES) return image;
  }
  throw new Error(IMAGE_TOO_LARGE);
}

export async function prepareBatchAnalysisRequests(
  files: File[],
  encode: EncodeCopy = encodeAnalysisCopy,
  sourceIndices: number[] = files.map((_, index) => index)
): Promise<PreparedBatchAnalysisRequest[]> {
  if(files.length===0 || files.length>MAX_BATCH_FILES) throw new Error(`사진은 1~${MAX_BATCH_FILES}장 선택해 주세요.`);
  if (sourceIndices.length !== files.length) throw new Error('사진 순서 정보가 일치하지 않습니다.');

  const images = await Promise.all(files.map(file => encodeWithinRequestLimit(file, encode)));
  const requests: PreparedBatchAnalysisRequest[] = [];
  let packedImages: string[] = [];
  let packedSourceIndices: number[] = [];

  for (let index = 0; index < images.length; index += 1) {
    const candidateImages = [...packedImages, images[index]];
    if (packedImages.length > 0 && buildRequestBody(candidateImages).length > BATCH_REQUEST_MAX_BYTES) {
      requests.push({
        body: buildRequestBody(packedImages),
        sourceIndices: packedSourceIndices,
      });
      packedImages = [images[index]];
      packedSourceIndices = [sourceIndices[index]];
    } else {
      packedImages = candidateImages;
      packedSourceIndices = [...packedSourceIndices, sourceIndices[index]];
    }
  }

  if (packedImages.length > 0) {
    requests.push({
      body: buildRequestBody(packedImages),
      sourceIndices: packedSourceIndices,
    });
  }

  return requests;
}

export async function batchAnalysisError(response:Response):Promise<string> {
  if(response.status===413) return BATCH_TRANSPORT_ERROR;
  if(response.status===504 || response.status===408) return '분석 응답 시간이 초과됐습니다. 사진 수를 줄여 다시 시도해 주세요.';
  const data=await response.json().catch(()=>null);
  if(typeof data?.error==='string' && data.error.trim()) return data.error;
  if(response.status===429) return '현재 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.';
  return `분석 서버에서 응답을 받지 못했습니다 (${response.status}). 잠시 후 다시 시도해 주세요.`;
}
