import { expect, it } from 'vitest';
import { classifyArchiveCapture } from '@scrave/shared';
import { draftResult, searchJournal } from '../lib/journal-entry';
import { applyReading } from '../lib/journal-ocr';
import { SAMPLE_CAPTURES } from '../lib/sample-captures';

const draft = { file: new File([], 'IMG_0123.PNG') };
const base = draftResult(draft);
it('상태 표시와 팔로우 줄을 제목에서 빼고 읽은 본문으로 검색한다', () => {
  const text =
    '11:20 이 = a\n_dot.move 님과 andy__wormhole 팔로우\n클로드에 디자인 재료 붙이는 플러그인 5개\n설치는 터미널에 한 줄씩 붙여넣기';
  const result = applyReading(base, text, draft.file);
  expect(result.title).toBe('클로드에 디자인 재료 붙이는 플러그인 5개');
  expect(result.extractedText).toContain('터미널');
  expect(classifyArchiveCapture(result)).toBe('questions');
  expect(searchJournal({ ...SAMPLE_CAPTURES[0], ...result }, '터미널 디자인')).toBe(true);
});
it.each([
  ['장바구니\n구매하기', 'shopping'],
  ['항공권 예약 완료', 'travel'],
  ['영업시간\n네이버 지도\n카페', 'places'],
  ['카페 인테리어 추천', 'shopping'],
  ['클로드에 디자인 재료 붙이는 플러그인', 'questions'],
])('읽은 글로 분류한다 %s', (text, section) => {
  expect(classifyArchiveCapture(applyReading(base, text, draft.file))).toBe(section);
});
it('메모, 직접 쓴 제목, 링크, 주제와 원문 정보를 보존한다', () => {
  const original = draftResult({
    ...draft,
    title: '내 제목',
    topic: '디자인',
    note: '나중에',
    url: 'https://www.instagram.com/reel/Dg8shP0BN8t/',
  });
  const result = applyReading({ ...original, extractedText: '원문' }, '사진 속 글', draft.file);
  expect(result).toMatchObject({
    title: '내 제목',
    summary: '나중에',
    links: original.links,
    tags: ['디자인'],
    source: 'instagram',
  });
  expect(result.extractedText).toContain('사진 속 글');
  expect(result.extractedText).toContain('원문');
  expect(applyReading(original, ' . ! ', draft.file)).toEqual(original);
});
