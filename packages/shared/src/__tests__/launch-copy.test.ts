import { describe, expect, it } from 'vitest';
import {
  APP_NAME,
  APP_NAME_KO,
  FREE_PLAN_FULL_LINE,
  FREE_PLAN_LINE,
  GUEST_DAILY_ANALYSES,
  INPUT_METHODS_LINE,
  LAUNCH_TAGLINE,
  MOBILE_INPUT_METHODS_LINE,
  PHOTO_ACCESS_LINE,
  PHOTO_PRIVACY_LINE,
  WEB_ACCOUNT_PHOTO_LINE,
  WEB_GUEST_PHOTO_LINE,
} from '../utils/launch-copy';
import { MAX_FREE_CAPTURES } from '../supabase/queries';

describe('출시 첫 화면 문구', () => {
  it('앱 이름 옆에 한글 이름을 붙입니다', () => {
    expect(`${APP_NAME} ${APP_NAME_KO}`).toBe('Scrave 스크레이브');
  });

  it('첫 문장은 쓰는 장면을 말합니다', () => {
    expect(LAUNCH_TAGLINE).toBe('여기저기 저장한 것들, 한곳에.');
    expect(LAUNCH_TAGLINE).not.toContain('오거나이저');
  });

  it('넣는 방법을 한 줄로 말합니다', () => {
    expect(INPUT_METHODS_LINE).toContain('스크린샷');
    expect(INPUT_METHODS_LINE).toContain('링크');
    expect(INPUT_METHODS_LINE).toContain('메모');
    expect(MOBILE_INPUT_METHODS_LINE).toContain('스크린샷');
    expect(MOBILE_INPUT_METHODS_LINE).toContain('링크');
  });

  it('사진이 어디로 가는지와 사진 전체 접근이 필요 없다는 점을 말합니다', () => {
    expect(PHOTO_PRIVACY_LINE).toBe('분석을 위해 사진을 Google Gemini로 보내요. 보낸 자료는 구글의 제품 개선에 쓰일 수 있어요. 자동 가져오기 사진은 우리 서버에 저장하지 않아요.');
    expect(PHOTO_ACCESS_LINE).toContain('사진 전체 접근');
  });

  it('웹은 고른 사진만 읽고 저장 위치를 로그인 여부대로 말합니다', () => {
    for (const line of [WEB_GUEST_PHOTO_LINE, WEB_ACCOUNT_PHOTO_LINE]) {
      expect(line).toContain('고른 사진만');
      expect(line).toContain('Google Gemini');
      expect(line).toContain('제품 개선에 쓰일 수 있어요');
    }
    expect(WEB_GUEST_PHOTO_LINE).toContain('이 브라우저');
  });

  it('무료 범위는 실제 한도 숫자로 한 문장에 씁니다', () => {
    expect(GUEST_DAILY_ANALYSES).toBe(10);
    expect(FREE_PLAN_LINE).toBe(`로그인 없이 하루 10번, 가입하면 ${MAX_FREE_CAPTURES}개까지 무료예요.`);
    expect(FREE_PLAN_FULL_LINE).toContain(`${MAX_FREE_CAPTURES}개가 차면`);
  });
});
