import { describe, expect, it } from 'vitest';
import { classifyArchiveCapture, buildArchiveLinks, ARCHIVE_SECTIONS, buildSourceQuery } from '../utils/capture-archive';
const base = { category: 'text' as const, title: '', summary: '', extractedText: '', tags: [] as string[], links: [] as string[], places: [] as {name:string;address?:string}[] };
describe('capture archive', () => {
 it('keeps four browsing sections without changing persisted categories', () => expect(ARCHIVE_SECTIONS.map(x=>x.id)).toEqual(['shopping','places','questions','travel']));
 it('classifies tickets before places and shopping before generic prices', () => {
  expect(classifyArchiveCapture({...base,title:'항공권',places:[{name:'인천공항'}]})).toBe('travel');
  expect(classifyArchiveCapture({...base,title:'무선 이어폰',extractedText:'상품 배송 옵션 장바구니 29,000원'})).toBe('shopping');
  expect(classifyArchiveCapture({...base,category:'place',title:'카페'})).toBe('places');
  expect(classifyArchiveCapture({...base,title:'사진 촬영 방법'})).toBe('questions');
  expect(classifyArchiveCapture({...base,title:'여행 준비 메모'})).toBe('travel');
 });
 it('treats a purchase button as shopping but not a product word inside an account name', () => {
  expect(classifyArchiveCapture({...base,title:'AirPods 5',extractedText:'₩199,000부터 구입하기'})).toBe('shopping');
  expect(classifyArchiveCapture({...base,title:'꽃 그림 프롬프트',extractedText:'PROMPTS Ink Flowers joshproductletter'})).toBe('questions');
 });
 it('rejects unsafe source URLs and labels searches separately', () => {
  const links=buildArchiveLinks({...base,title:'이어폰 상품',links:['javascript:alert(1)','https://example.com/item','https://example.com/item']});
  expect(links.filter(x=>x.kind==='source')).toHaveLength(1);
  expect(links.find(x=>x.kind==='shopping')?.url).toContain('search.shopping.naver.com');
  expect(links.every(x=>/^https?:/.test(x.url))).toBe(true);
 });
 it('preserves exact place names and encodes addresses in map searches', () => {
  const links=buildArchiveLinks({...base,category:'place',places:[{name:'A&B 카페',address:'서울 성동구'}]});
  expect(links.some(x=>x.kind==='map'&&decodeURIComponent(x.url).includes('A&B 카페 서울 성동구'))).toBe(true);
 });
 it('does not send reservation codes, phone numbers or body text as search query', () => {
  const query=buildSourceQuery({...base,title:'예약번호 ABC123 연락처 010-1234-5678',extractedText:'PRIVATE',summary:'private'});
  expect(query).toBe('');
  expect(buildSourceQuery({...base,title:'이어폰 상품',links:['https://example.com/private?token=SECRET']})).not.toContain('SECRET');
 });
});

it('deduplicates map destinations repeated across outbound and return flights',()=>{
 const links=buildArchiveLinks({...base,title:'항공권',places:[{name:'인천국제공항'},{name:'인천국제공항'}]});
 expect(links.filter(x=>x.kind==='map')).toHaveLength(2);
});

it('does not send an old flight timestamp to map search as an address',()=>{
 const links=buildArchiveLinks({...base,title:'항공권',places:[{name:'인천공항',address:'2026-11-05 20:20'}]});
 expect(links.filter(x=>x.kind==='map').every(x=>!decodeURIComponent(x.url).includes('2026-11-05'))).toBe(true);
});

 it('searches a place with its address to disambiguate branches', () => {
  expect(buildSourceQuery({...base, category:'place',title:'조용한 카페',places:[{name:'렉커피',address:'후쿠오카 텐진 1-11-1'}]})).toBe('렉커피 후쿠오카 텐진 1-11-1');
 });
 it('uses a supplied public address when a place name is empty', () => {
  expect(buildSourceQuery({...base,category:'place',title:'저장한 장소',places:[{name:'',address:'서울 성동구 성덕정15길 12'}]})).toBe('서울 성동구 성덕정15길 12');
 });
 it('keeps schedule timestamps out of source searches', () => {
  expect(buildSourceQuery({...base,category:'place',places:[{name:'인천공항',address:'2026-11-05 20:20'}]})).toBe('인천공항');
 });

it('keeps map labels after generated map URLs are saved and reloaded',()=>{
 const capture={...base,places:[{name:'인천공항'}]};
 const generated=buildArchiveLinks(capture).filter(x=>x.kind==='map');
 const reopened=buildArchiveLinks({...capture,links:generated.map(x=>x.url)});
 expect(reopened.filter(x=>x.kind==='map')).toEqual(generated);
});

it('keeps command-line terminal instructions out of travel',()=>{
 expect(classifyArchiveCapture({...base,title:'Artemis',extractedText:'터미널에서 아래 입력 git clone'})).toBe('questions');
 expect(classifyArchiveCapture({...base,title:'인천공항 1터미널'})).toBe('travel');
});

it.each(['가격 비교', '가격비교'])('메모에 %s가 있으면 제목으로만 쇼핑을 검색한다', summary => {
  const links = buildArchiveLinks({ ...base, title: '창가 독서등', summary: summary + ' #거실' });
  const compare = links.find(link => link.kind === 'shopping');
  expect(compare).toBeDefined();
  expect(new URL(compare!.url).searchParams.get('query')).toBe('창가 독서등');
});

it.each([
  'https://smartstore.naver.com/sample/products/872761234',
  'https://www.coupang.com/vp/products/123456789?itemId=555',
])('저장한 상품 주소 %s와 비교 검색을 따로 제공한다', url => {
  const links = buildArchiveLinks({ ...base, title: '창가 독서등', links: [url] });
  expect(links.find(link => link.kind === 'source')?.url).toBe(url);
  expect(links.some(link => link.kind === 'shopping')).toBe(true);
});

it('일반 가격 정보와 상품 주소를 흉내 낸 링크는 쇼핑으로 분류하지 않는다', () => {
  const links = ['https://example.org/?next=https://www.coupang.com/vp/products/123',
    'https://smartstore.naver.com.example.org/a/products/123', 'https://www.coupang.com/'];
  expect(classifyArchiveCapture({ ...base, title: '카페 메뉴 가격', places: [{name: '카페'}], links })).toBe('places');
});
it('플러그인을 인테리어 러그와 구별한다', () => {
  expect(classifyArchiveCapture({ ...base, extractedText: '디자인 플러그인' })).toBe('questions');
  expect(classifyArchiveCapture({ ...base, title: '거실 러그' })).toBe('shopping');
});
