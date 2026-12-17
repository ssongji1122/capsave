'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Clipboard, Images, X } from 'lucide-react';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import { ARCHIVE_ADD_FORM } from '../layout/useArchiveCapacity';
import { ArchiveIllustration } from '@/components/captures/ArchiveIllustration';
import { MAX_BATCH_FILES } from '@/lib/constants';
import { WEB_ACCOUNT_PHOTO_LINE } from '@scrave/shared';
import { SELECTED_IMAGE_SIZE_ERROR, UPLOAD_EMPTY_ERROR, UPLOAD_TYPE_ERROR, validateSelectedImageFile } from '@/lib/upload-validation';

const ARCHIVE_FILE_ERRORS: Record<string, string> = {
  [UPLOAD_EMPTY_ERROR]: '빈 파일이에요. 사진을 다시 골라 주세요.',
  [SELECTED_IMAGE_SIZE_ERROR]: '파일이 너무 커요. 크기를 줄인 뒤 다시 추가해 주세요.',
  [UPLOAD_TYPE_ERROR]: '지원하지 않는 형식이에요. JPEG, PNG 또는 WebP 사진을 골라 주세요.',
};
const WARNING_DURATION_MS = 4500;

interface UploadZoneProps {
  onImageSelected: (file: File) => void;
  onMultipleSelected?: (files: File[]) => void;
  multiple?: boolean;
  archive?: boolean;
  /** 파일을 고르기 전에 사진이 어디로 가는지 알려 주는 한 줄입니다. */
  photoNotice?: string;
  blockedReason?: string;
  checkingAccess?: boolean;
}

