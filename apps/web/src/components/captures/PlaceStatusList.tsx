'use client';

import { useState, type FormEvent } from 'react';
import {
  getPlaceStatus,
  PLACE_STATUS_HINTS,
  PLACE_STATUS_LABELS,
  summarizePlaceStatuses,
  type PlaceCorrection,
  type PlaceInfo,
  type PlaceStatus,
} from '@scrave/shared';

const STATUS_TONE: Record<PlaceStatus, string> = {
  confirmed: 'border-place-border bg-place-surface text-place-accent',
  candidate: 'border-border bg-surface-elevated text-text-secondary',
  not_found: 'border-accent-border bg-accent-surface text-accent-ink',
};

interface Props {
  places: PlaceInfo[];
  now?: Date;
  /** 고친 장소를 저장하고 다시 찾습니다. 새 장소 목록을 돌려주고, 실패하면 null입니다. */
  onFix?: (index: number, input: PlaceCorrection) => Promise<PlaceInfo[] | null>;
}

export function PlaceStatusList({ places, now = new Date(), onFix }: Props) {
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  if (!places.length) return null;
  const counts = summarizePlaceStatuses(places, now);

  function open(index: number) {
    setEditing(index);
    setName(places[index].name);
    setAddress(places[index].address ?? '');
    setError('');
    setNotice('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (editing === null || !onFix || !name.trim()) return;
    setBusy(true);
    setError('');
    const next = await onFix(editing, { name: name.trim(), address: address.trim() });
    setBusy(false);
    if (!next) {
      setError('저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      return;
    }
    const fixed = next[editing];
    setNotice(fixed ? `${fixed.name}: ${PLACE_STATUS_HINTS[getPlaceStatus(fixed, new Date())]}` : '고친 내용을 저장했어요.');
    setEditing(null);
  }

  return (
    <section aria-label="장소 확인 상태" className="mt-3 space-y-2">
      <p className="text-xs text-text-tertiary">
        {`${PLACE_STATUS_LABELS.confirmed} ${counts.confirmed} · ${PLACE_STATUS_LABELS.candidate} ${counts.candidate} · ${PLACE_STATUS_LABELS.not_found} ${counts.not_found}`}
      </p>
      <ul className="space-y-2">
        {places.map((place, index) => {
          const status = getPlaceStatus(place, now);
          return (
            <li key={`${place.name}-${index}`} className="rounded-2xl border border-border bg-surface p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-text-primary">{place.name}</p>
                  {place.address && <p className="truncate text-xs text-text-tertiary">{place.address}</p>}
                  <p className="mt-1 text-xs text-text-secondary">{PLACE_STATUS_HINTS[status]}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[status]}`}>
                    {PLACE_STATUS_LABELS[status]}
                  </span>
                  {onFix && editing !== index && (
                    <button
                      type="button"
                      aria-label={`${place.name} 고치기`}
                      onClick={() => open(index)}
                      className="min-h-11 rounded-xl px-3 text-xs font-semibold text-primary"
                    >
                      고치기
                    </button>
                  )}
                </div>
              </div>
              {onFix && editing === index && (
                <form onSubmit={submit} className="mt-3 space-y-2">
                  <label className="block text-xs text-text-secondary">
                    장소 이름
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="mt-1 block min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-text-primary"
                    />
                  </label>
                  <label className="block text-xs text-text-secondary">
                    주소 (선택)
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="시·군·구나 나라·도시를 적으면 더 잘 찾아요"
                      className="mt-1 block min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-text-primary"
                    />
                  </label>
                  {error && <p role="alert" className="text-xs text-accent-ink">{error}</p>}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-11 flex-1 rounded-xl bg-primary px-3 text-sm font-semibold text-black disabled:opacity-60"
                    >
                      {busy ? '찾는 중' : '저장하고 다시 찾기'}
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="min-h-11 rounded-xl px-3 text-sm text-text-secondary">
                      취소
                    </button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {notice && <p role="status" className="text-xs text-text-secondary">{notice}</p>}
    </section>
  );
}
