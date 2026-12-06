import type { AnalysisResult } from '@scrave/shared';
import { MAX_BATCH_FILES } from './constants';
import { prepareSingleAnalysisImage } from './single-analysis-request';
import { postAnalysis, readBatchAnalysis, readableServerReason } from './analysis-response';

// 요청 하나의 JSON 본문 상한입니다. 호스팅 플랫폼의 요청 한도(4.5 MB)보다 작게 둡니다.
export const BATCH_REQUEST_MAX_BYTES = 3_900_000;
// {"images":[]} 껍데기와, 이미지마다 붙는 따옴표 두 개와 쉼표 하나입니다.
const JSON_ENVELOPE_BYTES = 13;
const JSON_PER_IMAGE_BYTES = 3;

const BATCH_TOO_LARGE = '사진 묶음의 전송 용량이 큽니다. 사진을 나누어 추가해 주세요.';

export interface BatchAnalysisChunk {
  /** 이 요청의 첫 사진이 전체 묶음에서 몇 번째인지(0부터) */
  startIndex: number;
  images: string[];
}

type EncodeImage = (file: File) => Promise<string>;

/**
 * 사진을 분석용 사본으로 바꾸고, 요청 하나에 담을 수 있는 만큼씩 순서대로 나눕니다.
 * 화질을 낮춰 한 요청에 욱여넣지 않습니다. 사진 수가 많거나 화질이 좋아도 통과합니다.
 */
export async function prepareBatchAnalysisChunks(
  files: File[],
  encode: EncodeImage = prepareSingleAnalysisImage
): Promise<BatchAnalysisChunk[]> {
  if (files.length === 0 || files.length > MAX_BATCH_FILES) {
    throw new Error(`사진은 1~${MAX_BATCH_FILES}장 선택해 주세요.`);
  }

  const chunks: BatchAnalysisChunk[] = [];
  let current: BatchAnalysisChunk = { startIndex: 0, images: [] };
  let currentBytes = JSON_ENVELOPE_BYTES;

  // 폰에서 캔버스 여러 장을 동시에 만들지 않도록 한 장씩 처리합니다.
  for (let index = 0; index < files.length; index += 1) {
    const image = await encode(files[index]);
    const imageBytes = image.length + JSON_PER_IMAGE_BYTES;
    if (current.images.length > 0 && currentBytes + imageBytes > BATCH_REQUEST_MAX_BYTES) {
      chunks.push(current);
      current = { startIndex: index, images: [] };
      currentBytes = JSON_ENVELOPE_BYTES;
    }
    current.images.push(image);
    currentBytes += imageBytes;
  }
  chunks.push(current);
  return chunks;
}

/** 요청 안에서의 사진 번호를 전체 묶음 기준 번호로 바꿉니다. */
export function offsetChunkResults(results: AnalysisResult[], chunk: BatchAnalysisChunk): AnalysisResult[] {
  const lastLocalIndex = chunk.images.length - 1;
  return results.map((result, position) => {
    const local = result.sourceIndices?.length ? result.sourceIndices : [Math.min(position, lastLocalIndex)];
    return { ...result, sourceIndices: local.map((index) => index + chunk.startIndex) };
  });
}

const SERVER_ERROR_STATUS_FLOOR = 500;
const CHUNK_MAX_ATTEMPTS = 2;

/** AI 응답이 한 번 어긋나도 묶음 전체가 실패하지 않도록 서버 오류만 한 번 더 보냅니다. */
async function postChunkWithRetry(chunk: BatchAnalysisChunk): Promise<Response> {
  const body = JSON.stringify({ images: chunk.images });
  let response = new Response(null, { status: SERVER_ERROR_STATUS_FLOOR });
  for (let attempt = 0; attempt < CHUNK_MAX_ATTEMPTS; attempt += 1) {
    response = await postAnalysis('/api/analyze-batch', body);
    if (response.status < SERVER_ERROR_STATUS_FLOOR) break;
  }
  return response;
}

export async function analyzeBatchFiles(
  files: File[],
  encode: EncodeImage = prepareSingleAnalysisImage,
  onAnalysisStart?: () => void,
): Promise<AnalysisResult[]> {
  const chunks = await prepareBatchAnalysisChunks(files, encode);
  onAnalysisStart?.();
  const merged: AnalysisResult[] = [];
  // 순서를 지키고 체험 한도 차감이 겹치지 않도록 요청을 차례로 보냅니다.
  for (const chunk of chunks) {
    const response = await postChunkWithRetry(chunk);
    if (!response.ok) {
      throw new Error(await batchAnalysisError(response));
    }
    const results = readBatchAnalysis(await response.json().catch(() => null));
    merged.push(...offsetChunkResults(results, chunk));
  }
  return merged;
}

export async function batchAnalysisError(response:Response):Promise<string> {
  if(response.status===413) return BATCH_TOO_LARGE;
  if(response.status===504 || response.status===408) return '분석 응답 시간이 초과됐습니다. 사진 수를 줄여 다시 시도해 주세요.';
  const data=await response.json().catch(()=>null);
  if(response.status===429 && typeof data?.error!=='string') return '현재 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.';
  return readableServerReason(data?.error, response.status);
}
