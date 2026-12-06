import { classifyArchiveCapture, type CaptureItem } from '@scrave/shared';

const WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;
type StoredAnalysis = Pick<CaptureItem, 'category' | 'title' | 'summary' | 'extractedText' | 'places' | 'tags' | 'links'>;

// Match the entire year (including a short, invalid one) so its month/day
// cannot be reinterpreted as a date in the current year.
const DATE = /(?<![\d./-])(?:(\d{4})([-.])(\d{1,2})\2(\d{1,2})|(?:(\d+)\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일)(?!\d|[./]\d)/g;
const AMBIGUOUS_END = /^\s*(?:[~〜～–—]|(?:-|부터|또는|혹은)\s*\d)/;

function readDay(text: string, today: Date, start: number): number | undefined {
  let day: number | undefined;
  for (const match of text.matchAll(DATE)) {
    const [, numericYear, , numericMonth, numericDay, koreanYear, koreanMonth, koreanDay] = match;
    const yearText = numericYear ?? koreanYear;
    if ((yearText && yearText.length !== 4) || AMBIGUOUS_END.test(text.slice(match.index + match[0].length))) return;
    const month = Number(numericMonth ?? koreanMonth);
    const date = Number(numericDay ?? koreanDay);
    let year = yearText ? Number(yearText) : today.getFullYear();
    if (!yearText && month < today.getMonth() + 1) year++;
    const stamp = Date.UTC(year, month - 1, date);
    const parsed = new Date(stamp);
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== date) return;
    const distance = (stamp - start) / DAY_MS;
    if (day !== undefined && distance !== day) return;
    day = distance;
  }
  return day;
}

export function nextUpcomingCapture<T extends StoredAnalysis>(captures: readonly T[], today: Date) {
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  let nearest: { capture: T; daysAway: number } | null = null;
  for (const capture of captures) {
    const section = classifyArchiveCapture(capture);
    if (capture.category !== 'place' && !capture.places.length && section !== 'travel') continue;
    const placeDates = capture.places.flatMap(place => place.date?.trim() ? [place.date] : []);
    // Place dates are independent schedules. Without them, require the other
    // fields to agree and keep field boundaries intact.
    const sources = placeDates.length ? placeDates : [
      [capture.title, capture.summary, capture.extractedText,
        ...capture.places.flatMap(place => [place.name, place.address])].join(' | '),
    ];
    for (const source of sources) {
      const daysAway = readDay(source, today, start);
      if (daysAway !== undefined && daysAway >= 0 && daysAway <= WINDOW_DAYS && (!nearest || daysAway < nearest.daysAway)) {
        nearest = { capture, daysAway };
      }
    }
  }
  return nearest;
}
