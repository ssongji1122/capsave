'use client';

import { showErrorToast } from '@/lib/notifications';
import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useCaptures } from '@/contexts/CapturesContext';
import { useGuestCaptures } from '@/contexts/GuestCapturesContext';
import { VaultPoster } from '@/components/captures/VaultPoster';
import { VaultDrawer } from '@/components/captures/VaultDrawer';
import { CaptureDeck } from '@/components/captures/CaptureDeck';
import { ShellHeader, VaultDestinations } from '@/components/layout/Sidebar';
import { posterColors, posterImageUrl } from '@/lib/vault-poster';
import { groupBySavedMonth } from '@/lib/archive-issue';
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


import { ARCHIVE_SECTIONS, CAPTURE_SORT_OPTIONS, classifyArchiveCapture, groupCapturePosts, relatedCaptures, sortCaptures, type ArchiveSection, type CaptureSort } from '@scrave/shared';
import { CaptureDetail } from '@/components/captures/CaptureDetail';
import { UpcomingCaptureBanner } from '@/components/captures/UpcomingCaptureBanner';
import { ArchiveIssue, useArchiveToday } from '@/components/captures/ArchiveIssue';
import { ARCHIVE_ADD_FORM, useArchiveCapacity } from '@/components/layout/useArchiveCapacity';
import { ArchiveSections } from '@/components/captures/ArchiveSections';
import { ArchiveIllustration } from '@/components/captures/ArchiveIllustration';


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

}[] = [
  { id: 'all', label: '전체', description: '모든 캡처 보관함' },
  {
    id: 'travel-pack',
    label: '여행·예약 묶음',
    description: '공항·현장에서 바로 꺼내 보는 예약·일정·장소 원본',
  },
  {
    id: 'action-pending',
    label: '할 일·행동',
    description: '전화·예약번호·일정·주소 등 미완료 후속 행동',
  },
  {
    id: 'rediscover',
    label: '다시 발견·취향',
    description: '작업 시작할 때 또는 저장 이유·메모를 남긴 레퍼런스',
  },
];

