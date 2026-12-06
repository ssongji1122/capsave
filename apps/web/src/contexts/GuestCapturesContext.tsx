'use client';

import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react';
import {
  CaptureItem,
  AnalysisResult,
  GuestCapture,
  parseGuestCaptures,
  serializeGuestCaptures,
  addGuestCapture,
  getNextGuestId,
  guestCaptureToItem,
} from '@scrave/shared';
import { showErrorToast } from '@/lib/notifications';

const STORAGE_KEY = 'scrave_guest_captures';
const MAX_GUEST_CAPTURES = 3;

interface GuestCapturesContextValue {
  guestCaptures: CaptureItem[];
  remainingSlots: number;
  isGuestFull: boolean;
  addCapture: (result: AnalysisResult, imageBase64: string) => Promise<CaptureItem>;
  deleteCapture: (id: number) => void;
  reclassifyCapture: (id: number, category: CaptureItem['category'], places: CaptureItem['places']) => CaptureItem | null;
  clearCaptures: () => void;
  reloadCaptures: () => void;
}

const GuestCapturesContext = createContext<GuestCapturesContextValue | null>(null);

export function GuestCapturesProvider({ children }: { children: React.ReactNode }) {
  const [rawCaptures, setRawCaptures] = useState<GuestCapture[]>([]);

  // Multiple saves can finish before React renders the previous one.
  const current = useRef(rawCaptures);
  const replace = useCallback((captures: GuestCapture[]) => {
    current.current = captures;
    setRawCaptures(captures);
  }, []);

  const reloadCaptures = useCallback(() => {
    replace(parseGuestCaptures(sessionStorage.getItem(STORAGE_KEY)));
  }, [replace]);

  useEffect(reloadCaptures, [reloadCaptures]);

  const persist = useCallback((captures: GuestCapture[]) => {
    sessionStorage.setItem(STORAGE_KEY, serializeGuestCaptures(captures));
    replace(captures);
  }, [replace]);

  const addCapture = useCallback(async (result: AnalysisResult, imageBase64: string) => {
    // Compress image to thumbnail for sessionStorage (5MB limit)
    let thumbnail = imageBase64;
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject();
        img.src = imageBase64;
      });
      const scale = Math.min(1, 400 / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      thumbnail = canvas.toDataURL('image/jpeg', 0.5);
    } catch {
      // Fallback: use original if resize fails
    }

    const newCapture: GuestCapture = {
      id: getNextGuestId(current.current),
      imageBase64: thumbnail,
      title: result.title,
      summary: result.summary,
      category: result.category,
      confidence: result.confidence,
      tags: result.tags,
      links: result.links,
      source: result.source,
      sourceAccountId: result.sourceAccountId,
      places: result.places,
      createdAt: new Date().toISOString(),
      extractedText: result.extractedText || undefined,
      keyInsights: result.keyInsights,
      relatedSearchTerms: result.relatedSearchTerms,
    };
    const updated = addGuestCapture(current.current, newCapture, MAX_GUEST_CAPTURES);
    try {
      sessionStorage.setItem(STORAGE_KEY, serializeGuestCaptures(updated));
    } catch {
      // sessionStorage full — still keep in-memory state
      showErrorToast('저장 공간이 부족합니다. 일부 데이터가 저장되지 않을 수 있습니다.');
    }
    replace(updated);
    return guestCaptureToItem(newCapture);
  }, [replace]);

  const deleteCapture = useCallback((id: number) => {
    persist(current.current.filter(capture => capture.id !== id));
  }, [persist]);

  const reclassifyCapture = useCallback((
    id: number,
    category: CaptureItem['category'],
    places: CaptureItem['places'],
  ) => {
    const target = current.current.find((capture) => capture.id === id);
    if (!target) return null;

    const reclassified: GuestCapture = {
      ...target,
      category,
      places,
      confidence: 1,
    };
    const updated = current.current.map((capture) => (capture.id === id ? reclassified : capture));
    persist(updated);
    return guestCaptureToItem(reclassified);
  }, [persist]);

  const clearCaptures = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    replace([]);
  }, [replace]);

  const guestCaptures = rawCaptures.map(guestCaptureToItem);
  const remainingSlots = MAX_GUEST_CAPTURES - rawCaptures.length;
  const isGuestFull = remainingSlots <= 0;

  return (
    <GuestCapturesContext.Provider
      value={{ guestCaptures, remainingSlots, isGuestFull, addCapture, deleteCapture, reclassifyCapture, clearCaptures, reloadCaptures }}
    >
      {children}
    </GuestCapturesContext.Provider>
  );
}

export function useGuestCaptures() {
  const context = useContext(GuestCapturesContext);
  if (!context) {
    throw new Error('useGuestCaptures must be used within a GuestCapturesProvider');
  }
  return context;
}
