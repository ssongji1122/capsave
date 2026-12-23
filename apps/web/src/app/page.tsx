'use client';

import { useState } from 'react';
import Link from 'next/link';
import './welcome.css';
import { AnalysisResult } from '@scrave/shared';
import { GuestCapturesProvider, useGuestCaptures } from '@/contexts/GuestCapturesContext';
import { UploadZone } from '@/components/upload/UploadZone';
import { AnalyzeModal } from '@/components/upload/AnalyzeModal';
import { BatchAnalyzeModal } from '@/components/upload/BatchAnalyzeModal';
import { CaptureList } from '@/components/captures/CaptureList';
import { APP_NAME_KO, ACCOUNT_PLAN_LINE, ARCHIVE_PROMISE, ARCHIVE_SECTION_GUIDE, FREE_PLAN_FULL_LINE, FREE_PLAN_LINE, INPUT_METHODS_LINE, LAUNCH_TAGLINE, WEB_GUEST_PHOTO_LINE } from '@scrave/shared';
import { Archive, ArrowUpRight, Camera, FileText, Map, MapPin, Sparkles } from 'lucide-react';

function LandingContent() {
  const preview = process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview';
  const { guestCaptures, remainingSlots, isGuestFull, addCapture, deleteCapture } = useGuestCaptures();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [batchFiles, setBatchFiles] = useState<File[] | null>(null);
  const [showSignupPrompt, setShowSignupPrompt] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'place' | 'text'>('all');
  const visibleCaptures = guestCaptures;

  const filteredCaptures = categoryFilter === 'all'
    ? visibleCaptures
    : visibleCaptures.filter((c) => c.category === categoryFilter);
  const placeCount = visibleCaptures.filter((c) => c.category === 'place').length;
  const textCount = visibleCaptures.filter((c) => c.category === 'text').length;
  const usedSlots = guestCaptures.length;
  const visibleCount = visibleCaptures.length;
  const activeFilterLabel = categoryFilter === 'all' ? '전체 캡처' : categoryFilter === 'place' ? '장소 캡처' : '텍스트 캡처';
  const filterStats = [
    { key: 'all' as const, label: '전체', value: visibleCount, icon: Archive, tone: 'text-primary', surface: 'bg-primary-surface' },
    { key: 'place' as const, label: '장소', value: placeCount, icon: MapPin, tone: 'text-place-accent', surface: 'bg-place-surface' },
    { key: 'text' as const, label: '텍스트', value: textCount, icon: FileText, tone: 'text-text-accent', surface: 'bg-text-surface' },
  ];

  const handleFileSelected = (file: File) => {
    if (isGuestFull) {
      setShowSignupPrompt(true);
      return;
    }
    setSelectedFile(file);
    setBatchFiles(null);
  };

  const handleMultipleFiles = (files: File[]) => {
    if (isGuestFull) {
      setShowSignupPrompt(true);
      return;
    }
    // 모든 이미지를 분석에 넘김 (합쳐질 수 있으므로 미리 자르지 않음)
    setBatchFiles(files.slice(0, 10)); // API 최대 10장
    setSelectedFile(null);
  };

  const handleSave = async (result: AnalysisResult, imageBase64: string) => {
    await addCapture(result, imageBase64);
    setSelectedFile(null);
  };

  const handleBatchSave = async (results: AnalysisResult[], imageUrls: string[]) => {
    if (results.length > remainingSlots) {
      setBatchFiles(null);
      setShowSignupPrompt(true);
      return;
    }

    for (let i = 0; i < results.length; i++) {
      const imageUrl = imageUrls[i];
      if (!imageUrl) throw new Error('BATCH_IMAGE_URL_MISSING');
      await addCapture(results[i], imageUrl);
    }
    setBatchFiles(null);
  };

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="welcomeHeader">
        <h1>Scrave <span>{APP_NAME_KO}</span></h1>
        <Link href="/login">로그인</Link>
      </header>

      <main className="welcomeArchive">
        <section>
          <div className="welcomeIntro">
            <h2>{LAUNCH_TAGLINE}</h2>
            <p>{preview ? ARCHIVE_PROMISE : INPUT_METHODS_LINE}</p>
            <div className="welcomePicker">
              {preview ? (
                <Link href="/login?next=%2Fdashboard" className="welcomeStart">
                  로그인하고 모으기 <ArrowUpRight size={18} aria-hidden="true" />
                </Link>
              ) : (
                <UploadZone
                  onImageSelected={handleFileSelected}
                  onMultipleSelected={handleMultipleFiles}
                  multiple
                  photoNotice={WEB_GUEST_PHOTO_LINE}
                />
              )}
            </div>
          </div>

          <aside className="welcomePlan">
            {preview && <p>사진 앱에서 원하는 캡처를 직접 골라요. 링크나 글만 저장해도 돼요.</p>}
            <details>
              <summary>{preview ? ACCOUNT_PLAN_LINE : FREE_PLAN_LINE}</summary>
              <p>{FREE_PLAN_FULL_LINE}</p>
            </details>
            {!preview && <div className="welcomeLimit">
              <span>{isGuestFull ? '이 브라우저 보관 한도 도달' : `이 브라우저에 ${remainingSlots}개 더 보관`}</span>
              <span>{usedSlots} / 3</span>
            </div>}
            {!preview && isGuestFull && <Link href="/login">로그인하고 계속 저장</Link>}
            {visibleCount > 0 && (
            <div className="divide-y divide-border">
              {filterStats.map(({ key, label, value, icon: Icon, tone, surface }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategoryFilter(key)}
                  className={`flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-white ${
                    categoryFilter === key ? 'bg-white' : ''
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${surface}`}>
                      <Icon size={18} className={tone} aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-text-primary">{label}</span>
                      <span className="block text-xs text-text-tertiary">체험 저장소</span>
                    </span>
                  </span>
                  <span className={`text-2xl font-extrabold ${tone}`}>{value}</span>
                </button>
              ))}
            </div>
            )}
          </aside>
        </section>

        {visibleCaptures.length > 0 ? (
          <section className="overflow-hidden rounded-3xl border border-border bg-surface">
            <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-text-tertiary" style={{ fontFamily: 'var(--font-label)' }}>ARCHIVE</p>
                <h2 className="mt-1 text-xl font-bold text-text-primary">{activeFilterLabel}</h2>
              </div>
              <p className="text-sm text-text-tertiary">{filteredCaptures.length}개 표시 중</p>
            </div>

            <CaptureList
              captures={filteredCaptures}
              isLoading={false}
              onDelete={deleteCapture}
              emptyIcon={
                categoryFilter === 'place'
                  ? <MapPin size={40} className="text-place-accent" />
                  : categoryFilter === 'text'
                  ? <FileText size={40} className="text-text-accent" />
                  : <Camera size={40} className="text-primary" />
              }
              emptyTitle={categoryFilter === 'place' ? '저장된 장소가 없습니다' : '저장된 텍스트가 없습니다'}
              emptySubtitle="다른 분류를 선택하거나 새 캡처를 저장해보세요"
            />
          </section>
        ) : (
          <details className="welcomeGuide">
            <summary>저장한 기록은 어디에서 보나요?</summary>
            <p>로그인하면 기록에 날짜순으로 쌓여요. 주제에서 관련 기록을 모아 보고, 링크는 원문으로 바로 열 수 있어요.</p>
            <p>{ARCHIVE_SECTION_GUIDE}</p>
          </details>
        )}

      {visibleCaptures.some((c) => c.category === 'place') && (
        <section className="rounded-3xl border border-border bg-surface p-6 text-center">
          <Map size={28} className="text-place-accent mx-auto mb-2" />
          <p className="text-text-primary font-semibold">지도에서 장소를 한눈에</p>
          <p className="text-text-tertiary text-sm mt-1">저장한 장소를 지도에서 확인해보세요</p>
          <Link
            href="/map"
            className="inline-block mt-4 px-6 py-2.5 rounded-xl bg-primary text-black font-semibold text-sm hover:bg-primary-light transition-colors"
          >
            지도 보기
          </Link>
        </section>
      )}
      </main>

      {/* Signup prompt modal */}
      {showSignupPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-3xl w-full max-w-sm p-8 text-center border border-border">
            <Sparkles size={40} className="text-primary mx-auto mb-4" aria-hidden="true" />
            <h3 className="text-xl font-bold text-text-primary">{isGuestFull ? '이 브라우저에 3개까지 보관했어요' : `이 브라우저에는 ${remainingSlots}개 더 보관할 수 있어요`}</h3>
            <p className="text-text-secondary text-sm mt-2">{FREE_PLAN_LINE}</p>
            <p className="text-text-tertiary text-xs mt-2 mb-6">{FREE_PLAN_FULL_LINE}</p>
            <Link
              href="/login"
              className="block w-full py-3 rounded-xl bg-primary text-black font-bold hover:bg-primary-light transition-colors mb-3"
            >
              무료로 시작하기
            </Link>
            <button
              onClick={() => setShowSignupPrompt(false)}
              className="text-text-tertiary text-sm hover:text-text-secondary transition-colors"
            >
              나중에 할게요
            </button>
          </div>
        </div>
      )}

      {/* Single file analyze modal */}
      {selectedFile && (
        <AnalyzeModal
          file={selectedFile}
          onSave={handleSave}
          onCancel={() => setSelectedFile(null)}
          isGuest
        />
      )}

      {/* Batch analyze modal — multiple files */}
      {batchFiles && batchFiles.length > 0 && (
        <BatchAnalyzeModal
          files={batchFiles}
          onSave={handleBatchSave}
          onCancel={() => setBatchFiles(null)}
          isGuest
        />
      )}
    </div>
  );
}

export default function LandingPage() {
  return (
    <GuestCapturesProvider>
      <LandingContent />
    </GuestCapturesProvider>
  );
}
