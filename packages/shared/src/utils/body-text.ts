// 스크린샷에서 읽은 글에는 상태 표시줄(시간·통신사·배터리), 앱 이름, 좋아요·댓글 수 같은 화면 장식이 섞입니다.
// 저장된 원문은 그대로 두고, 화면에 보여 주거나 복사할 때만 이런 줄을 걷어 냅니다.
const STATUS_TIME = /^(?:(?:SKT|KT|LG\s?U\+|LTE|5G)\s+)*(?:오전|오후|AM|PM)?\s*\d{1,2}:\d{2}(?:\s*(?:AM|PM))?(?:\s+(?:LTE|5G|4G|\d{1,3}%?)(?!\d))*$/i;
// 상태 표시줄은 짧습니다. 긴 줄은 정규식 검사 전에 본문으로 봐서, 숫자가 길게 이어진 줄에서도 검사 시간이 늘지 않게 합니다.
const MAX_CHROME_LINE_LENGTH = 40;
const BARE_COUNT = /^[\d.,]+\s*(?:[KkMm만천]|개|회)?$/;
const APP_NAMES = new Set(['instagram', 'threads', 'youtube', 'tiktok', '인스타그램', '스레드', '유튜브', 'naver', '네이버']);

function isChromeLine(line: string): boolean {
  const text = line.trim();
  if (!text || text.length > MAX_CHROME_LINE_LENGTH) return false;
  return STATUS_TIME.test(text) || BARE_COUNT.test(text) || APP_NAMES.has(text.toLowerCase());
}

export function cleanBodyText(text: string | null | undefined): string {
  if (!text) return '';
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter(line => !isChromeLine(line));
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
