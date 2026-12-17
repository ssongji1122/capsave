'use client';

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import {
  CaptureItem,
  CaptureRow,
  CaptureCategory,
  PlaceInfo,
  AnalysisResult,
  getAllCaptures,
  getCapturesByCategory as getCapturesByCategoryQuery,
  searchCaptures as searchCapturesQuery,
  saveCapture as saveCaptureQuery,
  deleteCapture as deleteCaptureQuery,
  reclassifyCapture as reclassifyCaptureQuery,
  updateCapturePlaces as updateCapturePlacesQuery,
  mapRowToCapture,
  MAX_FREE_CAPTURES,
} from '@scrave/shared';
import { correctPlace, type PlaceCorrection } from '@scrave/shared';
import { createClient } from '@/lib/supabase/browser';
import { showErrorToast } from '@/lib/notifications';
import { requestCaptureCoordinates } from '@/lib/capture-coordinates';
import { updateJournalEntry, type JournalPatch } from '@/lib/journal-entry';
import { getRealUserId } from '@/lib/auth-user';
import {
  applyRealtimeCaptureDelete,
  applyRealtimeCaptureInsert,
  applyRealtimeCaptureUpdate,
} from '@/lib/realtime-captures';

export { MAX_FREE_CAPTURES };

interface CapturesContextValue {
  accountId: string | null;
  editCapture: (id: number, patch: JournalPatch) => Promise<CaptureItem>;
  captures: CaptureItem[];
  isLoading: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  isFreeLimitReached: boolean;
  freeRemaining: number;
  isAuthenticated: boolean;
  isAuthReady: boolean;
  loadError: string | null;
  loadMore: () => Promise<void>;
  refresh: () => Promise<void>;
  deleteCapture: (id: number) => Promise<boolean>;
  searchCaptures: (query: string) => Promise<CaptureItem[]>;
  getCapturesByCategory: (category: CaptureCategory) => Promise<CaptureItem[]>;
  reclassifyCapture: (
    id: number,
    category: CaptureCategory,
    places: PlaceInfo[] | null
  ) => Promise<CaptureItem | null>;
  updateCapturePlaces?: (id: number, places: PlaceInfo[]) => Promise<CaptureItem | null>;
  /** 장소 하나의 이름·주소를 고쳐 저장하고 지도에서 다시 찾습니다. 실패하면 null입니다. */
  fixCapturePlace?: (id: number, index: number, input: PlaceCorrection) => Promise<PlaceInfo[] | null>;
  saveCapture: (result: AnalysisResult, imageUrl: string, enrich?:boolean) => Promise<CaptureItem>;
}

interface RealtimeCapturePayload {
  new: unknown;
  old: unknown;
}

const CapturesContext = createContext<CapturesContextValue | null>(null);

