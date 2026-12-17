'use client';

import { useCallback, useEffect, useState } from 'react';
import { useCaptures } from '@/contexts/CapturesContext';
import { useGuestCaptures } from '@/contexts/GuestCapturesContext';
import { CaptureList } from '@/components/captures/CaptureList';
import { CaptureItem } from '@scrave/shared';
import { MapPin, Sparkles } from 'lucide-react';
import { GuideCapturePicker } from '@/components/guides/GuideCapturePicker';
import { PlaceListTools } from '@/components/captures/PlaceListTools';
import { isPickableCapture } from '@/lib/guide-draft-edit';
import {
  getProtectedCategoryPageModel,
  removeCaptureFromCategoryPage,
} from '@/lib/protected-category-page';
import { SAMPLE_CAPTURES } from '@/lib/sample-captures';

export default function PlacesPage() {
  const { getCapturesByCategory, isLoading, deleteCapture, isAuthReady } = useCaptures();
  const { guestCaptures, deleteCapture: deleteGuestCapture } = useGuestCaptures();
  const [dbCaptures, setDbCaptures] = useState<CaptureItem[]>([]);
  const [picking, setPicking] = useState(false);
  const hasSavedCaptures = dbCaptures.length + guestCaptures.length > 0;
  const guestPlaceCaptures = guestCaptures.filter((capture) => capture.category === 'place');
  const samplePlaceCaptures: CaptureItem[] = [];

  useEffect(() => {
    if (!isAuthReady) return;
    getCapturesByCategory('place').then(setDbCaptures);
  }, [getCapturesByCategory, isAuthReady]);

  const pageModel = getProtectedCategoryPageModel({
    dbCaptures,
    guestCaptures: [...guestPlaceCaptures, ...samplePlaceCaptures],
    isAuthReady,
    isLoading,
  });

  const handleDelete = useCallback(async (id: number) => {
    if (id < 0) {
      deleteGuestCapture(id);
      return;
    }
    const deleted = await deleteCapture(id);
    if (!deleted) return;
    setDbCaptures((prev) => removeCaptureFromCategoryPage(prev, id));
  }, [deleteCapture, deleteGuestCapture]);

  return (
    <div className="pb-20 lg:pb-8">
      <div className="px-5 pt-8 pb-3 lg:pt-10 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">
            <MapPin size={22} className="inline text-place-accent mb-0.5" /> 장소
          </h1>
          <p className="text-text-secondary text-sm mt-1">맛집, 카페, 여행지</p>
        </div>
        {!picking && pageModel.captures.filter(isPickableCapture).length >= 2 && (
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-background hover:bg-primary-light transition-colors"
          >
            <Sparkles size={15} aria-hidden="true" />
            가이드 만들기
          </button>
        )}
      </div>
      {!picking && dbCaptures.length > 0 && <PlaceListTools captures={dbCaptures} />}
      {picking ? (
        <GuideCapturePicker captures={pageModel.captures} onCancel={() => setPicking(false)} />
      ) : (
        <CaptureList
          captures={pageModel.captures}
          isLoading={pageModel.isLoading}
          onDelete={handleDelete}
          emptyIcon={<MapPin size={40} className="text-place-accent" />}
          emptyTitle="저장된 장소가 없습니다"
          emptySubtitle={'맛집, 카페, 여행지 스크린샷을 캡처하면\n자동으로 여기에 정리됩니다'}
        />
      )}
    </div>
  );
}
