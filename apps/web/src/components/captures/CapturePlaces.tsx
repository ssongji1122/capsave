'use client';

import type { CaptureItem } from '@scrave/shared';
import { useOptionalCaptures } from '@/contexts/CapturesContext';
import { PlaceStatusList } from './PlaceStatusList';

/** 저장한 캡처의 장소 확인 상태를 보여 주고, 로그인한 보관함에서는 바로 고칠 수 있게 합니다. */
export function CapturePlaces({ item }: { item: CaptureItem }) {
  const account = useOptionalCaptures();
  const live = account?.captures.find((c) => c.id === item.id) ?? item;
  const fix = account?.fixCapturePlace;
  return (
    <PlaceStatusList
      places={live.places}
      onFix={fix && item.id > 0 ? (index, input) => fix(item.id, index, input) : undefined}
    />
  );
}
