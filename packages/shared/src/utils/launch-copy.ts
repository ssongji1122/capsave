import { AI_DATA_USE_NOTICE } from '../ai/config';
import { MAX_FREE_CAPTURES } from '../supabase/queries';

/** 출시 첫 화면과 업로드 직전에 웹·앱이 함께 쓰는 문구입니다. 숫자는 실제 한도 상수에서 가져옵니다. */
export const APP_NAME = 'Scrave';
export const APP_NAME_KO = '스크레이브';

/** 로그인하지 않은 사용자가 IP별로 하루에 분석할 수 있는 횟수입니다. 서버 한도와 화면 문구가 같은 값을 씁니다. */
export const GUEST_DAILY_ANALYSES = 10;

export const LAUNCH_TAGLINE = '여기저기 저장한 것들, 한곳에.';

export const ARCHIVE_PROMISE = '앱마다 흩어진 캡처와 링크, 메모를 모아 두세요. 어디서 봤는지 잊어도 기억나는 말로 다시 찾을 수 있어요.';
export const FIRST_SAVE_PROMPT = '그거, 어디에 저장했더라?';
export const TASTE_LINE = '내가 좋아한 것들이 쌓이는 곳.';
export const ACCOUNT_PLAN_LINE = `내 계정에 기록을 ${MAX_FREE_CAPTURES}개까지 무료로 저장할 수 있어요.`;

export const INPUT_METHODS_LINE = '스크린샷을 고르거나 붙여 넣어 보세요. 로그인하면 사진과 링크, 메모를 함께 모으고 검색할 수 있어요.';

export const PHOTO_PRIVACY_LINE = `분석을 위해 사진을 Google Gemini로 보내요. ${AI_DATA_USE_NOTICE} 자동 가져오기 사진은 우리 서버에 저장하지 않아요.`;

export const PHOTO_ACCESS_LINE = '사진 전체 접근은 허락하지 않아도 돼요. 「선택한 사진만」으로 직접 골라 쓸 수 있어요.';

export const FREE_PLAN_LINE = `로그인 없이 하루 ${GUEST_DAILY_ANALYSES}번, 가입하면 ${MAX_FREE_CAPTURES}개까지 무료예요.`;

export const FREE_PLAN_FULL_LINE = `${MAX_FREE_CAPTURES}개가 차면 새로 저장할 수 없어요. 저장한 기록은 그대로 볼 수 있고, 지운 만큼 다시 저장할 수 있어요.`;

/** 웹은 사진첩 권한 없이 사용자가 고른 파일만 읽습니다. 저장 위치는 로그인 여부에 따라 다릅니다. */
export const WEB_GUEST_PHOTO_LINE = `고른 사진만 읽어요. 분석을 위해 Google Gemini로 보내요. ${AI_DATA_USE_NOTICE} 로그인 전 사진은 이 브라우저에만 저장해요.`;
export const WEB_ACCOUNT_PHOTO_LINE = `고른 사진만 읽어요. 분석을 위해 Google Gemini로 보내요. ${AI_DATA_USE_NOTICE} 저장한 사진은 내 계정에 보관해요.`;

/** 앱은 로그인한 뒤에 쓰므로 링크 붙여 넣기를 조건 없이 안내합니다. */
export const MOBILE_INPUT_METHODS_LINE = '스크린샷을 가져오거나 인스타그램·스레드 링크를 붙여 넣으세요. 기억나는 단어로 다시 찾을 수 있어요.';
