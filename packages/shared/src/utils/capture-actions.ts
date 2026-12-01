import type { PlaceInfo } from '../types/capture';

export type CaptureActionKind =
  | 'phone'
  | 'reservation_code'
  | 'date'
  | 'address'
  | 'link'
  | 'search_naver'
  | 'search_google';

const SEARCH_LINK_HOSTS = ['search.naver.com', 'www.google.com/search'];

export const SEARCH_ACTION_KINDS: ReadonlySet<CaptureActionKind> = new Set(['search_naver', 'search_google']);

export interface CaptureActionItem {
  id: string;
  kind: CaptureActionKind;
  label: string;
  value: string;
  href?: string;
}

const PRIMARY_ACTION_PRIORITY: readonly CaptureActionKind[] = ['link', 'phone', 'date', 'address', 'search_naver'];
const HANGUL = /[\uAC00-\uD7A3]/;

export function pickPrimaryAction(actions: CaptureActionItem[]): CaptureActionItem | null {
  for (const kind of PRIMARY_ACTION_PRIORITY) {
    const action = actions.find(item => item.kind === kind && item.href?.trim());
    if (action) return action;
  }
  return null;
}

export interface ActionableCaptureInput {
  title: string;
  summary: string;
  extractedText: string;
  places: PlaceInfo[];
  links: string[];
  tags: string[];
  /** 저장한 시각. 이보다 앞선 날짜는 원글 작성일처럼 이미 지난 날짜라서 일정 행동으로 만들지 않습니다. */
  createdAt?: string;
}

const PHONE_REGEX =
  /\b(?:01[016789]|02|0[3-6][1-5]|050\d|070|15\d{2}|16\d{2}|18\d{2})-\d{3,4}-\d{4}\b|\b(?:15\d{2}|16\d{2}|18\d{2})-\d{4}\b/g;

