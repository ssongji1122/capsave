import { describe, expect, it } from 'vitest';
import { buildCaptureShareText, MAX_SHARED_PLACES } from '../utils/capture-share';

describe('buildCaptureShareText', () => {
  it('제목·요약·장소별 지도 링크·원문 링크를 순서대로 담습니다', () => {
    const text = buildCaptureShareText({
      title: '겨울에 가기 좋은 곳',
      summary: '눈 내린 풍경이 좋은 국내 여행지',
      places: [
        { name: '대관령 양떼목장', address: '강원 평창군' },
        { name: '덕유산', address: null },
      ],
      links: ['https://www.instagram.com/p/abc'],
    });

    expect(text.split('\n')[0]).toBe('겨울에 가기 좋은 곳');
    expect(text).toContain('눈 내린 풍경이 좋은 국내 여행지');
    expect(text).toContain('1. 대관령 양떼목장 (강원 평창군)');
    expect(text).toContain('2. 덕유산');
    expect(text).toContain(encodeURIComponent('대관령 양떼목장 강원 평창군'));
    expect(text).toContain('https://www.instagram.com/p/abc');
  });

  it('장소가 없으면 장소 묶음을 넣지 않습니다', () => {
    const text = buildCaptureShareText({ title: '프롬프트 팁', summary: '', places: [], links: [] });
    expect(text).not.toContain('장소');
    expect(text.trim()).toBe('프롬프트 팁\n\nScrave로 정리한 캡처입니다.');
  });

  it(`장소는 앞에서부터 ${MAX_SHARED_PLACES}곳까지만 담고 나머지 수를 알립니다`, () => {
    const places = Array.from({ length: MAX_SHARED_PLACES + 2 }, (_, i) => ({ name: `장소${i + 1}`, address: null }));
    const text = buildCaptureShareText({ title: '목록', summary: '', places, links: [] });
    expect(text).toContain(`${MAX_SHARED_PLACES}. 장소${MAX_SHARED_PLACES}`);
    expect(text).not.toContain(`장소${MAX_SHARED_PLACES + 1}`);
    expect(text).toContain('외 2곳');
  });

  it('같은 링크는 한 번만 넣고 http(s)가 아닌 값은 뺍니다', () => {
    const text = buildCaptureShareText({
      title: 't', summary: '', places: [],
      links: ['https://a.com', 'https://a.com', 'javascript:alert(1)'],
    });
    expect(text.match(/https:\/\/a\.com/g)).toHaveLength(1);
    expect(text).not.toContain('javascript:');
  });
});
