'use client';

import { useEffect, useState } from 'react';
import { countUserCaptures, MAX_FREE_CAPTURES, type CaptureItem } from '@scrave/shared';
import { useCaptures } from '@/contexts/CapturesContext';
import { useGuestCaptures } from '@/contexts/GuestCapturesContext';
import { createClient } from '@/lib/supabase/browser';

export const ARCHIVE_ADD_FORM = 'add-capture';

export function useArchiveCapacity() {
  const { captures, hasMore, isLoading, isAuthenticated, isAuthReady, isFreeLimitReached, freeRemaining } = useCaptures();
  const { remainingSlots, isGuestFull } = useGuestCaptures();
  const userId = isAuthenticated && hasMore ? captures[0]?.userId : null;
  const [result, setResult] = useState<{ rows: CaptureItem[]; count: number | null }>();
  useEffect(() => {
    if (!userId) return;
    let current = true;
    countUserCaptures(createClient(), userId).then(
      count => { if (current) setResult({ rows: captures, count }); },
      () => { if (current) setResult({ rows: captures, count: null }); },
    );
    return () => { current = false; };
  }, [captures, userId]);

  let blockedReason = '';
  const count = result?.rows === captures ? result.count : undefined;
  const remaining = isAuthenticated
    ? (userId && count != null ? Math.max(0, MAX_FREE_CAPTURES - count) : freeRemaining)
    : remainingSlots;
  const checking = !isAuthReady || (isAuthenticated && isLoading) || (!!userId && count === undefined);
  if (checking) {
    blockedReason = '보관함을 불러오고 있어요. 잠시 후 다시 눌러 주세요.';
  } else if (userId && count === null) {
    blockedReason = '저장 한도를 확인하지 못했어요. 보관함을 새로고침해 주세요.';
  } else if (isAuthenticated ? isFreeLimitReached || remaining === 0 : isGuestFull) {
    blockedReason = isAuthenticated ? '저장 한도에 도달했어요. 캡처를 정리한 뒤 다시 추가해 주세요.' : '이 기기의 저장 한도에 도달했어요. 로그인하거나 캡처를 정리해 주세요.';
  }
  return { blockedReason, remaining, checking };
}
