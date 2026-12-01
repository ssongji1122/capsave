import { getMapLinks } from './map-linker';

export const MAX_SHARED_PLACES = 10;
const SHARE_FOOTER = 'Scrave로 정리한 캡처입니다.';
const SHARE_MAP_PROVIDER = 'naver';
const WEB_LINK = /^https?:\/\//i;

export interface ShareablePlace {
  name: string;
  address?: string | null;
}

export interface ShareableCapture {
  title: string;
  summary: string;
  places: ShareablePlace[];
  links: string[];
}

function placeMapUrl(place: ShareablePlace): string | null {
  const links = getMapLinks(place.name, place.address ?? null);
  return (links.find((link) => link.provider === SHARE_MAP_PROVIDER) ?? links[0])?.webUrl ?? null;
}

// 이미지는 서버에 두지 않으므로, 공유는 분석한 내용과 바로 갈 수 있는 링크만 글로 보냅니다.
export function buildCaptureShareText(capture: ShareableCapture): string {
  const blocks: string[] = [capture.title.trim()];
  if (capture.summary.trim()) blocks.push(capture.summary.trim());

  const places = capture.places.filter((place) => place.name.trim());
  if (places.length) {
    const lines = places.slice(0, MAX_SHARED_PLACES).flatMap((place, index) => {
      const label = place.address ? `${place.name} (${place.address})` : place.name;
      const url = placeMapUrl(place);
      return url ? [`${index + 1}. ${label}`, `   ${url}`] : [`${index + 1}. ${label}`];
    });
    const rest = places.length - MAX_SHARED_PLACES;
    if (rest > 0) lines.push(`외 ${rest}곳`);
    blocks.push(['장소', ...lines].join('\n'));
  }

  const links = [...new Set(capture.links.map((link) => link.trim()))].filter((link) => WEB_LINK.test(link));
  if (links.length) blocks.push(['링크', ...links].join('\n'));

  blocks.push(SHARE_FOOTER);
  return blocks.join('\n\n');
}