export function UploadZone({ onImageSelected, onMultipleSelected, multiple = false, archive = false, blockedReason = '', checkingAccess = false, photoNotice = WEB_ACCOUNT_PHOTO_LINE }: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadWarning, setUploadWarning] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    opener.current?.focus();
  }, []);
  const dialog = useModalFocusTrap(menuOpen && !blockedReason, closeMenu);
  const openMenu = useCallback(() => {
    if (blockedReason) {
      setUploadWarning(blockedReason);
      return;
    }
    opener.current = document.activeElement as HTMLElement;
    setMenuOpen(true);
  }, [blockedReason]);

  useEffect(() => {
    if (archive && !checkingAccess && window.location.hash === `#${ARCHIVE_ADD_FORM}`) {
      history.replaceState(history.state, '', window.location.pathname + window.location.search);
      openMenu();
    }
  }, [archive, checkingAccess, openMenu]);

  useEffect(() => {
    if (menuOpen && blockedReason) closeMenu();
  }, [menuOpen, blockedReason, closeMenu]);

  useEffect(() => {
    if (!uploadWarning) return;
    const timer = setTimeout(() => setUploadWarning(''), WARNING_DURATION_MS);
    return () => clearTimeout(timer);
  }, [uploadWarning]);

  const processFiles = useCallback(
    (files: File[]) => {
      if (blockedReason) {
        setUploadWarning(blockedReason);
        return;
      }
      if (archive) setMenuOpen(false);
      const validFiles: File[] = [];
      let firstError = '';

      for (const file of files) {
        const validation = validateSelectedImageFile(file);
        if (validation.valid) {
          validFiles.push(file);
        } else if (!firstError) {
          firstError = archive ? ARCHIVE_FILE_ERRORS[validation.error] ?? validation.error : validation.error;
        }
      }

      setUploadWarning(firstError);

      const images = validFiles;
      if (images.length === 0) return;

      if (multiple && onMultipleSelected && images.length > 1) {
        const limited = images.slice(0, MAX_BATCH_FILES);
        if (images.length > MAX_BATCH_FILES) {
          setUploadWarning(`${images.length}장 중 처음 ${MAX_BATCH_FILES}장을 선택했어요. 나머지는 따로 추가해 주세요.`);
        }
        onMultipleSelected(limited);
      } else {
        onImageSelected(images[0]);
      }
    },
    [onImageSelected, onMultipleSelected, multiple, archive, blockedReason]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const files = Array.from(e.dataTransfer.files);
      processFiles(files);
    },
    [processFiles]
  );

  const handlePaste = useCallback((e: ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItems = items.filter((item) => item.type.startsWith('image/'));
    if (imageItems.length === 0) return;
    // 글을 쓰는 중이거나 다른 창(분석 결과 · 원본 보기)이 열려 있으면 붙여넣기를 가로채지 않습니다.
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target?.closest('input, textarea, [contenteditable="true"]')) return;
    const openModal = document.querySelector('[role="dialog"][aria-modal="true"]');
    if (openModal && openModal !== dialog.current) return;
    e.preventDefault();
    const files = imageItems.map((item) => item.getAsFile()).filter((f): f is File => f !== null);
    processFiles(files);
  }, [processFiles]);

  useEffect(() => {
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handlePaste]);

  useEffect(() => {
    if (!archive) return;
    const dragOver = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      setIsDragging(true);
    };
    const dragLeave = (event: DragEvent) => {
      if (!event.relatedTarget) setIsDragging(false);
    };
    const drop = (event: DragEvent) => {
      setIsDragging(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      processFiles(files);
    };
    window.addEventListener('dragover', dragOver);
    window.addEventListener('dragleave', dragLeave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', dragOver);
      window.removeEventListener('dragleave', dragLeave);
      window.removeEventListener('drop', drop);
    };
  }, [archive, processFiles]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files);
    processFiles(fileArray);
    e.target.value = '';
  };

  const openFilePicker = () => {
    inputRef.current?.click();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    openFilePicker();
  };

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      aria-label="캡처 사진 파일"
      accept="image/jpeg,image/png,image/webp"
      multiple={multiple}
      onChange={handleFileChange}
      className="hidden"
    />
  );
  if (archive) return (
    <>
      <form id={ARCHIVE_ADD_FORM} onSubmit={event => { event.preventDefault(); openMenu(); }} />
      {fileInput}
      {isDragging && <div className="fixed inset-0 z-50 pointer-events-none grid place-items-center bg-surface/90 text-primary">
        {blockedReason || '여기에 사진을 놓아 주세요'}
      </div>}
      {uploadWarning && <p role="alert" className="fixed inset-x-4 bottom-24 z-50 mx-auto w-fit max-w-full rounded-xl border border-accent-border bg-accent-surface p-3 text-sm text-accent-ink">{uploadWarning}</p>}
      {menuOpen && !blockedReason && <div className="fixed inset-0 z-[60] grid place-items-center bg-text-primary/30 p-4" onClick={event => { if (event.target === event.currentTarget) closeMenu(); }}>
        <div ref={dialog} role="dialog" aria-modal="true" aria-label="캡처 추가" className="w-full max-w-sm rounded-3xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">캡처 추가</h2>
            <button type="button" aria-label="캡처 추가 닫기" onClick={closeMenu} className="grid size-11 place-items-center rounded-full"><X aria-hidden="true" /></button>
          </div>
          <button type="button" onClick={() => { closeMenu(); openFilePicker(); }} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-surface-elevated px-4 text-left"><Images aria-hidden="true" />사진 고르기</button>
          <p className="mt-2 px-1 text-xs leading-5 text-text-tertiary">{photoNotice}</p>
          <a href="/import" className="mt-2 flex min-h-11 items-center gap-2 rounded-xl px-4 text-primary"><Clipboard aria-hidden="true" />정리한 캡처 가져오기</a>
        </div>
      </div>}
    </>
  );

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="스크린샷 업로드"
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      onClick={openFilePicker}
      onKeyDown={handleKeyDown}
      className={`
        group relative overflow-hidden rounded-3xl border border-dashed p-6 text-center cursor-pointer transition-all sm:p-8
        focus:outline-none focus:ring-2 focus:ring-primary/50
        ${isDragging
          ? 'border-primary bg-primary-surface scale-[1.01]'
          : 'border-border bg-background/40 hover:border-primary/50 hover:bg-surface-elevated'
        }
      `}
    >
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary-border bg-primary-surface text-primary transition-transform group-hover:scale-105">
        <ArchiveIllustration kind="add" size={54} />
      </div>
      <p className="text-lg font-bold text-text-primary">스크린샷 추가</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-text-secondary">
        SNS, 지도, 블로그 캡처를 선택하면 장소와 텍스트로 정리합니다.
      </p>
      <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-text-tertiary">{photoNotice}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-text-tertiary">
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5">
          <Images size={13} aria-hidden="true" />
          {multiple ? `최대 ${MAX_BATCH_FILES}장` : '이미지 1장'}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5">
          <Clipboard size={13} aria-hidden="true" />
          붙여넣기 지원
        </span>
      </div>
      {uploadWarning && (
        <p className="text-warning text-sm mt-4 font-medium">{uploadWarning}</p>
      )}
      {fileInput}
    </div>
  );
}
