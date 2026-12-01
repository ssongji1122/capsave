import { describe, expect, it } from 'vitest';
import { getSourceAccount } from '../utils/source-account';

describe('getSourceAccount', () => {
  it('앱별 공개 프로필 주소를 만듭니다', () => {
    expect(getSourceAccount('instagram', '@ohneis652')).toEqual({
      appLabel: '인스타그램', handle: '@ohneis652', profileUrl: 'https://www.instagram.com/ohneis652/',
    });
    expect(getSourceAccount('threads', 'ai_tusol')?.profileUrl).toBe('https://www.threads.net/@ai_tusol');
    expect(getSourceAccount('youtube', '@bossonlytalks')?.profileUrl).toBe('https://www.youtube.com/@bossonlytalks');
  });

  it('프로필 주소를 모르는 출처는 계정만 보여 줍니다', () => {
    expect(getSourceAccount('other', 'someone')).toEqual({ appLabel: null, handle: '@someone', profileUrl: null });
  });

  it('비었거나 주소에 넣을 수 없는 값은 버립니다', () => {
    expect(getSourceAccount('instagram', null)).toBeNull();
    expect(getSourceAccount('instagram', '  ')).toBeNull();
    expect(getSourceAccount('instagram', 'a/../b')).toBeNull();
    expect(getSourceAccount('instagram', '계정 이름')).toBeNull();
  });
});
