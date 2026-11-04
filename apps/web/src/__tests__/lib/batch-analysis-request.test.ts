import { describe,it,expect,vi } from 'vitest';
import {
  prepareBatchAnalysisRequests,
  batchAnalysisError,
  BATCH_REQUEST_MAX_BYTES,
} from '@/lib/batch-analysis-request';
describe('batch analysis transport',()=>{
 it('automatically splits ten readable copies below the request limit',async()=>{
  const encodedImage='A'.repeat(500_000);
  const encode=vi.fn().mockResolvedValue(encodedImage);
  const files=Array.from({length:10},(_,index)=>new File(['original'],`${index}.jpg`));

  const requests=await prepareBatchAnalysisRequests(files,encode);

  expect(requests.length).toBeGreaterThan(1);
  expect(requests.flatMap(request=>request.sourceIndices)).toEqual([0,1,2,3,4,5,6,7,8,9]);
  expect(requests.reduce((count,request)=>count+JSON.parse(request.body).images.length,0)).toBe(10);
  expect(requests.every(request=>request.body.length<=BATCH_REQUEST_MAX_BYTES)).toBe(true);
  expect(encode).toHaveBeenCalledTimes(10);
 });
 it('reduces only an individually oversized photo before packing it',async()=>{
  const encode=vi.fn()
   .mockResolvedValueOnce('A'.repeat(BATCH_REQUEST_MAX_BYTES))
   .mockResolvedValueOnce('AAAA');

  const requests=await prepareBatchAnalysisRequests([new File(['x'],'a.jpg')],encode,[7]);

  expect(JSON.parse(requests[0].body).images).toEqual(['AAAA']);
  expect(requests[0].sourceIndices).toEqual([7]);
  expect(encode).toHaveBeenCalledTimes(2);
  expect(encode.mock.calls[1][1]).toBeLessThanOrEqual(2048);
 });
 it('stops when one photo cannot fit after bounded OCR-safe reductions',async()=>{
  const encode=vi.fn().mockResolvedValue('A'.repeat(BATCH_REQUEST_MAX_BYTES));
  await expect(prepareBatchAnalysisRequests([new File(['x'],'a.jpg')],encode)).rejects.toThrow('사진 한 장');
  expect(encode.mock.calls.length).toBeGreaterThan(2);
  expect(encode.mock.calls.length).toBeLessThanOrEqual(5);
 });
 it('preserves quality when all photos fit one request',async()=>{
  const encode=vi.fn().mockResolvedValue('AAAA');
  const requests=await prepareBatchAnalysisRequests([new File(['x'],'a.jpg')],encode);
  expect(requests).toEqual([{body:'{"images":["AAAA"]}',sourceIndices:[0]}]);
  expect(encode).toHaveBeenCalledTimes(1);
 });
 it('explains plaintext platform failures',async()=>{
  expect(await batchAnalysisError(new Response('FUNCTION_PAYLOAD_TOO_LARGE',{status:413}))).toContain('용량');
  expect(await batchAnalysisError(new Response('timeout',{status:504}))).toContain('시간');
  expect(await batchAnalysisError(new Response(JSON.stringify({error:'일일 체험 한도를 초과했습니다'}),{status:429}))).toContain('체험 한도');
 });
});
