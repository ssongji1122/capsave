'use client';

import { useEffect, useState } from 'react';
import { getAllCaptures, MAX_FREE_CAPTURES, type CaptureItem } from '@scrave/shared';
import { createClient } from '@/lib/supabase/browser';
import { nextUpcomingCapture } from '@/lib/upcoming-capture';

interface Props {
  today?: Date;
  account: CaptureItem[];
  guest: CaptureItem[];
  hasMore: boolean;
  onView: (capture: CaptureItem) => void;
}

export function UpcomingCaptureBanner({ today, account, guest, hasMore, onView }: Props) {
  const [fullPage, setFullPage] = useState<{ account: CaptureItem[]; items: CaptureItem[] }>();
  useEffect(() => {
    if (!hasMore || !account.length) return;
    let active = true;
    // Date evidence can be in an older save beyond the visible archive page.
    void getAllCaptures(createClient(), { limit: MAX_FREE_CAPTURES })
      .then(page => {
        if (active && !page.hasMore) setFullPage({ account, items: page.items });
      }).catch(() => { /* No reminder until the closest date is known. */ });
    return () => { active = false; };
  }, [account, hasMore]);

  if (!today || (hasMore && fullPage?.account !== account)) return null;
  const allAccountItems = hasMore && fullPage ? fullPage.items : account;
  const upcoming = nextUpcomingCapture([...guest, ...allAccountItems], today);
  if (!upcoming) return null;
  return (
    <aside aria-label="곧 필요한 캡처" className="mx-4 mb-3 flex flex-wrap items-center gap-x-3 rounded-xl border border-accent-border bg-accent-surface px-3 py-1 text-sm">
      <span className="font-semibold text-accent-ink">{upcoming.daysAway === 0 ? '오늘 출발' : `${upcoming.daysAway}일 뒤`}</span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{upcoming.capture.title}</span>
      <button type="button" className="min-h-11 min-w-11 font-semibold text-accent-ink underline" onClick={() => onView(upcoming.capture)}>보기</button>
    </aside>
  );
}
