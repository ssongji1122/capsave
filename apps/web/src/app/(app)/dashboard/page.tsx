'use client';

import { showErrorToast } from '@/lib/notifications';
import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useCaptures } from '@/contexts/CapturesContext';
import { useGuestCaptures } from '@/contexts/GuestCapturesContext';
import { CaptureList } from '@/components/captures/CaptureList';
import { UncertainQueue } from '@/components/captures/UncertainQueue';
import { SearchBar } from '@/components/captures/SearchBar';
import { UploadZone } from '@/components/upload/UploadZone';
import { AnalyzeModal } from '@/components/upload/AnalyzeModal';
import { BatchAnalyzeModal } from '@/components/upload/BatchAnalyzeModal';
import { CaptureItem, AnalysisResult, CaptureCategory, PlaceInfo } from '@scrave/shared';
import { filterCapturesByArchiveQuery, mergeArchiveCaptures } from '@/lib/archive-search';
import { BatchPartialSaveError } from '@/lib/batch-capture-save-flow';
import {
  filterCapturesByLens,
  getCaptureMeta,
  type ArchiveLens,
  type CaptureUserMeta,
} from '@/lib/capture-intent';
import { Bookmark, CheckCircle2, Compass, Layers, Plus, Search, Settings } from 'lucide-react';

import { sourceLink } from '@/lib/journal-entry';
import { PersonalJournal } from '@/components/captures/PersonalJournal';
import { ARCHIVE_SECTIONS, extractStoragePath, isLocalAssetRef, classifyArchiveCapture, type ArchiveSection } from '@scrave/shared';
import { CaptureCard } from '@/components/captures/CaptureCard';
import { UpcomingCaptureBanner } from '@/components/captures/UpcomingCaptureBanner';
import { ArchiveIssue, useArchiveToday } from '@/components/captures/ArchiveIssue';
import { ARCHIVE_ADD_FORM, useArchiveCapacity } from '@/components/layout/useArchiveCapacity';
import { ArchiveSections } from '@/components/captures/ArchiveSections';
import { ArchiveIllustration } from '@/components/captures/ArchiveIllustration';
import editorial from '@/components/captures/EditorialArchive.module.css';

const JOURNAL_KEY = 'scrave.journal-view';
const SEARCH_STORAGE_KEY = 'scrave_dashboard_search_query';
const CONFIDENCE_THRESHOLD = 0.5;

const EMPTY_TITLES = {
  all: '첫 캡처를 모아 볼까요',
  places: '가고 싶은 곳을 모아 볼까요',
  shopping: '눈여겨본 물건을 모아 볼까요',
  questions: '다시 읽고 싶은 정보를 모아 볼까요',
  travel: '여행에서 꺼내 볼 일정을 모아 볼까요',
} satisfies Record<ArchiveSection | 'all', string>;

const LENS_TABS: {
  id: ArchiveLens;
  label: string;
  description: string;
  icon: typeof Layers;
}[] = [
  { id: 'all', label: '전체', description: '모든 캡처 보관함', icon: Layers },
  {
    id: 'travel-pack',
    label: '여행·예약 묶음',
    description: '공항·현장에서 바로 꺼내 보는 예약·일정·장소 원본',
    icon: Bookmark,
  },
  {
    id: 'action-pending',
    label: '할 일·행동',
    description: '전화·예약번호·일정·주소 등 미완료 후속 행동',
    icon: CheckCircle2,
  },
  {
    id: 'rediscover',
    label: '다시 발견·취향',
    description: '작업 시작할 때 또는 저장 이유·메모를 남긴 레퍼런스',
    icon: Compass,
  },
];

