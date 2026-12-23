import { expect, it } from 'vitest';
import { findDuplicate, withPhotoDigest } from '../utils/capture-duplicate';

const digest = '1f'.repeat(32);
const note = { title: '창가', summary: '오후 조명 #거실', links: [], imageUrl: '' };
it('본문의 줄바꿈과 앞뒤 공백을 무시하되 제목만 같은 글은 구분한다', () => {
  expect(findDuplicate([note], { ...note, summary: '  오후\n조명  #거실 ' })?.kind).toBe('text');
  expect(findDuplicate([note], { ...note, summary: '오후 조명' })).toBeUndefined();
  expect(findDuplicate([note], { ...note, summary: '' })).toBeUndefined();
});
it('원문 링크의 추적값만 제거하고 서로 다른 페이지와 위치는 구분한다', () => {
  const saved = { ...note, links: ['https://example.org/a?id=1&utm_source=feed#one'] };
  const match = (url: string) => findDuplicate([saved], { ...note, links: [url] });
  expect(match('https://example.org/a?id=1#one')?.kind).toBe('link');
  expect(match('https://example.org/a?id=2#one')).toBeUndefined();
  expect(match('https://example.org/a?id=1#two')).toBeUndefined();
});
it('같은 인스타그램 게시물과 유튜브 영상의 공유 주소를 알아본다', () => {
  for (const [a, b] of [
    ['https://instagram.com/reel/Seoul/?igsh=x', 'https://www.instagram.com/reel/Seoul/'],
    ['https://youtu.be/abc123?si=x', 'https://www.youtube.com/watch?v=abc123'],
  ])
    expect(findDuplicate([{ ...note, links: [a] }], { summary: '', links: [b] })?.kind).toBe('link');
});
it('사진 내용이 같은 기록을 우선하고 이름이나 메모만 같은 다른 사진은 구분한다', () => {
  const path = withPhotoDigest('u/10_abc.png', digest);
  expect(path).toBe('u/10_abc_' + digest + '.png');
  expect(withPhotoDigest('u/10_abc.png', '../bad')).toBe('u/10_abc.png');
  const photo = { ...note, imageUrl: path };
  expect(findDuplicate([note, photo], note, digest)?.item).toBe(photo);
  expect(findDuplicate([photo], note, 'ff'.repeat(32))).toBeUndefined();
  expect(findDuplicate([{ ...note, imageUri: path }], note, digest)?.kind).toBe('photo');
});
