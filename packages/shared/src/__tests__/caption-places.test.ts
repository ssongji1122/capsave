import { describe, expect, it } from 'vitest';
import { captionPlacesSufficient } from '../utils/caption-places';

describe('captionPlacesSufficient', () => {
  const places = [{ name: '한강' }, { name: '남산' }];
  it.each(['2곳', '2 군데', '2개', '2 SPOTS', '1 place', '서울 산책'])('%s', (caption) => {
    expect(captionPlacesSufficient(caption, places)).toBe(true);
  });
  it('requires the advertised number, and always at least one place', () => {
    expect(captionPlacesSufficient('12 places', places)).toBe(false);
    expect(captionPlacesSufficient('서울 산책', [])).toBe(false);
    expect(captionPlacesSufficient('0곳', [])).toBe(false);
  });
  it('ignores product counts and implausibly large numbers', () => {
    expect(captionPlacesSufficient('딸기 케이크 1000개 판매', places)).toBe(true);
    expect(captionPlacesSufficient('100곳 중 엄선', places)).toBe(true);
    expect(captionPlacesSufficient('성수 카페 10곳', places)).toBe(false);
  });
});