export default function HomePage() {
  const { accountId,editCapture,captures, isLoading, hasMore, isLoadingMore, loadMore, deleteCapture, searchCaptures, reclassifyCapture, saveCapture, isAuthenticated, isAuthReady, loadError, refresh } = useCaptures();
  const {
    guestCaptures,
    addCapture: addGuestCapture,
    deleteCapture: deleteGuestCapture,
    reclassifyCapture: reclassifyGuestCapture,
  } = useGuestCaptures();
  const today = useArchiveToday();
  const [journal, setJournal] = useState(false);
  useEffect(() => {
    try {
      const preference = localStorage.getItem(JOURNAL_KEY);
      setJournal(preference === 'on' || (!!accountId && preference !== 'off'));
    } catch { setJournal(!!accountId); }
  }, [accountId]);
  function switchView(enabled: boolean) {
    setJournal(enabled);
    try { localStorage.setItem(JOURNAL_KEY, enabled ? 'on' : 'off'); } catch { /* This visit only. */ }
  }

  const [saved, setSaved] = useState<CaptureItem[]>([]);
  const [viewing, setViewing] = useState<CaptureItem[]>([]);
  const archiveHeading = useRef<HTMLElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const viewOpener = useRef<HTMLElement | null>(null);
  function viewCaptures(items: CaptureItem[]) {
    viewOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setViewing(items);
    setSaved([]);
  }
  useEffect(() => {
    if (viewing.length) returnButton.current?.focus();
    else if (viewOpener.current) {
      const opener = viewOpener.current;
      (opener.isConnected ? opener : archiveHeading.current)?.focus();
      viewOpener.current = null;
    }
  }, [viewing]);

  const [displayCaptures, setDisplayCaptures] = useState<CaptureItem[] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEARCH_STORAGE_KEY)?.trim()) setSearchOpen(true);
    } catch { /* Storage can be disabled. */ }
  }, []);
  const { blockedReason, remaining, checking } = useArchiveCapacity();
  const searchRequest = useRef(0);
  const [isSearchPending, setIsSearchPending] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [batchFiles, setBatchFiles] = useState<File[] | null>(null);
  const [isCleaningUp, setIsCleaningUp] = useState(false);
  const [archiveSection, setArchiveSection] = useState<ArchiveSection | 'all'>('all');
  const [activeLens, setActiveLens] = useState<ArchiveLens>('all');
  const [metaMap, setMetaMap] = useState<Record<number, CaptureUserMeta>>({});

  const archiveCaptures = useMemo(
    () => mergeArchiveCaptures(captures, guestCaptures),
    [captures, guestCaptures],
  );
  const journalItems = useMemo(() => journal ? archiveCaptures.map(item => ({
    id: String(item.id),
    capture:item,
    url:sourceLink(item),
    title: item.title,
    section: classifyArchiveCapture(item),
    createdAt: item.createdAt,
    note: metaMap[item.id]?.note ?? '',
    keywords: [item.summary, item.extractedText, ...item.tags, ...item.links].join(' '),
    src: !item.imageUrl || isLocalAssetRef(item.imageUrl) ? undefined
      : item.imageUrl.startsWith('data:') ? item.imageUrl
      : `/api/image?path=${encodeURIComponent(extractStoragePath(item.imageUrl))}`,
  })) : [], [journal, archiveCaptures, metaMap]);
  const visibleArchiveCaptures = useMemo(
    () => archiveCaptures,
    [archiveCaptures],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextMap: Record<number, CaptureUserMeta> = {};
    for (const item of visibleArchiveCaptures) {
      nextMap[item.id] = getCaptureMeta(window.localStorage, item.id);
    }
    setMetaMap(nextMap);
  }, [visibleArchiveCaptures]);

  const handleMetaChange = useCallback((captureId: number, meta: CaptureUserMeta) => {
    setMetaMap((prev) => ({ ...prev, [captureId]: meta }));
  }, []);

  const handleSearch = useCallback(async (query: string) => {
    const request = ++searchRequest.current;
    setSearchQuery(query);
    if (!query.trim()) {
      setDisplayCaptures(null);
      setIsSearchPending(false);
      return;
    }
    setDisplayCaptures([]);
    setIsSearchPending(true);
    try {
      const guestResults = filterCapturesByArchiveQuery(guestCaptures, query);
      const dbResults = isAuthenticated ? await searchCaptures(query) : [];
      if (request !== searchRequest.current) return;
      setDisplayCaptures(mergeArchiveCaptures(dbResults, guestResults));
    } catch {
      if (request === searchRequest.current) showErrorToast('검색 결과를 불러오지 못했어요. 잠시 후 다시 검색해 주세요.');
    } finally {
      if (request === searchRequest.current) setIsSearchPending(false);
    }
  }, [archiveCaptures.length, guestCaptures, isAuthenticated, searchCaptures]);

  const handleSingleFile = useCallback((file: File) => {
    setSaved([]);
    setSelectedFile(file);
    setBatchFiles(null);
  }, []);

  const handleMultipleFiles = useCallback((files: File[]) => {
    setSaved([]);
    setBatchFiles(files);
    setSelectedFile(null);
  }, []);

  const handleSave = async (result: AnalysisResult, imageUrl: string) => {
    const item = await (isAuthenticated ? saveCapture : addGuestCapture)(result, imageUrl);
    setSaved([item]);
    setSelectedFile(null);
  };

  const handleBatchSave = async (results: AnalysisResult[], imageUrls: string[]) => {
    const savedImageUrls: string[] = [];
    const savedItems: CaptureItem[] = [];
    try {
      for (let i = 0; i < results.length; i++) {
        const imageUrl = imageUrls[i];
        if (!imageUrl) throw new Error('BATCH_IMAGE_URL_MISSING');
        const item = await (isAuthenticated ? saveCapture : addGuestCapture)(results[i], imageUrl);
        savedItems.push(item);
        savedImageUrls.push(imageUrl);
      }
    } catch (error) {
      if (savedImageUrls.length === 0) throw error;
      // 앞서 저장된 캡처의 이미지가 정리되지 않도록 저장된 경로를 함께 넘깁니다.
      const reason = error instanceof Error && error.message ? ` (${error.message})` : '';
      throw new BatchPartialSaveError(
        `${results.length}개 중 ${savedImageUrls.length}개만 저장했어요. 나머지는 다시 추가해 주세요.${reason}`,
        savedImageUrls
      );
    }

    setSaved(savedItems);
    // 업로드는 결과가 쓰는 사진만 하므로 저장 뒤에 지울 이미지가 없습니다.
    setBatchFiles(null);
  };

  const handleDelete = useCallback(async (id: number) => {
    if (id < 0) deleteGuestCapture(id);
    else if (!await deleteCapture(id)) return;
    setDisplayCaptures(prev => prev?.filter(capture => capture.id !== id) ?? null);
    setSaved(prev => prev.filter(capture => capture.id !== id));
    setViewing(prev => prev.filter(capture => capture.id !== id));
  }, [deleteCapture, deleteGuestCapture]);

  const handleReclassify = useCallback(async (
    id: number,
    category: CaptureCategory,
    places: PlaceInfo[] | null
  ) => {
    if (id < 0) {
      const updated = reclassifyGuestCapture(id, category, places ?? []);
      if (!updated) return;
      setDisplayCaptures((prev) => (
        prev ? prev.map((capture) => (capture.id === updated.id ? updated : capture)) : prev
      ));
      return;
    }
    const updated = await reclassifyCapture(id, category, places);
    if (!updated) return;
    setDisplayCaptures((prev) => (
      prev ? prev.map((capture) => (capture.id === updated.id ? updated : capture)) : prev
    ));
  }, [reclassifyCapture, reclassifyGuestCapture]);

  const handleCleanupOldest = useCallback(async () => {
    const count = Math.min(5, captures.length);
    if (count === 0 || isCleaningUp) return;
    const oldest = [...captures]
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(0, count);
    const confirmed = window.confirm(
      `가장 오래된 캡처 ${count}개를 삭제합니다. 되돌릴 수 없습니다.\n\n` +
        oldest.map((c, i) => `${i + 1}. ${c.title}`).join('\n')
    );
    if (!confirmed) return;
    setIsCleaningUp(true);
    try {
      for (const c of oldest) {
        await deleteCapture(c.id);
      }
    } finally {
      setIsCleaningUp(false);
    }
  }, [captures, deleteCapture, isCleaningUp]);

  const isSearching = displayCaptures !== null;
  const baseShown = displayCaptures ?? visibleArchiveCaptures;
  const shown = useMemo(
    () => filterCapturesByLens(baseShown, metaMap, activeLens).filter(item => archiveSection === 'all' || classifyArchiveCapture(item) === archiveSection),
    [baseShown, metaMap, activeLens, archiveSection],
  );

  const lensCounts = useMemo(
    () => ({
      all: baseShown.length,
      'travel-pack': filterCapturesByLens(baseShown, metaMap, 'travel-pack').length,
      'action-pending': filterCapturesByLens(baseShown, metaMap, 'action-pending').length,
      rediscover: filterCapturesByLens(baseShown, metaMap, 'rediscover').length,
    }),
    [baseShown, metaMap],
  );

  const { uncertain, confident } = useMemo(() => {
    const uncertain: CaptureItem[] = [];
    const confident: CaptureItem[] = [];
    for (const c of shown) {
      if (c.confidence !== null && c.confidence < CONFIDENCE_THRESHOLD) {
        uncertain.push(c);
      } else {
        confident.push(c);
      }
    }
    return { uncertain, confident };
  }, [shown]);

  const coverId = searchOpen || searchQuery.trim() ? undefined : shown[0]?.id;
  const uncertainFirst = uncertain.length > 0 && (isSearching || uncertain[0].id === coverId);
  const reviewQueue = uncertain.length > 0 && (
    <UncertainQueue captures={uncertain} coverId={coverId} searchQuery={searchQuery}
      onDelete={handleDelete} onReclassify={handleReclassify} />
  );

  return (
    <div className={`${editorial.archive} pb-28 lg:pb-8`}>
      {journal && <div hidden={viewing.length > 0}>
        <PersonalJournal key={accountId||'guest'} items={journalItems}
          account={accountId||undefined}
          remaining={remaining}
          blockedReason={blockedReason}
          save={accountId?saveCapture:undefined}
          edit={accountId?editCapture:undefined}
          remove={async id=>{if(id<0){deleteGuestCapture(id);return true}return deleteCapture(id)}}
          extra={accountId && process.env.NEXT_PUBLIC_VERCEL_ENV !== 'preview' ? <button className="bookBatch" onClick={()=>{const form=document.getElementById(ARCHIVE_ADD_FORM);if(form instanceof HTMLFormElement)form.requestSubmit()}}>사진 여러 장 가져오기</button>:undefined} onOpen={id => {
          const item = archiveCaptures.find(entry => String(entry.id) === id);
          if (item) viewCaptures([item]);
        }} onAdd={() => {
          const form = document.getElementById(ARCHIVE_ADD_FORM);
          if (form instanceof HTMLFormElement) form.requestSubmit();
        }} onExit={() => switchView(false)}
          more={hasMore ? <button type="button" className="mt-4 w-full" disabled={isLoadingMore}
            onClick={() => loadMore()}>{isLoadingMore ? '불러오는 중' : '이전 기록 더 불러오기'}</button> : undefined}
        />
      </div>}
      {!journal && <>
      <header ref={archiveHeading} tabIndex={-1} className={editorial.archiveHeader}>
        <ArchiveIssue today={today} />
        <div className={editorial.headerTools}>
          <button type="button" className="min-h-11 text-sm text-primary" onClick={() => switchView(true)}>새 보관함</button>
          <button type="button" aria-label="검색" aria-expanded={searchOpen && !viewing.length} aria-controls="archive-search"
            onClick={() => {
              viewOpener.current = null;
              setSearchOpen(viewing.length ? true : !searchOpen);
              setViewing([]);
            }} className={editorial.iconButton}><Search aria-hidden="true" /></button>
          <a href="/settings" aria-label="설정" className={editorial.iconButton}><Settings aria-hidden="true" /></a>
          <button type="submit" form={ARCHIVE_ADD_FORM} aria-disabled={!!blockedReason}
            className="hidden min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-surface aria-disabled:opacity-50 lg:inline-flex">
            <Plus size={18} aria-hidden="true" />캡처 추가
          </button>
        </div>
        <div className={editorial.headerArt}><ArchiveIllustration kind="archive" size={76} /></div>
      </header>

      <div hidden={viewing.length > 0}>
        <UpcomingCaptureBanner today={today} account={captures} guest={guestCaptures} hasMore={hasMore}
          onView={item => viewCaptures([item])} />
        <div id="archive-search" hidden={!searchOpen}>
          <SearchBar onSearch={handleSearch} storageKey={SEARCH_STORAGE_KEY} />
        </div>
        <ArchiveSections value={archiveSection} onChange={setArchiveSection} counts={{ all: baseShown.length, ...Object.fromEntries(ARCHIVE_SECTIONS.map(section => [section.id, baseShown.filter(item => classifyArchiveCapture(item) === section.id).length])) } as Record<ArchiveSection | 'all', number>} />
      </div>
      </>}
      {loadError && <div role="alert" className="p-4">{loadError}<button type="button" onClick={() => refresh()} className="min-h-11 underline ml-3">다시 불러오기</button></div>}
      {isAuthReady && !isAuthenticated && <p className="mx-4 flex flex-wrap items-center gap-x-2 text-xs text-text-secondary">이 기기에 보관하고 있어요. <a href="/login" className="inline-flex min-h-11 items-center underline">로그인해서 내 캡처 불러오기</a></p>}
      <UploadZone archive multiple checkingAccess={checking} blockedReason={blockedReason || (selectedFile || batchFiles ? '열린 사진을 먼저 확인해 주세요.' : '')}
        onImageSelected={handleSingleFile} onMultipleSelected={handleMultipleFiles} />

      {saved.length > 0 && <div className="fixed inset-x-4 bottom-24 z-40 mx-auto flex w-fit max-w-full flex-wrap items-center gap-x-3 rounded-xl border border-accent-border bg-accent-surface px-4 text-sm text-accent-ink lg:bottom-6">
        <p role="status">{ARCHIVE_SECTIONS.filter(section => saved.some(item => classifyArchiveCapture(item) === section.id))
          .map(section => section.label).join(' · ')}에 넣어 뒀어요</p>
        <button type="button" onClick={() => viewCaptures(saved)} className="min-h-11 min-w-11 font-semibold underline">보러 가기</button>
        <button type="button" onClick={() => setSaved([])} aria-label="저장 알림 닫기" className="min-h-11 min-w-11">닫기</button>
      </div>}

      {viewing.length > 0 && (
        <section aria-label="선택한 캡처" className="px-4">
          <button type="button" ref={returnButton} onClick={() => setViewing([])} className="min-h-11 text-sm text-primary underline">보관함으로 돌아가기</button>
          {viewing.map(item => <CaptureCard key={item.id} item={archiveCaptures.find(c => c.id === item.id) ?? item}
            initiallyExpanded onDelete={handleDelete} onMetaChange={handleMetaChange} />)}
        </section>
      )}
      {!journal && <div hidden={viewing.length > 0}>
        {uncertainFirst && reviewQueue}

        {/* List */}
        {(confident.length > 0 || uncertain.length === 0 || hasMore) && <CaptureList
          magazine
          coverId={coverId}
          captures={confident}
          isLoading={isSearchPending || !isAuthReady || (visibleArchiveCaptures.length === 0 && isLoading)}
          onDelete={handleDelete}
          onMetaChange={handleMetaChange}
          emptyIcon={<ArchiveIllustration kind={archiveSection === 'all' ? 'add' : archiveSection} size={88} />}
          emptyTitle={EMPTY_TITLES[archiveSection]}
          emptyAction={<button type="submit" form={ARCHIVE_ADD_FORM} aria-disabled={!!blockedReason}
            className="mt-4 min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-surface aria-disabled:opacity-50">캡처 추가</button>}
          hasMore={isAuthenticated ? hasMore : false}
          isLoadingMore={isLoadingMore}
          loadMore={loadMore}
          searchQuery={searchQuery}
        />}
        {!uncertainFirst && reviewQueue}
      </div>}

      {/* Single file analyze modal */}
      {selectedFile && (
        <AnalyzeModal
          file={selectedFile}
          onSave={handleSave}
          onCancel={() => setSelectedFile(null)}
          isGuest={!isAuthenticated}
        />
      )}

      {/* Batch analyze modal — multiple files */}
      {batchFiles && batchFiles.length > 0 && (
        <BatchAnalyzeModal
          files={batchFiles}
          onSave={handleBatchSave}
          onCancel={() => setBatchFiles(null)}
          isGuest={!isAuthenticated}
          maxSaveCount={remaining}
        />
      )}
    </div>
  );
}