const RESERVATION_LABEL_REGEX =
  /(?:예약\s*번호|예약\s*코드|확인\s*번호|승인\s*번호|티켓\s*번호|바우처\s*번호|Confirmation(?:\s*(?:No|Number|#))?|Booking(?:\s*(?:Ref|ID|#))?|PNR)\s*[:#-]?\s*([A-Z0-9]{5,14})/gi;

const FLIGHT_CODE_REGEX =
  /(?:편명|항공편|Flight)\s*[:#-]?\s*([A-Z]{2}\d{2,4})\b/gi;

const ISO_DATE_REGEX = /\b(20\d{2})[-.](0[1-9]|1[0-2])[-.](0[1-9]|[12]\d|3[01])\b/g;

const TRAVEL_KEYWORDS = [
  '항공',
  '탑승권',
  '비행기',
  '체크인',
  '숙소',
  '호텔',
  '리조트',
  '비자',
  '여권',
  '바우처',
  '예약',
  '렌터카',
  '우도',
  '제주',
  '여행',
  '일정',
  '공항',
  '게이트',
  '터미널',
];

function addNextDay(isoDate: string): string {
  const parts = isoDate.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10).replace(/-/g, '');
}

export function buildGoogleCalendarUrl(
  title: string,
  isoDate: string,
  details?: string,
): string {
  const start = isoDate.replace(/-/g, '');
  const end = addNextDay(isoDate);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title.trim() || 'Scrave 일정',
    dates: `${start}/${end}`,
  });
  if (details && details.trim()) {
    params.set('details', details.trim());
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function localDay(value: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

// 모바일 DB는 「2026-12-01 10:00:00」 같은 현지 시각을 그대로 쓰므로 앞 10자를 날짜로 씁니다.
function savedDay(createdAt: string | undefined): string {
  const value = createdAt?.trim();
  if (value && /^\d{4}-\d{2}-\d{2}(?: |$)/.test(value)) return value.slice(0, 10);
  const parsed = value ? new Date(value) : new Date();
  return localDay(Number.isNaN(parsed.getTime()) ? new Date() : parsed);
}

// 한글 주소는 네이버 지도, 그 밖의 주소는 해외 장소로 보고 구글 지도로 엽니다.
export function buildPlaceMapUrl(name: string, address: string): string {
  const query = encodeURIComponent(`${name} ${address}`.trim());
  return HANGUL.test(address)
    ? `https://map.naver.com/v5/search/${query}`
    : `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function extractCaptureActions(item: ActionableCaptureInput): CaptureActionItem[] {
  const actions: CaptureActionItem[] = [];
  const earliestDay = savedDay(item.createdAt);
  const seen = new Set<string>();
  const textPool = [item.extractedText, item.summary, item.title]
    .filter(Boolean)
    .join('\n');

  const pushUnique = (action: CaptureActionItem) => {
    if (seen.has(action.id)) return;
    seen.add(action.id);
    actions.push(action);
  };

  for (const match of textPool.matchAll(PHONE_REGEX)) {
    const raw = match[0];
    const digits = raw.replace(/[^0-9+]/g, '');
    pushUnique({
      id: `phone:${raw}`,
      kind: 'phone',
      label: `전화 · ${raw}`,
      value: raw,
      href: `tel:${digits}`,
    });
  }

  for (const match of textPool.matchAll(RESERVATION_LABEL_REGEX)) {
    const code = match[1]?.toUpperCase();
    if (code && !/^\d{4}$/.test(code)) {
      pushUnique({
        id: `reservation_code:${code}`,
        kind: 'reservation_code',
        label: `예약·확인번호 · ${code}`,
        value: code,
      });
    }
  }

  for (const match of textPool.matchAll(FLIGHT_CODE_REGEX)) {
    const code = match[1]?.toUpperCase();
    if (code) {
      pushUnique({
        id: `reservation_code:${code}`,
        kind: 'reservation_code',
        label: `항공편 · ${code}`,
        value: code,
      });
    }
  }

  for (const place of item.places) {
    if (place.date && /^\d{4}-\d{2}-\d{2}$/.test(place.date) && place.date >= earliestDay) {
      pushUnique({
        id: `date:${place.date}`,
        kind: 'date',
        label: `일정 · ${place.date}`,
        value: place.date,
        href: buildGoogleCalendarUrl(
          `${item.title} (${place.name})`,
          place.date,
          place.address || item.summary,
        ),
      });
    }
  }

  for (const match of textPool.matchAll(ISO_DATE_REGEX)) {
    const iso = `${match[1]}-${match[2]}-${match[3]}`;
    if (iso < earliestDay) continue;
    pushUnique({
      id: `date:${iso}`,
      kind: 'date',
      label: `일정 · ${iso}`,
      value: iso,
      href: buildGoogleCalendarUrl(item.title, iso, item.summary || item.extractedText.slice(0, 160)),
    });
  }

  for (const place of item.places) {
    if (place.address && place.address.trim()) {
      const addr = place.address.trim();
      pushUnique({
        id: `address:${addr}`,
        kind: 'address',
        label: `주소 · ${place.name}`,
        value: addr,
        href: buildPlaceMapUrl(place.name, addr),
      });
    }
  }

  for (const link of item.links) {
    if (link && link.trim()) {
      const clean = link.trim();
      pushUnique({
        id: `link:${clean}`,
        kind: 'link',
        label: '원문 링크 열기',
        value: clean,
        href: clean,
      });
    }
  }

  // 예약·매장 페이지처럼 장소 안에만 들어온 링크도 바로 열 수 있게 꺼냅니다. 서버가 만든 검색 링크는 아래 검색 행동과 겹쳐서 뺍니다.
  for (const place of item.places) {
    for (const link of place.links ?? []) {
      const clean = link?.trim();
      if (!clean || !/^https?:\/\//i.test(clean) || SEARCH_LINK_HOSTS.some((host) => clean.includes(host))) continue;
      pushUnique({
        id: `link:${clean}`,
        kind: 'link',
        label: `${place.name} 링크 열기`,
        value: clean,
        href: clean,
      });
    }
  }

  const query = item.places[0]?.name?.trim() || item.title?.trim();
  if (query) {
    const encoded = encodeURIComponent(query);
    pushUnique({
      id: `search_naver:${query}`, kind: 'search_naver', label: '네이버에서 검색',
      value: query, href: `https://search.naver.com/search.naver?query=${encoded}`,
    });
    pushUnique({
      id: `search_google:${query}`, kind: 'search_google', label: '구글에서 검색',
      value: query, href: `https://www.google.com/search?q=${encoded}`,
    });
  }

  return actions;
}

export function isTravelPackCandidate(item: ActionableCaptureInput): boolean {
  const actions = extractCaptureActions(item);
  if (actions.some((a) => a.kind === 'reservation_code')) {
    return true;
  }
  if (item.places.some((p) => Boolean(p.date))) {
    return true;
  }
  const haystack = [
    item.title,
    item.summary,
    item.extractedText,
    ...item.tags,
    ...item.places.map((p) => `${p.name} ${p.address ?? ''}`),
  ]
    .join(' ')
    .toLocaleLowerCase();

  return TRAVEL_KEYWORDS.some((kw) => haystack.includes(kw));
}
