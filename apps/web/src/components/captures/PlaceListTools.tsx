'use client';

import { useState } from 'react';
import { ArrowUpRight, LocateFixed, Share2 } from 'lucide-react';
import {
  buildPlaceListGuide,
  buildPlaceListSlug,
  collectConfirmedPlaces,
  formatDistance,
  getMapLinks,
  nearbySavedPlaces,
  NEARBY_DEFAULT_RADIUS_KM,
  PLACE_LIST_MAX,
  PLACE_LIST_MIN,
  summarizePlaceStatuses,
  type CaptureItem,
} from '@scrave/shared';

const RADIUS_OPTIONS_KM = [1, NEARBY_DEFAULT_RADIUS_KM, 10] as const;
const LOCATION_TIMEOUT_MS = 10_000;

/** 저장한 장소를 같은 목록으로 공유하고, 지금 위치에서 가까운 저장 장소를 찾습니다. */
export function PlaceListTools({ captures }: { captures: CaptureItem[] }) {
  const now = new Date();
  const saved = captures.filter((c) => c.id > 0);
  const confirmed = collectConfirmedPlaces(saved, now);
  const counts = summarizePlaceStatuses(saved.flatMap((c) => c.places), now);
  const unconfirmed = counts.candidate + counts.not_found;
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [shareError, setShareError] = useState('');
  const [sharing, setSharing] = useState(false);
  const [radiusKm, setRadiusKm] = useState<number>(NEARBY_DEFAULT_RADIUS_KM);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const near = origin ? nearbySavedPlaces(saved, origin, now, { radiusKm }) : null;
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  async function share() {
    setSharing(true);
    setShareUrl('');
    setCopied(false);
    setShareError('');
    try {
      const title = `내 저장 장소 ${Math.min(confirmed.length, PLACE_LIST_MAX)}곳`;
      const guide = buildPlaceListGuide(saved, {
        slug: buildPlaceListSlug((n) => crypto.getRandomValues(new Uint8Array(n))),
        title,
        now,
      });
      const res = await fetch('/api/guides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guide, status: 'ready', visibility: 'unlisted' }),
      });
      if (res.status === 422) throw new Error('공유 목록은 가이드와 합쳐 20개까지 만들 수 있어요. 내 가이드에서 정리해 주세요.');
      if (!res.ok) throw new Error('목록을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      const data = await res.json();
      const url = `${window.location.origin}/g/${data.guide.slug}`;
      setShareUrl(url);
      if (navigator.share) await navigator.share({ title, url }).catch(() => undefined);
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false));
      }
    } catch (error) {
      setShareError(error instanceof Error ? error.message : '목록을 만들지 못했어요.');
    } finally {
      setSharing(false);
    }
  }

  function locate() {
    setOrigin(null);
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('이 브라우저에서는 위치를 확인할 수 없어요.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lat: coords.latitude, lng: coords.longitude };
        setOrigin(here);
        setLocating(false);
      },
      () => {
        setLocationError('위치를 확인하지 못했어요. 브라우저에서 위치 접근을 허용했는지 확인해 주세요.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS, maximumAge: 60_000 },
    );
  }

  return (
    <section aria-label="장소 목록 도구" className="mx-5 mb-4 space-y-3 rounded-3xl border border-border bg-surface p-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={sharing || confirmed.length < PLACE_LIST_MIN}
          onClick={share}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3.5 text-sm font-semibold text-text-primary disabled:opacity-50"
        >
          <Share2 size={15} aria-hidden="true" />
          {`확인된 장소 ${Math.min(confirmed.length, PLACE_LIST_MAX)}곳 공유`}
        </button>
        <button
          type="button"
          disabled={locating}
          onClick={() => locate()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3.5 text-sm font-semibold text-text-primary disabled:opacity-50"
        >
          <LocateFixed size={15} aria-hidden="true" />
          근처 저장 장소 보기
        </button>
      </div>
      <p className="text-xs leading-5 text-text-tertiary">
        공유 목록은 링크를 받은 사람만 볼 수 있어요. 확인된 장소의 이름, 주소, 위치와 요약을 담고 사진은 제외해요.
        {confirmed.length < PLACE_LIST_MIN && ` 확인된 장소가 ${PLACE_LIST_MIN}곳 이상이어야 공유할 수 있어요.`}
      </p>
      {confirmed.length >= PLACE_LIST_MIN && (
        <details>
          <summary className="cursor-pointer text-xs">공유할 내용 보기</summary>
          <ol>
            {confirmed.slice(0, PLACE_LIST_MAX).map(({place, summary}, index) => (
              <li key={index} className="py-2 text-sm">
                {place.name} · {place.address}
                <p className="text-xs">{summary}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
      {shareError && <p role="alert" className="text-sm text-accent-ink">{shareError}</p>}
      {shareUrl && (
        <p role="status" className="break-all text-sm text-text-secondary">
          {copied ? '링크를 복사했어요.' : '공유 링크를 만들었어요.'} <a href={shareUrl} target="_blank" rel="noopener noreferrer" className="text-primary">{shareUrl}</a>
        </p>
      )}
      {locationError && <p role="alert" className="text-sm text-accent-ink">{locationError}</p>}
      {near && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-text-secondary">
            반경
            {RADIUS_OPTIONS_KM.map((km) => (
              <button
                key={km}
                type="button"
                aria-pressed={radiusKm === km}
                onClick={() => setRadiusKm(km)}
                className="min-h-11 rounded-full border border-border px-3 aria-pressed:border-text-primary aria-pressed:font-semibold"
              >
                {km}km
              </button>
            ))}
          </div>
          {near.length === 0 ? (
            <p className="text-sm text-text-secondary">{`${radiusKm}km 안에 확인된 저장 장소가 없어요.`}</p>
          ) : (
            <ul aria-label="근처 저장 장소" className="divide-y divide-border">
              {near.map(({ place, distanceM }) => {
                const map = getMapLinks(place.name, place.address)[0];
                return (
                  <li key={`${place.name}-${place.address ?? ''}`} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-text-primary">{place.name}</span>
                      {place.address && <span className="block truncate text-xs text-text-tertiary">{place.address}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-sm text-text-secondary">
                      {formatDistance(distanceM)}
                      {map && (
                        <a href={map.webUrl} target="_blank" rel="noopener noreferrer" aria-label={`${place.name} 지도 열기`} className="grid size-11 place-items-center text-primary">
                          <ArrowUpRight size={16} aria-hidden="true" />
                        </a>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {unconfirmed > 0 && (
            <p className="text-xs text-text-tertiary">{`위치를 확인하지 못한 장소 ${unconfirmed}곳은 빠졌어요. 장소 카드에서 고치면 포함돼요.`}</p>
          )}
        </div>
      )}
    </section>
  );
}
