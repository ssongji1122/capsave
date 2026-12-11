import { getMapLinks, type CaptureActionItem, type MapLink, type MapProvider } from '@scrave/shared';

const ICS_ALL_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ICS_WITH_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_EVENT_MS = 60 * 60 * 1000;
export const ICS_FILE_NAME = '일정.ics';

export type DetailRowAction = 'phone' | 'calendar' | 'map' | 'link' | 'none';

export interface DetailRow {
  id: string;
  key: string;
  value: string;
  action: DetailRowAction;
  href?: string;
  actionLabel?: string;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function utcStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`
    + `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function dateStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&');
}

/** 「2026-12-09」 또는 「2026-12-09 08:25」(한국 시각)를 달력 파일 내용으로 바꿉니다. 읽을 수 없는 값은 null입니다. */
export function buildIcs(title: string, value: string, now: Date = new Date()): string | null {
  const allDay = ICS_ALL_DAY.exec(value.trim());
  const timed = ICS_WITH_TIME.exec(value.trim());
  const match = allDay ?? timed;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const base = Date.UTC(year, month - 1, day);
  const check = new Date(base);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Scrave//KO', 'BEGIN:VEVENT'];
  let uidStamp: string;
  if (allDay) {
    uidStamp = dateStamp(check);
    lines.push(`UID:${uidStamp}-${encodeURIComponent(title)}@scrave`, `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;VALUE=DATE:${uidStamp}`, `DTEND;VALUE=DATE:${dateStamp(new Date(base + DAY_MS))}`);
  } else {
    const start = new Date(base + (Number(match[4]) * 60 + Number(match[5])) * 60 * 1000 - KST_OFFSET_MS);
    uidStamp = utcStamp(start);
    lines.push(`UID:${uidStamp}-${encodeURIComponent(title)}@scrave`, `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${uidStamp}`, `DTEND:${utcStamp(new Date(start.getTime() + DEFAULT_EVENT_MS))}`);
  }
  lines.push(`SUMMARY:${escapeIcsText(title.trim() || 'Scrave 일정')}`, 'END:VEVENT', 'END:VCALENDAR', '');
  return lines.join('\r\n');
}

export function icsDataUrl(title: string, value: string, now: Date = new Date()): string | null {
  const ics = buildIcs(title, value, now);
  return ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : null;
}

/** 설정의 기본 내비게이션 앱을 맨 앞에 두고, 나머지는 T map · 네이버 · Google · 카카오 순서를 지킵니다. */
export function mapAppLinks(placeName: string, address: string, preferred?: MapProvider): MapLink[] {
  const links = getMapLinks(placeName, address);
  if (!preferred) return links;
  return [...links.filter(link => link.provider === preferred), ...links.filter(link => link.provider !== preferred)];
}

export function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
}

/** 클립보드 쓰기를 실제로 시도하고, 성공했을 때만 true를 돌려줍니다. */
export async function writeClipboard(
  text: string,
  clipboard: Pick<Clipboard, 'writeText'> | undefined = typeof navigator === 'undefined' ? undefined : navigator.clipboard,
): Promise<boolean> {
  if (!clipboard?.writeText) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch { return false; }
}

export function toDetailRows(actions: readonly CaptureActionItem[], title: string, now: Date = new Date()): DetailRow[] {
  return actions.map(action => {
    const base = { id: action.id, value: action.value };
    switch (action.kind) {
      case 'phone':
        return { ...base, key: '전화번호', action: 'phone', href: `tel:${action.value.replace(/[^+\d]/g, '')}`, actionLabel: '전화' };
      case 'reservation_code':
        return { ...base, key: action.label.startsWith('항공편') ? '항공편' : '예약번호', action: 'none' };
      case 'date': {
        const href = icsDataUrl(title, action.value, now);
        return href
          ? { ...base, key: '일정', action: 'calendar', href, actionLabel: '일정 추가' }
          : { ...base, key: '일정', action: 'none' };
      }
      case 'address':
        return { ...base, key: action.label, action: 'map', actionLabel: '지도 앱 고르기' };
      default: {
        const href = action.href ? safeHttpUrl(action.href) : null;
        return href
          ? { ...base, key: action.label, action: 'link', href, actionLabel: '새 창으로 열기' }
          : { ...base, key: action.label, action: 'none' };
      }
    }
  });
}
