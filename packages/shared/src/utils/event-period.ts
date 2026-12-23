import type { PlaceInfo } from '../types/capture';

/** 팝업·전시처럼 기간이 정해진 행사 캡처만 끝난 날짜를 봅니다. */
const EVENT = /팝업|전시|사진전|기획전|展|페어|플리\s*마켓|마켓|행사|축제|페스티벌|popup|pop-up|exhibition/i;
const DATE = String.raw`(?:(20\d{2})\s*[.\-/년]\s*)?(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?`;
const WEEKDAY = String.raw`(?:\s*\([^)]{1,4}\))?`;
const RANGE = new RegExp(DATE + WEEKDAY + String.raw`\s*[~\-–]\s*` + DATE, 'g');
const UNTIL = new RegExp(String.raw`(?:[~\-–]\s*` + DATE + '|' + DATE + WEEKDAY + String.raw`\s*까지)`, 'g');
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export interface EventPeriodCapture {
  title: string;
  summary: string;
  extractedText: string;
  tags?: string[];
  places: Pick<PlaceInfo, 'date'>[];
  createdAt?: string;
}

function kstDate(date: Date): { year: number; key: string } {
  const shifted = new Date(date.getTime() + KST_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), key: shifted.toISOString().slice(0, 10) };
}

function toKey(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * 캡처에 적힌 행사 기간의 마지막 날을 YYYY-MM-DD(한국 날짜)로 돌려줍니다.
 * 행사가 아니거나 끝 날짜를 읽지 못하면 null입니다. 연도가 없으면 저장한 해로 읽습니다.
 */
export function getEventEndDate(capture: EventPeriodCapture, now: Date): string | null {
  const text = [capture.title, capture.summary, capture.extractedText, ...(capture.tags ?? []), ...capture.places.map((p) => p.date ?? '')].join('\n');
  if (!EVENT.test(text)) return null;
  const savedYear = kstDate(capture.createdAt ? new Date(capture.createdAt) : now).year;
  const ends: string[] = [];

  for (const m of text.matchAll(RANGE)) {
    const startYear = m[1] ? Number(m[1]) : savedYear;
    let endYear = m[4] ? Number(m[4]) : startYear;
    const startKey = toKey(startYear, Number(m[2]), Number(m[3]));
    let endKey = toKey(endYear, Number(m[5]), Number(m[6]));
    if (!m[4] && startKey && endKey && endKey < startKey) {
      endYear += 1;
      endKey = toKey(endYear, Number(m[5]), Number(m[6]));
    }
    if (endKey) ends.push(endKey);
  }
  for (const m of text.matchAll(UNTIL)) {
    const [year, month, day] = m[2] ? [m[1], m[2], m[3]] : [m[4], m[5], m[6]];
    const key = toKey(year ? Number(year) : savedYear, Number(month), Number(day));
    if (key) ends.push(key);
  }
  return ends.length ? ends.sort().at(-1)! : null;
}

/** 끝나는 날이 한국 날짜로 오늘보다 앞이면 끝난 행사입니다. 끝나는 날 당일은 아직 진행 중으로 봅니다. */
export function isEventEnded(capture: EventPeriodCapture, now: Date): boolean {
  const end = getEventEndDate(capture, now);
  return !!end && end < kstDate(now).key;
}