export default function HomePage() {
  const { captures, isLoading, hasMore, isLoadingMore, loadMore, deleteCapture, searchCaptures, reclassifyCapture, saveCapture, isAuthenticated, isAuthReady, loadError, refresh } = useCaptures();
  const {
    guestCaptures,
    addCapture: addGuestCapture,
    deleteCapture: deleteGuestCapture,
    reclassifyCapture: reclassifyGuestCapture,
  } = useGuestCaptures();
  const today = useArchiveToday();
  const [saved, setSaved] = useState<CaptureItem[]>([]);
  const [viewing, setViewing] = useState<CaptureItem[]>([]);
  const [viewIndex, setViewIndex] = useState(0);
  const archiveHeading = useRef<HTMLButtonElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const viewOpener = useRef<HTMLElement | null>(null);
  function viewCaptures(items: CaptureItem[]) {
    viewOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setViewing(items);
    setViewIndex(0);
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
      if (window.location.hash === '#vault-tools' || sessionStorage.getItem(SEARCH_STORAGE_KEY)?.trim()) setSearchOpen(true);
    } catch { /* Storage can be disabled. */ }
  }, []);
  const { blockedReason, remaining, checking } = useArchiveCapacity();
  const searchRequest = useRef(0);
  const [isSearchPending, setIsSearchPending] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [batchFiles, setBatchFiles] = useState<File[] | null>(null);
  const [view, setView] = useState<'poster' | 'gallery' | 'category'>('poster');
  const [sort, setSort] = useState<CaptureSort>('recent');
  const [anchorId, setAnchorId] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const closeDrawer = useCallback(() => {
    setSearchOpen(false);
    archiveHeading.current?.focus();
  }, []);
  const [archiveSection, setArchiveSection] = useState<ArchiveSection | 'all'>('all');
  const [activeLens, setActiveLens] = useState<ArchiveLens>('all');
  const [metaMap, setMetaMap] = useState<Record<number, CaptureUserMeta>>({});

  const archiveCaptures = useMemo(
    () => mergeArchiveCaptures(captures, guestCaptures),
    [captures, guestCaptures],
  );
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
    setSearchOpen(false);
    setSaved([]);
    setSelectedFile(file);
    setBatchFiles(null);
  }, []);

  const handleMultipleFiles = useCallback((files: File[]) => {
    setSearchOpen(false);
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

  const recent = useMemo(() => groupCapturePosts(sortCaptures(shown, 'recent')), [shown]);
  const anchor = recent.find(item => item.id === anchorId) ?? recent[0];
  const ordered = useMemo(() => sort === 'recent' ? recent : sortCaptures(recent, sort, anchor), [recent, sort, anchor]);
  const colors = useMemo(() => posterColors(ordered.map(item => item.id)), [ordered]);
  const uncertain = shown.filter(item => item.confidence !== null && item.confidence < CONFIDENCE_THRESHOLD);
  const loading = isSearchPending || !isAuthReady || (!visibleArchiveCaptures.length && isLoading);
  const related = sort === 'related' && anchor ? relatedCaptures(anchor, shown) : [];
  const months = groupBySavedMonth(recent);
  const sectionCounts = Object.fromEntries(ARCHIVE_SECTIONS.map(section =>
    [section.id, baseShown.filter(item => classifyArchiveCapture(item) === section.id).length]
  )) as Record<ArchiveSection, number>;
  const detailIndex = Math.min(viewIndex, Math.max(0, viewing.length - 1));
  const viewed = viewing[detailIndex];
  const detail = viewed ? {
    item: ordered.find(c => c.id === viewed.id) ?? archiveCaptures.find(c => c.id === viewed.id) ?? viewed,
    color: colors[ordered.findIndex(c => c.id === viewed.id)] ?? posterColors([viewed.id])[0],
  } : null;
  const showReview = reviewing && uncertain.length > 0;
  const toggleView = () => { setView(view === 'gallery' ? 'poster' : 'gallery'); setReviewing(false); setViewing([]); };
  const openTools = () => { setViewing([]); setReviewing(false); setSearchOpen(true); };
  const selectView = (item: CaptureItem) => { closeDrawer(); viewCaptures([item]); };

  return (
    <div className="vault-home">
      <ShellHeader path="/dashboard" add={<button type="submit" form={ARCHIVE_ADD_FORM}
        aria-disabled={!!blockedReason} aria-description={blockedReason || undefined}>캡처 추가</button>}>
        <button ref={archiveHeading} aria-expanded={searchOpen} aria-haspopup="dialog" aria-controls="vault-tools"
          onClick={openTools}>검색 · 분류 · 정렬</button>
        <button className="vault-mobile-view" onClick={toggleView}>{view === 'gallery' ? '한 장씩 보기' : '갤러리로 보기'}</button>
      </ShellHeader>
      <VaultDrawer open={searchOpen} onClose={closeDrawer}>
        <section className="vault-tool-group"><h2>검색과 정렬</h2>
          <SearchBar onSearch={handleSearch} storageKey={SEARCH_STORAGE_KEY} />
          <label>정렬 <select aria-label="카드 정렬" value={sort} onChange={event => setSort(event.target.value as CaptureSort)}>
            {CAPTURE_SORT_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select></label>
          {hasMore && <p>더 보기를 누르면 나머지 캡처도 함께 정렬해요.</p>}
          {sort === 'upcoming' && <p>캡처에서 읽은 날짜 중 오늘 이후 일정을 먼저 보여 드려요.</p>}
          {sort === 'related' && anchor && <section>
            <label>연관 기준 카드 <select value={anchor.id} onChange={event => setAnchorId(Number(event.target.value))}>
              {recent.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select></label>
            <div className="vault-links">{related.map(({ capture, reasons }) => {
              const src = posterImageUrl(capture);
              return <button key={capture.id} onClick={() => setAnchorId(capture.id)}>
                {src && <img src={src} alt={capture.title + ' 원본'} loading="lazy" className="size-11 object-contain" />}
                {capture.title} · {reasons.join(' / ')}
              </button>;
            })}</div>
            {!related.length && <p>아직 연결된 카드가 없어요.</p>}
          </section>}
          {searchQuery.trim() && <button onClick={closeDrawer} disabled={isSearchPending}>
            {isSearchPending ? '검색하고 있어요' : `검색 결과 ${ordered.length}건 보기`}
          </button>}
        </section>
        <section className="vault-tool-group"><h2>분류와 보기</h2>
          <ArchiveSections value={archiveSection} onChange={setArchiveSection} counts={{ all: baseShown.length, ...sectionCounts }} />
          <fieldset><legend>다시 꺼내 보기</legend><div className="vault-links">
            {LENS_TABS.map(lens => <button key={lens.id} aria-pressed={activeLens === lens.id} title={lens.description}
              onClick={() => setActiveLens(lens.id)}>{lens.label} {lensCounts[lens.id]}</button>)}
          </div></fieldset>
          <button aria-pressed={view === 'category'} onClick={() => {
            setView(view === 'category' ? 'poster' : 'category'); setViewing([]); setReviewing(false); closeDrawer();
          }}>{view === 'category' ? '포스터로 돌아가기' : '같은 분류끼리 넘겨보기'}</button>
          {months.length > 0 && <div className="vault-links" aria-label="저장한 달">{months.map(month =>
            <button key={month.key} onClick={() => {
              setViewing([]); setReviewing(false); setView('poster'); closeDrawer();
              requestAnimationFrame(() => document.getElementById(`vault-poster-${month.items[0].id}`)?.scrollIntoView({ block: 'start' }));
            }}>{month.label} · {month.items.length}장</button>)}</div>}
        </section>
        <section className="vault-tool-group">
          <UpcomingCaptureBanner today={today} account={captures} guest={guestCaptures} hasMore={hasMore} onView={selectView} />
          {uncertain.length > 0 && <button onClick={() => { setViewing([]); setReviewing(true); closeDrawer(); }}>
            확인 필요 {uncertain.length}개</button>}
          <h2>갈 곳</h2><VaultDestinations />
          <div className="vault-issue"><ArchiveIllustration kind="archive" size={54} /><ArchiveIssue today={today} /></div>
        </section>
      </VaultDrawer>

      {loadError && <div role="alert" className="vault-alert">{loadError}<button onClick={() => refresh()}>다시 불러오기</button></div>}
      <UploadZone archive multiple checkingAccess={checking} blockedReason={blockedReason || (selectedFile || batchFiles ? '열린 사진을 먼저 확인해 주세요.' : '')}
        onImageSelected={handleSingleFile} onMultipleSelected={handleMultipleFiles} />

      {saved.length > 0 && <div className="vault-alert">
        <p role="status">{ARCHIVE_SECTIONS.filter(section => saved.some(item => classifyArchiveCapture(item) === section.id))
          .map(section => section.label).join(' · ')}에 넣어 뒀어요</p>
        <button type="button" onClick={() => viewCaptures(saved)} className="min-h-11 min-w-11 underline">보러 가기</button>
        <button type="button" onClick={() => setSaved([])} aria-label="저장 알림 닫기" className="min-h-11 min-w-11">닫기</button>
      </div>}

      {detail && <section aria-label="선택한 캡처" className="cd-layer"
        onClick={event => { if (event.target === event.currentTarget) setViewing([]); }}>
        <CaptureDetail key={detail.item.id} item={detail.item} color={detail.color} backRef={returnButton}
          pager={viewing.length > 1 ? { index: detailIndex, total: viewing.length,
            onPrev: () => setViewIndex(detailIndex - 1), onNext: () => setViewIndex(detailIndex + 1) } : undefined}
          onBack={() => setViewing([])} searchQuery={searchQuery} searchSources={baseShown}
          onDelete={handleDelete} onMetaChange={handleMetaChange} />
      </section>}
      {!viewing.length && showReview && <section className="vault-detail" aria-label="확인할 캡처">
        <button onClick={() => setReviewing(false)}>보관함으로 돌아가기</button>
        <UncertainQueue captures={uncertain} searchQuery={searchQuery} onDelete={handleDelete} onReclassify={handleReclassify} />
      </section>}
      <div hidden={showReview} inert={!!viewing.length} aria-hidden={viewing.length ? true : undefined} data-detail={viewing.length ? 'open' : undefined}
        className="vault-viewport" data-view={view} aria-label="보관함 캡처">
        {loading ? <p className="vault-empty" role="status">보관함을 불러오고 있어요.</p>
          : ordered.length === 0 ? <section aria-label="빈 보관함" className="vault-empty">
            {searchQuery.trim() ? <><h2>“{searchQuery}” 검색 결과가 없어요</h2><p>다른 키워드로 검색해 보세요.</p></>
              : <><ArchiveIllustration kind={archiveSection === 'all' ? 'add' : archiveSection} size={88} />
                <h2>{EMPTY_TITLES[archiveSection]}</h2><button type="submit" form={ARCHIVE_ADD_FORM}
                  aria-disabled={!!blockedReason}>캡처 추가</button></>}
          </section> : view === 'category'
            ? <CaptureDeck key={sort + ':' + anchor?.id} captures={ordered} searchQuery={searchQuery} searchSources={baseShown}
                initialCategory={sort === 'related' && anchor ? classifyArchiveCapture(anchor) : undefined}
                onDelete={handleDelete} onMetaChange={handleMetaChange} />
            : <div className="vault-wall">{ordered.map((item, index) => <VaultPoster key={item.id} item={item}
                color={colors[index]} number={index + 1} meta={metaMap[item.id]} query={searchQuery} sources={baseShown}
                onView={() => viewCaptures([item])} />)}</div>}
        <footer className="vault-colophon">
          {isAuthenticated && hasMore && <button onClick={loadMore} disabled={isLoadingMore}>{isLoadingMore ? '불러오는 중…' : '더 보기'}</button>}
          {isAuthReady && !isAuthenticated && <p>이 기기에 보관하고 있어요. <a href="/login">로그인해서 내 캡처 불러오기</a></p>}
        </footer>
      </div>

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
