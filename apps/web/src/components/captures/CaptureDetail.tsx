'use client';

import { useEffect, useRef, useState, type Ref } from 'react';
import Link from 'next/link';
import { ArrowLeft, Share2, Trash2 } from 'lucide-react';
import {
  ARCHIVE_SECTIONS, buildCaptureReviewTopic, canonicalInstagramPost, captureImages, classifyArchiveCapture,
  extractStoragePath, getReviewLinks, isLocalAssetRef, savedImagePath, type CaptureItem, type PlaceInfo,
} from '@scrave/shared';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import { useOptionalUserPreferences } from '@/contexts/UserPreferencesContext';
import { getCaptureSearchEvidence } from '@/lib/archive-search';
import { extractCaptureActions } from '@/lib/capture-actions';
import {
  CAPTURE_REASONS, CAPTURE_REVISIT_OPTIONS, EMPTY_CAPTURE_META, NOTE_MAX_LENGTH, buildCaptureReferenceNote,
  getCaptureMeta, getRevisitDate, saveCaptureMeta, toggleCompletedAction,
  type CaptureReasonId, type CaptureRevisitContext, type CaptureUserMeta,
} from '@/lib/capture-intent';
import { ICS_FILE_NAME, mapAppLinks, toDetailRows, writeClipboard, type DetailRow } from '@/lib/capture-detail';
import { isDataUri } from '@/lib/image-utils';
import { isSampleCapture } from '@/lib/sample-captures';
import type { PosterColor } from '@/lib/vault-poster';
import { ArchiveSources } from './ArchiveSources';
import { PlaceReviews } from './PlaceReviews';
import { SearchEvidence } from './SearchEvidence';

const TOAST_MS = 2200;
const NOTE_DOWNLOAD_URL_LIFETIME_MS = 1000;
const COPY_DONE = '복사했어요.';
const COPY_FAILED = '복사하지 못했어요. 브라우저에서 클립보드 사용을 허용해 주세요.';
const SOURCE_POST = '게시물 원본';
const RELATED_SEARCHES = [
  ['Perplexity', 'https://www.perplexity.ai/search?q='],
  ['Google', 'https://www.google.com/search?q='],
  ['YouTube', 'https://www.youtube.com/results?search_query='],
  ['블로그', 'https://search.naver.com/search.naver?where=blog&query='],
] as const;

interface CaptureDetailProps {
  item: CaptureItem;
  color: PosterColor;
  onBack: () => void;
  onDelete: (id: number) => void;
  onMetaChange?: (captureId: number, meta: CaptureUserMeta) => void;
  searchQuery?: string;
  searchSources?: readonly CaptureItem[];
  pager?: { index: number; total: number; onPrev: () => void; onNext: () => void };
  backRef?: Ref<HTMLButtonElement>;
}

