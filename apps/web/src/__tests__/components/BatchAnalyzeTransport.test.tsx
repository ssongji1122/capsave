import { cleanup,render,screen,waitFor } from '@testing-library/react';
import { afterEach,beforeEach,it,expect,vi } from 'vitest';
import { BatchAnalyzeModal } from '@/components/upload/BatchAnalyzeModal';
const mocks=vi.hoisted(()=>({prepareRequests:vi.fn()}));
vi.mock('@/lib/batch-analysis-request',async importOriginal=>({...await importOriginal<typeof import('@/lib/batch-analysis-request')>(),prepareBatchAnalysisRequests:mocks.prepareRequests}));
vi.mock('@/hooks/useModalFocusTrap',()=>({useModalFocusTrap:()=>({current:null})}));
beforeEach(()=>mocks.prepareRequests.mockReset());
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});

const analysisResult=(title:string,sourceIndex:number)=>({
 category:'text',title,summary:'',places:[],extractedText:'',links:[],tags:[],source:'other',confidence:1,sourceAccountId:null,sourceIndices:[sourceIndex],
});

it('does not send an individually unreadable photo and keeps a readable recovery message',async()=>{
 vi.stubGlobal('URL',class extends URL { static createObjectURL(){return 'blob:preview';} static revokeObjectURL(){} });
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 mocks.prepareRequests.mockRejectedValueOnce(new Error('사진 한 장을 다시 캡처해 주세요.'));
 render(<BatchAnalyzeModal files={[new File(['original'],'a.jpg')]} onSave={vi.fn()} onCancel={vi.fn()}/>);
 await waitFor(()=>expect(screen.getByText('사진 한 장을 다시 캡처해 주세요.')).toBeTruthy());
 expect(fetch).not.toHaveBeenCalled();
});
it('shows the platform payload limit instead of a generic AI failure',async()=>{
 vi.stubGlobal('URL',class extends URL { static createObjectURL(){return 'blob:preview';} static revokeObjectURL(){} });
 mocks.prepareRequests.mockResolvedValueOnce([{body:'{"images":["AAAA"]}',sourceIndices:[0]}]);
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('Request Entity Too Large',{status:413})));
 render(<BatchAnalyzeModal files={[new File(['original'],'a.jpg')]} onSave={vi.fn()} onCancel={vi.fn()}/>);
 await waitFor(()=>expect(screen.getByText(/전송 용량/)).toBeTruthy());
 expect(screen.queryByText('AI 통합 분석 실패')).toBeNull();
});

it('sends ten photos through multiple automatic requests and keeps one result per photo',async()=>{
 vi.stubGlobal('URL',class extends URL { static createObjectURL(){return 'blob:preview';} static revokeObjectURL(){} });
 const files=Array.from({length:10},(_,index)=>new File(['original'],`${index}.jpg`));
 mocks.prepareRequests.mockResolvedValueOnce([
  {body:'first',sourceIndices:[0,1,2,3,4]},
  {body:'second',sourceIndices:[5,6,7,8,9]},
 ]);
 const fetch=vi.fn()
  .mockResolvedValueOnce(new Response(JSON.stringify({results:Array.from({length:5},(_,index)=>analysisResult(`사진 ${index+1}`,index))}),{status:200,headers:{'Content-Type':'application/json'}}))
  .mockResolvedValueOnce(new Response(JSON.stringify({results:Array.from({length:5},(_,index)=>analysisResult(`사진 ${index+6}`,index))}),{status:200,headers:{'Content-Type':'application/json'}}));
 vi.stubGlobal('fetch',fetch);

 render(<BatchAnalyzeModal files={files} onSave={vi.fn()} onCancel={vi.fn()}/>);

 await waitFor(()=>expect(screen.getByText('사진별 분석 10개 완료')).toBeTruthy());
 expect(screen.getByText('사진 1')).toBeTruthy();
 expect(screen.getByText('사진 10')).toBeTruthy();
 expect(fetch).toHaveBeenCalledTimes(2);
});

it('keeps successful photo results when a later automatic request fails',async()=>{
 vi.stubGlobal('URL',class extends URL { static createObjectURL(){return 'blob:preview';} static revokeObjectURL(){} });
 const files=[new File(['first'],'0.jpg'),new File(['second'],'1.jpg')];
 mocks.prepareRequests.mockResolvedValueOnce([
  {body:'first',sourceIndices:[0]},
  {body:'second',sourceIndices:[1]},
 ]);
 vi.stubGlobal('fetch',vi.fn()
  .mockResolvedValueOnce(new Response(JSON.stringify({results:[analysisResult('성공한 사진',0)]}),{status:200,headers:{'Content-Type':'application/json'}}))
  .mockResolvedValueOnce(new Response('Request Entity Too Large',{status:413})));

 render(<BatchAnalyzeModal files={files} onSave={vi.fn()} onCancel={vi.fn()}/>);

 await waitFor(()=>expect(screen.getByText('성공한 사진')).toBeTruthy());
 expect(screen.getByText(/1장은 분석됐고 1장은 완료하지 못했습니다/)).toBeTruthy();
 expect(screen.getByRole('button',{name:'실패한 1장 다시 분석'})).toBeTruthy();
});