export function CapturesProvider({ children }: { children: React.ReactNode }) {
  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [client] = useState(() => createClient());
  const [userId, setUserId] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const initAuth = async () => {
      const { data: { user } } = await client.auth.getUser();
      setUserId(getRealUserId(user));
      setIsAuthReady(true);
    };
    initAuth();
  }, [client]);

  const refresh = useCallback(async () => {
    if (!isAuthReady) return;
    if (!userId) {
      setCaptures([]);
      setHasMore(false);
      setNextCursor(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setLoadError(null);
      const result = await getAllCaptures(client, {limit:MAX_FREE_CAPTURES});
      setCaptures(result.items);
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch (error) {
      setLoadError('보관함을 불러오지 못했습니다. 다시 시도해 주세요.');
      console.error('Failed to load captures:', error);
      showErrorToast('캡처를 불러오지 못했습니다.');
    } finally {
      setIsLoading(false);
    }
  }, [client, isAuthReady, userId]);

  const loadMore = useCallback(async () => {
    if (!userId || !hasMore || isLoadingMore || !nextCursor) return;
    try {
      setIsLoadingMore(true);
      const result = await getAllCaptures(client, { cursor: nextCursor });
      setCaptures((prev) => [...prev, ...result.items]);
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch (error) {
      console.error('Failed to load more captures:', error);
      showErrorToast('더 불러오기에 실패했습니다.');
    } finally {
      setIsLoadingMore(false);
    }
  }, [client, userId, hasMore, isLoadingMore, nextCursor]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Realtime subscription — INSERT / UPDATE / DELETE
  useEffect(() => {
    if (!userId) return;

    const filter = `user_id=eq.${userId}`;
    const channel = client
      .channel('captures-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'captures', filter },
        (payload: RealtimeCapturePayload) => {
          const newItem = mapRowToCapture(payload.new as CaptureRow);
          setCaptures((prev) => applyRealtimeCaptureInsert(prev, newItem, userId));
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'captures', filter },
        (payload: RealtimeCapturePayload) => {
          const updated = mapRowToCapture(payload.new as CaptureRow);
          setCaptures((prev) => applyRealtimeCaptureUpdate(prev, updated, userId));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'captures', filter },
        (payload: RealtimeCapturePayload) => {
          const deletedId = (payload.old as { id: number }).id;
          setCaptures((prev) => applyRealtimeCaptureDelete(prev, deletedId));
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [client, userId]);

  const editCapture = useCallback(async (id:number,patch:JournalPatch)=>{
    if(!userId)throw Error('로그인이 필요합니다.');
    const changed=await updateJournalEntry(client,userId,id,patch);
    setCaptures(previous=>previous.map(item=>item.id===changed.id?changed:item));
    return changed;
  },[client,userId]);

  const handleDelete = useCallback(async (id: number) => {
    try {
      await deleteCaptureQuery(client, id);
      setCaptures((prev) => prev.filter((c) => c.id !== id));
      return true;
    } catch (error) {
      console.error('Failed to delete capture:', error);
      showErrorToast('삭제에 실패했습니다. 다시 시도해주세요.');
      return false;
    }
  }, [client]);

  const handleSearch = useCallback(async (query: string) => {
    if (!userId) return [];
    const { items } = await searchCapturesQuery(client, query);
    return items;
  }, [client, userId]);

  const handleGetByCategory = useCallback(async (category: CaptureCategory) => {
    if (!userId) return [];
    const result = await getCapturesByCategoryQuery(client, category);
    return result.items;
  }, [client, userId]);

  const handleReclassify = useCallback(async (
    id: number,
    category: CaptureCategory,
    places: PlaceInfo[] | null
  ) => {
    if (!userId) {
      showErrorToast('로그인이 필요합니다.');
      return null;
    }

    try {
      const updated = await reclassifyCaptureQuery(client, id, category, places);
      setCaptures((prev) => applyRealtimeCaptureUpdate(prev, updated, userId));
      return updated;
    } catch (error) {
      console.error('Failed to reclassify capture:', error);
      showErrorToast('분류 변경에 실패했습니다. 다시 시도해주세요.');
      return null;
    }
  }, [client, userId]);

  const handleUpdateCapturePlaces = useCallback(async (
    id: number,
    places: PlaceInfo[]
  ) => {
    if (!userId) return null;
    try {
      const updated = await updateCapturePlacesQuery(client, id, places);
      setCaptures((prev) => applyRealtimeCaptureUpdate(prev, updated, userId));
      return updated;
    } catch (error) {
      console.warn('Failed to persist geocoded places:', error);
      return null;
    }
  }, [client, userId]);

  const handleFixPlace = useCallback(async (id: number, index: number, input: PlaceCorrection) => {
    const capture = captures.find((c) => c.id === id);
    if (!userId || !capture) return null;
    try {
      const corrected = await updateCapturePlacesQuery(client, id, correctPlace(capture.places, index, input));
      setCaptures((prev) => applyRealtimeCaptureUpdate(prev, corrected, userId));
      const places = (await requestCaptureCoordinates(id)) ?? corrected.places;
      setCaptures((prev) => prev.map((c) => (c.id === id ? { ...c, places } : c)));
      return places;
    } catch (error) {
      console.warn('Failed to fix capture place:', error);
      return null;
    }
  }, [captures, client, userId]);

  const handleSave = useCallback(async (result: AnalysisResult, imageUrl: string, enrich=true) => {
    if (!userId) {
      showErrorToast('로그인이 필요합니다.');
      throw new Error('AUTH_REQUIRED');
    }
    if (captures.length >= MAX_FREE_CAPTURES) {
      showErrorToast(`무료 플랜은 최대 ${MAX_FREE_CAPTURES}개까지 저장할 수 있습니다.`);
      throw new Error('FREE_LIMIT_REACHED');
    }
    try {
      const newCapture = await saveCaptureQuery(client, result, imageUrl, userId ?? undefined);
      // Attach ephemeral fields from analysis result (not persisted to DB)
      const enriched: CaptureItem = {
        ...newCapture,
        ...(result.keyInsights && { keyInsights: result.keyInsights }),
        ...(result.relatedSearchTerms && { relatedSearchTerms: result.relatedSearchTerms }),
      };
      setCaptures((prev) => [enriched, ...prev.filter(item=>item.id!==enriched.id)]);
      // Handwritten notes and pasted URLs are private. Do not send them to a source search.
      if (enrich && imageUrl) try {
        const response = await fetch('/api/capture-enrich', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({captureId:newCapture.id})});
        if (response.ok) {
          const source = await response.json();
          if (Array.isArray(source.links)) setCaptures(prev => prev.map(c => c.id === newCapture.id ? {...c,links:source.links} : c));
        }
      } catch { /* The original remains saved; its source panel offers retry. */ }

      // Best-effort: store coordinates now so the map and route checks can reuse them.
      if (newCapture.category === 'place' && newCapture.places.length > 0) {
        void requestCaptureCoordinates(newCapture.id).then((places) => {
          if (!places) return;
          setCaptures((prev) => prev.map((c) => (c.id === newCapture.id ? { ...c, places } : c)));
        });
      }
      return enriched;
    } catch (error) {
      console.error('Failed to save capture:', error);
      showErrorToast('저장에 실패했습니다. 다시 시도해주세요.');
      throw error;
    }
  }, [client, userId, captures.length]);

  return (
    <CapturesContext.Provider
      value={{
        captures,
        accountId:userId,
        editCapture,
        isLoading,
        hasMore,
        isLoadingMore,
        isFreeLimitReached: captures.length >= MAX_FREE_CAPTURES,
        freeRemaining: Math.max(0, MAX_FREE_CAPTURES - captures.length),
        isAuthenticated: userId !== null,
        isAuthReady,
        loadError,
        loadMore,
        refresh,
        deleteCapture: handleDelete,
        searchCaptures: handleSearch,
        getCapturesByCategory: handleGetByCategory,
        reclassifyCapture: handleReclassify,
        updateCapturePlaces: handleUpdateCapturePlaces,
        fixCapturePlace: handleFixPlace,
        saveCapture: handleSave,
      }}
    >
      {children}
    </CapturesContext.Provider>
  );
}

/** 보관함 밖(비로그인 첫 화면 등)에서도 쓰는 구성 요소를 위해 없으면 null을 돌려줍니다. */
export function useOptionalCaptures() {
  return useContext(CapturesContext);
}

export function useCaptures() {
  const context = useContext(CapturesContext);
  if (!context) {
    throw new Error('useCaptures must be used within a CapturesProvider');
  }
  return context;
}