function imageSrc(url: string) {
  return isDataUri(url) ? url : `/api/image?path=${encodeURIComponent(extractStoragePath(url))}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('sv-SE').replaceAll('-', '.') : '';
}

export function CaptureDetail({ item: initialItem, color, onBack, onDelete, onMetaChange, searchQuery = '', searchSources, pager, backRef }: CaptureDetailProps) {
  const [sourceUpdate, setSourceUpdate] = useState<Partial<CaptureItem>>({});
  const item = { ...initialItem, ...sourceUpdate };
  const preferences = useOptionalUserPreferences()?.preferences;
  const [meta, setMeta] = useState<CaptureUserMeta>(EMPTY_CAPTURE_META);
  const [imageIndex, setImageIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [showCapture, setShowCapture] = useState(false);
  const [showFullText, setShowFullText] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const photoButton = useRef<HTMLButtonElement>(null);
  const lightboxClose = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);

  const allImages = captureImages(item).filter(image => !isLocalAssetRef(image.imageUrl));
  const sourceImages = allImages.filter(image => image.label === SOURCE_POST);
  const images = sourceImages.length ? sourceImages : allImages;
  const captureImageUrl = isLocalAssetRef(item.imageUrl) ? null : item.imageUrl;
  const displayed = images[Math.min(imageIndex, Math.max(0, images.length - 1))];
  const shownUrl = displayed?.imageUrl ?? captureImageUrl;
  const lightboxUrl = showCapture ? captureImageUrl : shownUrl;
  const originalPost = item.links.map(canonicalInstagramPost).find(Boolean);
  const canToggleSource = Boolean(captureImageUrl && sourceImages.length > 0);

  const close = () => (lightbox ? setLightbox(false) : onBack());
  const trap = useModalFocusTrap(true, close);

  useEffect(() => { setMeta(getCaptureMeta(window.localStorage, item.id)); }, [item.id]);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  const lightboxUsed = useRef(false);
  useEffect(() => {
    if (lightbox) { lightboxUsed.current = true; lightboxClose.current?.focus(); }
    else if (lightboxUsed.current) photoButton.current?.focus({ preventScroll: true });
  }, [lightbox]);
  useEffect(() => { if (pickerFor) picker.current?.querySelector('a')?.focus(); }, [pickerFor]);

  const say = (message: string) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), TOAST_MS);
  };
  const copy = async (value: string) => say(await writeClipboard(value) ? COPY_DONE : COPY_FAILED);
  const updateMeta = (next: CaptureUserMeta) => {
    setMeta(next);
    saveCaptureMeta(window.localStorage, item.id, next);
    onMetaChange?.(item.id, next);
  };
  const stamp = () => new Date().toISOString();

  const share = async () => {
    const lines = [`[${item.title}]`];
    if (item.summary) lines.push(item.summary);
    if (item.keyInsights?.length) lines.push('', ...item.keyInsights.map(insight => `• ${insight}`));
    if (item.places.length) lines.push('', ...item.places.map((place, i) => `${i + 1}. ${place.name}${place.address ? ` (${place.address})` : ''}`));
    if (item.tags.length) lines.push('', item.tags.map(tag => `#${tag}`).join(' '));
    const text = lines.join('\n');
    if (navigator.share) {
      try { await navigator.share({ title: item.title, text }); } catch { /* 공유 창을 닫은 경우입니다. */ }
      return;
    }
    await copy(text);
  };

  const remove = () => {
    const message = images.some(image => image.captureId !== item.id)
      ? '이 대표 캡처를 삭제할까요? 같은 게시물의 다른 캡처는 남아요.'
      : '이 캡처와 연결된 이미지 보기를 삭제할까요?';
    if (confirm(message)) onDelete(item.id);
  };

  const downloadNote = () => {
    const blob = new Blob([buildCaptureReferenceNote(item, meta)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `scrave-note-${item.id}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), NOTE_DOWNLOAD_URL_LIFETIME_MS);
  };

  const isPlace = item.category === 'place';
  const section = ARCHIVE_SECTIONS.find(entry => entry.id === classifyArchiveCapture(item))?.label;
  const rows = toDetailRows(extractCaptureActions(item), item.title);
  const reservationRows = rows.filter(row => row.key === '예약번호' || row.key === '항공편');
  const otherRows = rows.filter(row => !reservationRows.includes(row));
  const paragraphs = (item.summary?.trim() || '').split(/\n{2,}/).filter(Boolean);
  const evidence = getCaptureSearchEvidence(initialItem, searchQuery, searchSources);
  const date = formatDate(item.createdAt);
  const sample = isSampleCapture(item);

  const renderRow = (row: DetailRow) => {
    const done = meta.completedActions.includes(row.id);
    const inner = <><span className="cd-key">{row.key}</span><span className="cd-val">{row.value}</span>
      {row.actionLabel && <span className="cd-act">{row.actionLabel}</span>}</>;
    const placeName = item.places.find(place => place.address?.trim() === row.value)?.name ?? item.title;
    return <li key={row.id} className="cd-row" data-done={done}>
      <div className="cd-row-line">
        {row.action === 'phone' && <a className="cd-main" href={row.href}>{inner}</a>}
        {row.action === 'calendar' && <a className="cd-main" href={row.href} download={ICS_FILE_NAME}>{inner}</a>}
        {row.action === 'link' && <a className="cd-main" href={row.href} target="_blank" rel="noopener noreferrer">{inner}</a>}
        {row.action === 'map' && <button type="button" className="cd-main" aria-expanded={pickerFor === row.id}
          onClick={() => setPickerFor(pickerFor === row.id ? null : row.id)}>{inner}</button>}
        {row.action === 'none' && <div className="cd-main">{inner}</div>}
        <button type="button" className="cd-small" aria-label={`${row.key} ${row.value} 복사`} onClick={() => copy(row.value)}>복사</button>
        <button type="button" className="cd-small" aria-pressed={done} aria-label={`${row.key} ${row.value} 완료 표시`}
          onClick={() => updateMeta(toggleCompletedAction(meta, row.id))}>{done ? '완료됨' : '완료 표시'}</button>
      </div>
      {row.action === 'map' && pickerFor === row.id && <div className="cd-picker" ref={picker} role="group" aria-label="지도 앱 고르기">
        {mapAppLinks(placeName, row.value, preferences?.preferredNavApp).map(link =>
          <a key={link.provider} href={link.webUrl} target="_blank" rel="noopener noreferrer">{link.label}</a>)}
      </div>}
    </li>;
  };

  return <article ref={trap} className="cd" data-color={color} aria-label={`${item.title} 상세`}>
    <div className="cd-scroll" inert={lightbox}>
      <header className="cd-top">
        <button type="button" ref={backRef} className="cd-icon" onClick={onBack} aria-label="보관함으로 돌아가기">
          <ArrowLeft size={20} aria-hidden="true" /><span className="cd-top-text">보관함</span></button>
        {pager && <span className="cd-pager"><button type="button" onClick={pager.onPrev} disabled={pager.index === 0}>이전</button>
          <span role="status">{pager.index + 1} / {pager.total}</span>
          <button type="button" onClick={pager.onNext} disabled={pager.index === pager.total - 1}>다음</button></span>}
        <span className="cd-top-actions">
          <button type="button" className="cd-icon" onClick={share} aria-label="공유"><Share2 size={20} aria-hidden="true" /></button>
          {sample ? <span className="cd-sample">샘플</span>
            : <button type="button" className="cd-icon" onClick={remove} aria-label={`${item.title} 삭제`}><Trash2 size={20} aria-hidden="true" /></button>}
        </span>
      </header>

      <h2 className="cd-title">{item.title}</h2>
      {reservationRows.length > 0 && <ul className="cd-facts cd-facts-top" aria-label="예약번호">{reservationRows.map(renderRow)}</ul>}
      <p className="cd-meta">{[section, item.sourceAccountId, date].filter(Boolean).join(' · ')}</p>

      {shownUrl
        ? <button type="button" ref={photoButton} className="cd-photo" onClick={() => { setShowCapture(false); setLightbox(true); }}
            aria-label={`${item.title} ${displayed ? '사진' : '원본'} 크게 보기`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageSrc(shownUrl)} alt={`${item.title} 원본`} /></button>
        : <p className="cd-plate" aria-hidden="true">{item.title}</p>}
      {images.length > 1 && <p className="cd-gallery">
        <button type="button" disabled={imageIndex === 0} onClick={() => setImageIndex(imageIndex - 1)}>이전 이미지</button>
        <span role="status">{Math.min(imageIndex, images.length - 1) + 1} / {images.length}</span>
        <button type="button" disabled={imageIndex >= images.length - 1} onClick={() => setImageIndex(imageIndex + 1)}>다음 이미지</button></p>}

      {paragraphs.length > 0 && <div className="cd-body">{paragraphs.map((text, i) => <p key={i}>{text}</p>)}</div>}
      <SearchEvidence evidence={evidence} />

      {otherRows.length > 0 && <ul className="cd-facts" aria-label="바로 할 수 있는 일">{otherRows.map(renderRow)}</ul>}

      {!isPlace && item.keyInsights && item.keyInsights.length > 0 && <ul className="cd-insights">
        {item.keyInsights.map((insight, i) => <li key={i}>{insight}</li>)}</ul>}

      {isPlace && item.places.length > 0 && <section className="cd-sec" aria-label="장소">
        <h3 className="cd-sec-title">장소</h3>
        <Link href={`/map?capture=${item.id}`} aria-label="지도 보기" className="cd-btn">지도에서 보기</Link>
        {item.places.map((place: PlaceInfo, index) => {
          const topic = buildCaptureReviewTopic(item, index);
          return <div key={index} className="cd-place">
            <p className="cd-place-name"><span className="cd-num">{String(index + 1).padStart(2, '0')}</span>{place.name}</p>
            {(place.address || place.date) && <p className="cd-place-sub">{[place.address, place.date].filter(Boolean).join(' · ')}</p>}
            <p className="cd-chips">{getReviewLinks(place.name, undefined, topic.query).map(link =>
              <a key={link.provider} href={link.webUrl} target="_blank" rel="noopener noreferrer">{link.label}</a>)}</p>
            <div className="cd-embed"><PlaceReviews placeName={place.name} topic={topic} /></div>
          </div>;
        })}
      </section>}

      {!isPlace && item.extractedText && <section className="cd-sec" aria-label="본문 전문">
        <button type="button" className="cd-btn" aria-expanded={showFullText} onClick={() => setShowFullText(!showFullText)}>
          {showFullText ? '전문 접기' : '전문보기'}</button>
        {showFullText && <><pre className="cd-ocr">{item.extractedText}</pre>
          <button type="button" className="cd-small" onClick={() => copy(item.extractedText)}>전문 복사</button></>}
      </section>}

      {!isPlace && <section className="cd-sec" aria-label="관련 내용보기">
        <h3 className="cd-sec-title">관련 내용보기</h3>
        <p className="cd-chips">{item.relatedSearchTerms?.length
          ? item.relatedSearchTerms.map(term => <a key={term} href={`https://www.perplexity.ai/search?q=${encodeURIComponent(term)}`}
              target="_blank" rel="noopener noreferrer">{term}</a>)
          : RELATED_SEARCHES.map(([label, url]) => <a key={label} href={url + encodeURIComponent(item.title)}
              target="_blank" rel="noopener noreferrer">{label}</a>)}</p>
      </section>}

      <div className="cd-embed"><ArchiveSources capture={item} onEnriched={links => setSourceUpdate({ links })} /></div>

      {item.links.some(link => !savedImagePath(link)) && <ul className="cd-links" aria-label="링크">
        {item.links.filter(link => !savedImagePath(link)).map(link =>
          <li key={link}><a href={link} target="_blank" rel="noopener noreferrer">{link}</a></li>)}</ul>}

      <section className="cd-sec" aria-label="남긴 이유와 메모">
        <h3 className="cd-sec-title">남긴 이유</h3>
        <p className="cd-chips">{CAPTURE_REASONS.map(reason => {
          const selected = meta.reasons.includes(reason.id);
          return <button key={reason.id} type="button" aria-pressed={selected} onClick={() => updateMeta({
            ...meta, updatedAt: stamp(),
            reasons: selected ? meta.reasons.filter(id => id !== reason.id) : [...meta.reasons, reason.id as CaptureReasonId],
          })}>{reason.label}</button>;
        })}</p>
        <h3 className="cd-sec-title">다시 볼 때</h3>
        <p className="cd-chips">{CAPTURE_REVISIT_OPTIONS.map(option => <button key={option.id} type="button"
          aria-pressed={meta.revisit === option.id} onClick={() => updateMeta({
            ...meta, updatedAt: stamp(), revisit: option.id as CaptureRevisitContext,
            revisitOn: getRevisitDate(option.id as CaptureRevisitContext, new Date()),
          })}>{option.label}</button>)}</p>
        <label htmlFor={`cd-memo-${item.id}`} className="cd-sec-title">메모</label>
        <textarea id={`cd-memo-${item.id}`} className="cd-memo" maxLength={NOTE_MAX_LENGTH} value={meta.note}
          aria-label={`${item.title} 내 메모`} placeholder="왜 캡처했는지, 다음에 어떻게 쓸지 적어 두세요"
          onChange={event => updateMeta({ ...meta, note: event.target.value, updatedAt: stamp() })} />
        <button type="button" className="cd-pin" aria-pressed={meta.pinnedToTravelPack}
          onClick={() => updateMeta({ ...meta, pinnedToTravelPack: !meta.pinnedToTravelPack, updatedAt: stamp() })}>
          <span>{meta.pinnedToTravelPack ? '여행·예약 묶음 고정됨' : '여행·예약 묶음 고정'}</span></button>
        <button type="button" className="cd-btn" onClick={downloadNote}>참고 메모 내려받기</button>
      </section>

      {item.tags.length > 0 && <p className="cd-tags">{item.tags.map(tag => `#${tag}`).join(' ')}</p>}
    </div>

    {lightbox && lightboxUrl && <div className="cd-lightbox" role="dialog" aria-modal="true" aria-label={`${item.title} 원본 이미지`}>
      <div className="cd-lightbox-head">
        <div><p className="cd-lightbox-title">{item.title}</p>
          <p className="cd-lightbox-note">글자와 예약번호·QR 코드가 잘리지 않는 원본 전체 화면이에요.</p></div>
        <button type="button" ref={lightboxClose} className="cd-btn" onClick={() => setLightbox(false)} aria-label="원본 확대 닫기">닫기</button>
      </div>
      {(canToggleSource || originalPost) && <p className="cd-chips">
        {canToggleSource && <><button type="button" aria-pressed={!showCapture} onClick={() => setShowCapture(false)}>게시물 원본</button>
          <button type="button" aria-pressed={showCapture} onClick={() => setShowCapture(true)}>내 캡처</button></>}
        {originalPost && <a href={originalPost} target="_blank" rel="noopener noreferrer">게시물 열기</a>}
      </p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="cd-lightbox-img" src={imageSrc(lightboxUrl)} alt={`${item.title} 원본 전체`} />
    </div>}
    <p className="cd-toast" role="status">{toast}</p>
  </article>;
}
