import { it, expect, vi } from 'vitest';
import { draftResult, searchJournal, analyzeDraft, updateJournalEntry } from '../lib/journal-entry';
import { SAMPLE_CAPTURES } from '../lib/sample-captures';
it('서로 다른 릴스를 구분하고 메모, 주제, 원본과 추출 정보를 함께 보존합니다', () => {
  const url = 'https://www.instagram.com/reel/ExampleTest/';
  const entry = draftResult({ url, note: '친구가 추천한 카페', topic: '여행' });
  expect(entry.title).toContain('ExampleTest');
  expect(searchJournal({ ...SAMPLE_CAPTURES[0], ...entry }, '인스타 친구')).toBe(true);
  expect(searchJournal({ ...SAMPLE_CAPTURES[0], ...entry }, '유튜브 친구')).toBe(false);
  expect(entry.title).not.toEqual(draftResult({ url: 'https://www.instagram.com/reel/other/' }).title);
  expect(entry.links[0]).toBe(url);
  expect(entry.tags).toContain('여행');
  expect(entry.summary).toContain('친구');
  expect(() => draftResult({ url: 'javascript:bad' })).toThrow();
  const withUserInfo = new URL('https://example.org');
  withUserInfo.username = 'sample';
  expect(() => draftResult({ url: withUserInfo.href })).toThrow();
  expect(() => draftResult({ note: '  ' })).toThrow();
  const enriched = draftResult(
    { url, note: '메모', topic: '공간' },
    { ...entry, title: '공원', extractedText: '마포', places: [{ name: '공원' }], tags: ['산책'] },
  );
  expect(enriched).toMatchObject({
    title: '공원',
    extractedText: '마포',
    places: [{ name: '공원' }],
    tags: ['공간', '산책'],
  });
  expect(enriched.summary).toContain('메모');
});
it('글에서 링크와 태그를 꺼내고 단서 여러 개로 검색합니다', () => {
  const d = draftResult({ note: '강릉 #여행 https://example.org/cafe' });
  expect(d.links).toContain('https://example.org/cafe');
  expect(d.tags).toContain('여행');
  expect(
    searchJournal({ ...SAMPLE_CAPTURES[0], ...d, places: [{ name: '바다', address: '안목' }] }, '안목 여행'),
  ).toBe(true);
});
it('읽지 못한 소셜 게시물도 원문과 메모를 남깁니다', async () => {
  const url = 'https://www.instagram.com/reel/ExampleTest/';
  const request = vi.fn().mockResolvedValue({ ok: false });
  const out = await analyzeDraft({ url, note: '참고' }, request);
  expect(out.result.links[0]).toBe(url);
  expect(out.notice).toContain('원문');
  expect(request).toHaveBeenCalledTimes(1);
});
it('편집은 본인 소유의 삭제되지 않은 한 건으로 제한하고 추출문은 유지합니다', async () => {
  const query: any = {};
  for (const key of ['from', 'update', 'eq', 'is', 'select']) query[key] = vi.fn(() => query);
  query.single = vi
    .fn()
    .mockResolvedValue({ error: null, data: { id: 5, title: '제목', links: [], tags: [], places: [] } });
  await updateJournalEntry(query, 'owner', 5, { title: '제목', summary: '메모' });
  expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
  expect(query.eq).toHaveBeenCalledWith('id', 5);
  expect(query.is).toHaveBeenCalledWith('deleted_at', null);
  expect(query.update).toHaveBeenCalledWith({ title: '제목', summary: '메모' });
});
it('사진 분석을 꺼도 원본 파일과 링크를 그대로 저장할 수 있다', async () => {
  const file = new File(['photo'], 'sample.jpg', { type: 'image/jpeg' }),
    request = vi.fn();
  const input = { file, note: '창가', url: 'https://www.instagram.com/reel/ExampleTest/' };
  const prepared = await analyzeDraft(input, request, false);
  expect(request).not.toHaveBeenCalled();
  expect(prepared.file).toBe(file);
  expect(prepared.result.summary).toBe('창가');
  expect(prepared.result.links).toEqual([input.url]);
});
it('사진과 주제를 바꿀 때 지정하지 않은 원문과 추출문은 덮어쓰지 않는다', async () => {
  const query: any = {};
  for (const key of ['from', 'update', 'eq', 'is', 'select']) query[key] = vi.fn(() => query);
  query.single = vi.fn().mockResolvedValue({ data: { id: 5, links: [], tags: [], places: [] } });
  await updateJournalEntry(query, 'owner', 5, {
    title: '제목',
    summary: '메모',
    tags: ['산책'],
    imageUrl: 'owner/1.png',
  });
  expect(query.update).toHaveBeenCalledWith({
    title: '제목',
    summary: '메모',
    tags: ['산책'],
    image_url: 'owner/1.png',
  });
});
it('미리보기에서 링크를 읽지 못하면 주소와 메모만 저장한다', async () => {
  const request = vi.fn().mockResolvedValue({ ok: false });
  const input = { url: 'https://www.instagram.com/reel/ExampleTest/', note: '산책' };
  const out = await analyzeDraft(input, request, false, true);
  expect(request).toHaveBeenCalledWith('/api/analyze-link', expect.stringContaining('"metadataOnly":true'));
  expect(out.result.links).toEqual([input.url]);
  expect(out.result.summary).toBe(input.note);
  expect(out.notice).toContain('원문');
});
