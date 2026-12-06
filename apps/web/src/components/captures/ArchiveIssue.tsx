'use client';

import { useEffect, useState } from 'react';
import { useCaptures } from '@/contexts/CapturesContext';
import { useGuestCaptures } from '@/contexts/GuestCapturesContext';
import { createClient } from '@/lib/supabase/browser';
import { countInIssue, issueRange } from '@/lib/archive-issue';
import styles from './EditorialArchive.module.css';

export function useArchiveToday() {
  const [today, setToday] = useState<Date>();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(now);
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(sync, tomorrow.getTime() - now.getTime());
    };
    sync();
    window.addEventListener('focus', sync);
    return () => { clearTimeout(timer); window.removeEventListener('focus', sync); };
  }, []);

  return today;
}

export function ArchiveIssue({ today }: { today?: Date }) {
  const { captures, hasMore, isAuthReady, isLoading, loadError } = useCaptures();
  const { guestCaptures } = useGuestCaptures();
  const issue = today && issueRange(today);
  const userId = hasMore ? captures[0]?.userId : null;
  const [total, setTotal] = useState<{ rows: typeof captures; start: string; count: number | null }>();
  const start = issue?.start;
  const end = issue?.end;
  useEffect(() => {
    if (!userId || !start || !end) return;
    let current = true;
    const finish = (count: number | null) => {
      if (current) setTotal({ rows: captures, start, count });
    };
    void Promise.resolve(createClient().from('captures')
      .select('*', { count: 'exact', head: true }).eq('user_id', userId)
      .is('deleted_at', null).gte('created_at', start).lt('created_at', end))
      .then(({ count, error }) => finish(error ? null : count), () => finish(null));
    return () => { current = false; };
  }, [captures, userId, start, end]);

  const accountCount = userId
    ? (total?.rows === captures && total.start === start ? total.count : undefined)
    : issue && countInIssue(captures, issue);
  const count = issue && accountCount != null ? accountCount + countInIssue(guestCaptures, issue) : undefined;
  let caption = '보관함을 불러오고 있어요';
  if (loadError || accountCount === null) caption = '이번 달 기록을 불러오지 못했어요. 보관함을 새로고침해 주세요.';
  else if (isAuthReady && !isLoading && count !== undefined) {
    caption = count ? `이번 달에 ${count}장을 모았어요` : '이번 달 첫 캡처를 기다리고 있어요';
  }
  return <div className="min-w-0">
    <p className={styles.eyebrow}>{issue?.label}</p>
    <h1>my craves</h1>
    <p className="mt-1 text-sm text-text-secondary">{caption}</p>
  </div>;
}
