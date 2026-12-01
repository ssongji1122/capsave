// 캡처를 올린 계정을 「인스타그램 · @계정」처럼 보여 주고, 공개 프로필로 바로 갈 수 있게 합니다.
const HANDLE_PATTERN = /^[A-Za-z0-9._-]{1,60}$/;

const SOURCE_LABELS: Record<string, string> = {
  instagram: '인스타그램',
  threads: '스레드',
  youtube: '유튜브',
  naver: '네이버',
  google: '구글',
};

const PROFILE_URLS: Record<string, (handle: string) => string> = {
  instagram: (handle) => `https://www.instagram.com/${handle}/`,
  threads: (handle) => `https://www.threads.net/@${handle}`,
  youtube: (handle) => `https://www.youtube.com/@${handle}`,
};

export interface SourceAccount {
  /** 앱 이름. 알 수 없는 출처면 null */
  appLabel: string | null;
  /** 화면에 보일 계정, 예: @ohneis652 */
  handle: string;
  /** 공개 프로필 주소. 만들 수 없으면 null */
  profileUrl: string | null;
}

export function getSourceAccount(source: string | null | undefined, accountId: string | null | undefined): SourceAccount | null {
  const raw = accountId?.trim().replace(/^@+/, '');
  if (!raw || !HANDLE_PATTERN.test(raw)) return null;
  const key = source ?? 'other';
  const toUrl = PROFILE_URLS[key];
  return {
    appLabel: SOURCE_LABELS[key] ?? null,
    handle: `@${raw}`,
    profileUrl: toUrl ? toUrl(raw) : null,
  };
}
