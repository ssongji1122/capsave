// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { AI_MODEL_ENDPOINT, MAX_FREE_CAPTURES } from '@scrave/shared';
import { POST } from '@/app/api/analyze-link/route';

const { auth, count } = vi.hoisted(() => ({ auth: vi.fn(), count: vi.fn() }));
vi.mock('@/lib/api-auth', () => ({ getAuthUserAndTouch: auth, getRequestSupabaseClient: vi.fn() }));
vi.mock('@scrave/shared', async importActual => ({
  ...await importActual<typeof import('@scrave/shared')>(), countUserCaptures: count,
}));

const post = 'https://www.instagram.com/reel/post123/';
const image = 'https://scontent.xx.fbcdn.net/post.jpg';
const fetchMock = vi.fn<typeof fetch>();
function request(url = post) {
  return POST(new NextRequest('https://example.org/api/analyze-link', {
    method: 'POST', body: JSON.stringify({ url }),
  }));
}
function embed(caption: string, images: string[] = []) {
  return new Response(`<div class="Caption"><a data-log-event="captionProfileClick">guide</a>
    ${caption}<div class="CaptionComments">${images.map(url => JSON.stringify({ is_video: false, display_url: url })).join(',')}`);
}
function model(names: string[]) {
  const result = { title: '산책', category: 'place', places: names.map(name => ({ name })), links: [post] };
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }] });
}
function modelParts() {
  return fetchMock.mock.calls.filter(([url]) => String(url).startsWith(AI_MODEL_ENDPOINT))
    .map(([, init]) => JSON.parse(String(init?.body)).contents[0].parts);
}
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock.mockReset());
  vi.stubEnv('GEMINI_API_KEY', 'test');
  auth.mockResolvedValue({ id: 'reader' });
  count.mockResolvedValue(0);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('requires login and rejects unsupported links before fetching', async () => {
  auth.mockResolvedValueOnce(null);
  expect((await request()).status).toBe(401);
  expect((await request('https://example.org/post')).status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
});
it('enforces the free limit before reading posts', async () => {
  count.mockResolvedValue(MAX_FREE_CAPTURES);
  expect((await request()).status).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
});
it('returns 502 for an unavailable original without calling Gemini', async () => {
  fetchMock.mockResolvedValueOnce(new Response('<html>Login</html>'));
  expect((await request()).status).toBe(502);
  expect(modelParts()).toEqual([]);
});
it('accepts sufficient caption evidence in one text-only call', async () => {
  fetchMock.mockResolvedValueOnce(embed('서울 1곳')).mockResolvedValueOnce(model(['남산']));
  const response = await request(post + '?share=123');
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ usedImages: false, cover: null,
    result: { source: 'instagram', sourceAccountId: '@guide', links: [post] } });
  expect(modelParts()).toEqual([[{ text: expect.stringContaining('서울 1곳') }]]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
it('adds resized JPEGs only on the second call and reuses the download for the cover', async () => {
  const original = await sharp({ create: { width: 1500, height: 100, channels: 3, background: 'white' } }).png().toBuffer();
  fetchMock.mockResolvedValueOnce(embed('서울 2곳', [image]))
    .mockResolvedValueOnce(model(['남산'])).mockResolvedValueOnce(new Response(new Uint8Array(original)))
    .mockResolvedValueOnce(model(['남산', '한강']));
  const response = await request();
  expect(response.status).toBe(200);
  const { result, usedImages, cover } = await response.json();
  expect(usedImages).toBe(true);
  expect(result.places).toHaveLength(2);
  expect(modelParts()).toHaveLength(2);
  const [first, second] = modelParts();
  expect(first).toHaveLength(1);
  expect(second[1].inlineData.mimeType).toBe('image/jpeg');
  expect(await sharp(Buffer.from(second[1].inlineData.data, 'base64')).metadata()).toMatchObject({ width: 1024, format: 'jpeg' });
  expect(await sharp(Buffer.from(cover, 'base64')).metadata()).toMatchObject({ width: 720, format: 'jpeg' });
  expect(fetchMock.mock.calls.filter(([url]) => url === image)).toHaveLength(1);
});
it('never downloads an untrusted Threads image', async () => {
  fetchMock.mockResolvedValueOnce(new Response('<meta property="og:description" content="글"><meta property="og:image" content="https://example.org/p.jpg">'))
    .mockResolvedValueOnce(model([]));
  const response = await request('https://www.threads.com/@writer/post/A1?x=1');
  expect(await response.json()).toMatchObject({ result: { source: 'threads', sourceAccountId: '@writer' }, usedImages: false, cover: null });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('downloads only the cover when a carousel caption is sufficient', async () => {
  const firstPhoto = await sharp({ create: { width: 800, height: 60, channels: 3, background: 'white' } }).jpeg().toBuffer();
  fetchMock.mockResolvedValueOnce(embed('서울 1곳', [image, image.replace('post.jpg', 'slide2.jpg')]))
    .mockResolvedValueOnce(model(['남산'])).mockResolvedValueOnce(new Response(new Uint8Array(firstPhoto)));
  const response = await request();
  const { usedImages, cover } = await response.json();
  expect(modelParts()).toEqual([[{ text: expect.stringContaining('서울 1곳') }]]);
  expect(usedImages).toBe(false);
  expect(await sharp(Buffer.from(cover, 'base64')).metadata()).toMatchObject({ width: 720, format: 'jpeg' });
  expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
    post + 'embed/captioned/', expect.stringContaining(AI_MODEL_ENDPOINT), image,
  ]);
});
it('rejects an unreadable image-only post', async () => {
  fetchMock.mockResolvedValueOnce(new Response(`<meta property="og:image" content="${image}">`))
    .mockResolvedValueOnce(model([])).mockResolvedValueOnce(new Response(null, { status: 404 }));
  const response = await request('https://threads.net/@user/post/A1');
  expect(response.status).toBe(502);
  expect((await response.json()).error).toBe('게시물을 읽지 못했습니다. 비공개 게시물이거나 주소가 바뀌었을 수 있습니다.');
});

it('미리보기는 공개 본문과 첫 이미지만 읽고 모델을 호출하지 않는다',async()=>{
 const original=await sharp({create:{width:20,height:20,channels:3,background:'white'}}).jpeg().toBuffer();
 fetchMock.mockResolvedValueOnce(embed('한강 산책',[image])).mockResolvedValueOnce(new Response(new Uint8Array(original)));
 const response=await POST(new NextRequest('https://example.org/api/analyze-link',{method:'POST',body:JSON.stringify({url:post,metadataOnly:true})}));
 expect(await response.json()).toMatchObject({result:{summary:expect.stringContaining('한강 산책')},cover:expect.any(String)});
 expect(modelParts()).toEqual([]);
});

it.each([
  ['https://youtu.be/abcdefghijk?si=abc','https://www.youtube.com/watch?v=abcdefghijk'],
  ['https://blog.naver.com/scrave/1234?x=1','https://m.blog.naver.com/scrave/1234']
])('공개 페이지 %s의 제목과 설명을 읽고 외부 이미지 주소는 무시한다', async(url,canonical)=>{
 fetchMock.mockResolvedValueOnce(new Response('<meta property="og:title" content="한강"><meta property="og:description" content="산책"><meta property="og:image" content="https://example.org/p.jpg">'));
 const response=await POST(new NextRequest('https://example.org/api/analyze-link',{method:'POST',body:JSON.stringify({url,metadataOnly:true})}));
 expect(await response.json()).toMatchObject({result:{title:'한강',summary:'산책'},cover:null});
 expect(fetchMock).toHaveBeenCalledTimes(1);
 expect(fetchMock).toHaveBeenCalledWith(canonical,expect.objectContaining({redirect:'error'}));
});

it('미리보기 배포에서는 요청 옵션이 없어도 유료 분석을 호출하지 않는다',async()=>{
 vi.stubEnv('VERCEL_ENV','preview');
 fetchMock.mockResolvedValueOnce(embed('한강 산책'));
 expect((await request()).status).toBe(200);
 expect(modelParts()).toEqual([]);
});
