'use client';
import React, { useState, useEffect, useRef } from 'react';
import {
  AI_DATA_USE_NOTICE,
  findDuplicate,
  classifyArchiveCapture,
  ARCHIVE_SECTIONS,
  FREE_PLAN_FULL_LINE,
  type Duplicate,
  buildArchiveLinks,
  isEventEnded,
  type CaptureItem,
  type AnalysisResult,
} from '@scrave/shared';
import { ArrowUpRight, Check, ChevronDown, ImagePlus, Link2, Tag } from 'lucide-react';
import {
  draftResult,
  analyzeDraft,
  sourceLink,
  journalPatch,
  primaryTopic,
  type JournalPatch,
} from '@/lib/journal-entry';
import { photoDigest, reviewPhotos, writePhoto, type PickedPhoto } from '@/lib/journal-photos';
import { createPhotoReader } from '@/lib/photo-reader';
import { applyReading } from '@/lib/journal-ocr';
import { publicPost } from '@/lib/public-post';
import { MAX_BATCH_FILES } from '@/lib/constants';
import { JournalPhotoGrid } from './JournalPhotoGrid';
import { CapturePlaces } from './CapturePlaces';

type Props = {
  trash?: () => void;
  topics: string[];
  remaining?: number;
  blockedReason?: string;
  existing?: CaptureItem[];
  item?: CaptureItem;
  photo?: string;
  save?: (result: AnalysisResult, imageUrl: string, enrich?: boolean) => Promise<CaptureItem>;
  edit?: (id: number, patch: JournalPatch) => Promise<CaptureItem>;
  remove?: (id: number) => Promise<boolean>;
  onSaved: (item: CaptureItem | undefined, message: string) => void;
  sectionLink?: { label: string; open: () => void };
  onDetail?: () => void;
  onInspect?: (id: number) => void;
  onResume?: () => void;
};
export function JournalCompose({
  trash,
  topics,
  remaining,
  blockedReason,
  existing = [],
  item,
  photo,
  save,
  edit,
  remove,
  onSaved,
  sectionLink,
  onDetail,
  onInspect,
  onResume,
}: Props) {
  const previewOnly = process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview';
  const [mode, change] = useState<'edit' | 'read' | 'trash'>(item ? 'read' : 'edit');
  const [file, pick] = useState<File>(),
    [preview, show] = useState('');
  const [busy, wait] = useState(false),
    [error, report] = useState(''),
    [analyze, request] = useState(!previewOnly);
  const [duplicate, warn] = useState<Duplicate<CaptureItem>>();
  const choice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (duplicate) choice.current?.scrollIntoView?.({ block: 'center' });
  }, [duplicate]);
  const lock = useRef(false);
  const reader = useRef<ReturnType<typeof createPhotoReader> | undefined>(undefined);
  const [readText, setReadText] = useState(true);
  const local = previewOnly && !item && readText;
  async function readPhoto(original: AnalysisResult, selected: File) {
    if (!local) return original;
    reader.current ??= createPhotoReader();
    try {
      return applyReading(original, await reader.current.read(selected), selected);
    } catch {
      return original;
    }
  }
  useEffect(() => {
    if (!file) {
      show('');
      return;
    }
    const url = URL.createObjectURL(file);
    show(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    report('');
    try {
      await task();
    } catch (e) {
      report(
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : '저장하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.',
      );
    } finally {
      reader.current?.close();
      reader.current = undefined;
      setProgress('');
      lock.current = false;
      wait(false);
    }
  }
  const [batch, setBatch] = useState<PickedPhoto[]>([]);
  const [link, setLink] = useState('');
  const [memo, setMemo] = useState('');
  const [canAppend, allowAppend] = useState(false);
  const [progress, setProgress] = useState('');
  const chosen = batch.filter((p) => p.selected && !p.saved);
  const finished = batch.filter((p) => p.saved).length;
  const failed = batch.some((p) => p.failed);
  const multi = batch.length > 0;
  const capacityNotice = item
    ? ''
    : remaining === 0
      ? FREE_PLAN_FULL_LINE
      : blockedReason ||
        (multi && remaining !== undefined && chosen.length > remaining
          ? '지금은 ' + remaining + '장까지 더 저장할 수 있어요. 사진을 다시 골라 주세요.'
          : '');
  async function choose(files: File[]) {
    if (!files.length) return;
    if (files.length === 1) {
      setBatch([]);
      pick(files[0]);
      warn(undefined);
      report('');
      return;
    }
    await run(async () => {
      const reviewed = await reviewPhotos(files, existing);
      setBatch(reviewed);
      pick(undefined);
      warn(undefined);
    });
  }
  async function submit(data: FormData, append = false) {
    if (capacityNotice && !append) return;
    const get = (key: string) => String(data.get(key) || '').trim();
    const draft = {
      file,
      title: get('title'),
      note: get('note'),
      topic: get('topic'),
      quote: data.has('quote'),
      url: get('url'),
    };
    if (multi && save) {
      if (!chosen.length) return;
      const queue = batch.slice();
      let total = finished;
      let unread = 0;
      try {
        for (const [i, p] of queue.entries()) {
          if (!p.selected || p.saved) continue;
          const position = `${total + 1} / ${finished + chosen.length}장`;
          setProgress(position + (local ? ' · 글 읽는 중…' : ' 저장 중…'));
          try {
            const original = draftResult({ ...draft, file: p.file, quote: false });
            const result = await readPhoto(original, p.file);
            setProgress(position + ' 저장 중…');
            await writePhoto(p.file, p.digest, (path) => save(result, path, false));
            if (local && result === original) unread++;
            total++;
            queue[i] = { ...p, selected: false, saved: true, failed: false };
          } catch {
            queue[i] = { ...p, failed: true };
          }
          setBatch(queue.slice());
        }
      } finally {
        setProgress('');
      }
      if (queue.some((p) => p.failed && p.selected))
        throw Error(`${total}장 저장했어요. 저장하지 못한 사진을 다시 시도해 주세요.`);
      onSaved(
        undefined,
        `사진 ${total}장을 저장했어요.` + (unread ? ` ${unread}장에서는 글을 읽지 못했어요.` : ''),
      );
      return;
    }
    const digest = file ? await photoDigest(file) : undefined;
    const target = append ? duplicate?.item : item;
    if (target && edit) {
      const patch = journalPatch(target, draft, append);
      const attach = file && !target.imageUrl ? file : undefined;
      const changed = attach
        ? await writePhoto(attach, digest, (path) => edit(target.id, { ...patch, imageUrl: path }))
        : await edit(target.id, patch);
      pick(undefined);
      change('read');
      onSaved(changed, append ? '기존 기록에 덧붙였어요.' : '수정했어요.');
      return;
    }
    if (!save) throw Error('저장하려면 로그인해 주세요.');
    const match = findDuplicate(existing, draftResult(draft), digest);
    if (match && (match.item.id !== duplicate?.item.id || match.kind !== duplicate.kind)) {
      const patch = journalPatch(match.item, draft, true);
      allowAppend(
        !!(
          patch.summary !== match.item.summary ||
          patch.tags ||
          patch.links ||
          (file && !match.item.imageUrl)
        ),
      );
      warn(match);
      return;
    }
    const prepared = await analyzeDraft(draft, undefined, analyze, data.has('metadata'));
    const image = prepared.file;
    let result = prepared.result;
    let notice = prepared.notice;
    if (file && local) {
      setProgress('사진 속 글을 읽고 있어요…');
      result = await readPhoto(prepared.result, file);
      const section = ARCHIVE_SECTIONS.find((s) => s.id === classifyArchiveCapture(result));
      const message =
        result === prepared.result
          ? '글을 읽지 못해 사진을 그대로 저장했어요.'
          : `사진 속 글을 읽고 ‘${section?.label}’에 모았어요.`;
      notice = [notice, message].filter(Boolean).join(' ');
      setProgress('저장 중…');
    }
    const written = image
      ? await writePhoto(image, digest, (path) => save(result, path, analyze))
      : await save(result, '');
    onSaved(written, notice || '내 기록에 저장했어요.');
  }

  const feedback = error && <p role="alert">{error}</p>;
  if (item && mode === 'trash')
    return (
      <div className="empty">
        <p>‘{item.title}’을 삭제할까요?</p>
        <p>
          {trash
            ? '이 브라우저에서만 숨겨요. 휴지통에서 복구하거나 계정에서 완전히 삭제할 수 있어요.'
            : '삭제를 확정하면 복구할 수 없어요.'}
        </p>
        <button
          disabled={busy}
          onClick={() => {
            report('');
            change('read');
          }}
        >
          복구
        </button>
        {trash ? (
          <button onClick={trash}>이 기기 휴지통으로 이동</button>
        ) : (
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                if (!(await remove?.(item.id))) throw Error('삭제하지 못했어요. 다시 시도해 주세요.');
                onSaved(undefined, '기록을 삭제했어요.');
              })
            }
          >
            삭제 확정
          </button>
        )}
        {feedback}
      </div>
    );
  if (item && mode === 'read') {
    const original = sourceLink(item);
    const actions = buildArchiveLinks(item).filter((l) => ['map', 'shopping'].includes(l.kind));
    return (
      <article className="bookDetail">
        <section className="detailLine">
          <small>
            {item.tags.join(' · ') ||
              (item.source === 'other' ? (photo ? '내 사진' : '내 메모') : item.source)}
          </small>
          <small>{new Date(item.createdAt).toLocaleDateString('ko-KR')}</small>
        </section>
        <h2>{item.title}</h2>
        {photo && <img src={photo} alt={item.title} />}
        {original && (
          <a href={original} rel="noopener noreferrer" target="_blank">
            원문 열기 · {new URL(original).hostname}
            <ArrowUpRight size={16} />
          </a>
        )}
        {isEventEnded(item, new Date()) && <small>기간이 끝난 행사예요</small>}
        <p>{item.summary}</p>
        {item.places.length > 0 && <CapturePlaces item={item} />}
        {item.extractedText && item.extractedText !== item.summary && (
          <details>
            <summary>추출한 글</summary>
            <p>{item.extractedText}</p>
          </details>
        )}
        {actions.map((l) => (
          <a key={l.url} href={l.url} target="_blank" rel="noreferrer noopener">
            {l.label}
            <ArrowUpRight size={16} />
          </a>
        ))}
        {sectionLink && (
          <button className="related" onClick={sectionLink.open}>
            {sectionLink.label} 모아보기 <ArrowUpRight size={16} />
          </button>
        )}
        {onDetail && (
          <button className="related" onClick={onDetail}>
            출처와 관련 정보 보기 <ArrowUpRight size={16} />
          </button>
        )}
        {onResume && (
          <button className="related" onClick={onResume}>
            작성으로 돌아가기
          </button>
        )}
        <div className="detailLine">
          {edit && item.id > 0 && <button onClick={() => change('edit')}>수정</button>}
          {remove && <button onClick={() => change('trash')}>삭제</button>}
        </div>
      </article>
    );
  }
  return (
    <form
      className="bookForm"
      onChange={() => warn(undefined)}
      onKeyDown={(e) => {
        if (duplicate && e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        void run(() => submit(data));
      }}
    >
      <div className="title">
        <h1>{item ? 'Edit' : 'Save'}</h1>
        {item && <span>내 기록</span>}
      </div>
      <fieldset disabled={busy}>
        <textarea
          aria-label="글이나 메모"
          name="note"
          defaultValue={item?.summary}
          rows={item ? 5 : 2}
          onChange={(e) => setMemo(e.target.value)}
          placeholder={item ? '한마디 더 남기기' : '링크나 짧은 메모를 남겨도 좋아요'}
        />
        {item && photo && (
          <div className="photoChoice">
            <img src={photo} alt={item.title} />
            <small>기존 사진을 유지해요.</small>
          </div>
        )}
        {!item?.imageUrl && (
          <div className="photoChoice" data-picked={!!file || multi || undefined}>
            {preview && <img src={preview} alt="선택한 사진" />}
            <label>
              {!file && <ImagePlus size={17} aria-hidden="true" />}
              <span className="photoText">
                <span>{multi ? '사진 ' + batch.length + '장' : file?.name || '사진 고르기'}</span>
                <small>
                  {file || multi
                    ? '다시 고르기'
                    : item
                      ? '사진 한 장 · 최대 5MB'
                      : `최대 ${MAX_BATCH_FILES}장 · 한 장에 5MB까지`}
                </small>
              </span>
              <ArrowUpRight aria-hidden size={18} />
              <input
                aria-label="사진이나 스크린샷"
                aria-describedby={item ? undefined : 'photo-privacy'}
                type="file"
                key={file?.name || 'no-file'}
                accept="image/jpeg,image/png,image/webp"
                multiple={!item}
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = '';
                  void choose(files);
                }}
              />
            </label>
            {(file || multi) && (
              <button
                type="button"
                onClick={() => {
                  setBatch([]);
                  pick(undefined);
                  warn(undefined);
                }}
              >
                빼기
              </button>
            )}
          </div>
        )}
        {item && !item.imageUrl && <small>고른 사진만 내 계정에 저장해요.</small>}
        {multi && <JournalPhotoGrid photos={batch} change={setBatch} />}
        {!item && (
          <details className="journalExtras">
            <summary>
              <Link2 size={17} /> {link.trim() ? '원문 링크' : '링크'} <ChevronDown size={16} />
            </summary>
            <input
              name="url"
              type="url"
              aria-label="원문 링크"
              placeholder="링크 붙여넣기"
              onChange={(e) => setLink(e.target.value)}
            />
          </details>
        )}
        {previewOnly && !item && !multi && publicPost(link.trim() || memo.trim()) && (
          <label className="checkbox">
            <input type="checkbox" name="metadata" defaultChecked />
            {file ? '공개 글 가져오기' : '공개 글과 대표 사진 가져오기'}
          </label>
        )}
        <details className="journalExtras" open={!!item}>
          <summary>
            <Tag size={16} /> {item ? '제목과 주제' : '제목과 주제 더하기'} <ChevronDown size={16} />
          </summary>
          <label>
            제목
            <input
              name="title"
              defaultValue={item?.title}
              required={!!item}
              placeholder="비워 두면 알아서 정해요"
            />
          </label>
          <label>
            주제
            <input
              name="topic"
              defaultValue={item ? primaryTopic(item) : undefined}
              list="book-topics"
              placeholder="따로 모으고 싶을 때만 적어요"
            />
          </label>
          <datalist id="book-topics">
            {topics.map((topic) => (
              <option key={topic} value={topic} />
            ))}
          </datalist>
          {!item && !multi && !file && (
            <label className="checkbox">
              <input type="checkbox" name="quote" />
              문장 모음에 넣기
            </label>
          )}
        </details>
        {!item && (
          <small id="photo-privacy">
            {local
              ? '저장할 때 이 기기에서 사진 속 글을 읽고 주제별로 모아요. 사진과 읽은 글은 내 계정에 저장해요.'
              : previewOnly || multi
                ? '사진 속 글을 읽지 않고 고른 사진과 메모를 내 계정에 저장해요.'
                : analyze
                  ? `고른 사진만 내 계정에 저장해요. 분석할 사진이나 공개 게시물은 Google Gemini로 보내요. ${AI_DATA_USE_NOTICE}`
                  : '고른 사진만 내 계정에 저장해요. 내용은 분석하지 않아요.'}
          </small>
        )}
        {!item && previewOnly && (file || multi) && (
          <label className="checkbox">
            <input type="checkbox" checked={readText} onChange={(e) => setReadText(e.target.checked)} />
            사진 속 글 자동으로 읽기
          </label>
        )}
        {!item && !previewOnly && !multi && (
          <label className="checkbox">
            <input type="checkbox" checked={analyze} onChange={(e) => request(e.target.checked)} />
            사진·인스타그램·스레드 내용 분석
          </label>
        )}
        {feedback}
        {duplicate && (
          <div className="duplicate" role="alert" ref={choice}>
            <p>
              {duplicate.kind === 'photo'
                ? '같은 사진이 있어요.'
                : duplicate.kind === 'link'
                  ? '같은 링크가 있어요.'
                  : '같은 내용의 글이 있어요.'}
            </p>
            <strong>{duplicate.item.title}</strong>
            <small>{new Date(duplicate.item.createdAt).toLocaleDateString('ko-KR')}</small>
            <button
              type="button"
              onClick={() =>
                onInspect ? onInspect(duplicate.item.id) : onSaved(duplicate.item, '기존 기록을 열었어요.')
              }
            >
              기존 기록 열기 <ArrowUpRight size={16} />
            </button>
            {canAppend && edit && (!file || !duplicate.item.imageUrl || duplicate.kind === 'photo') && (
              <button
                type="button"
                onClick={(e) => {
                  const form = e.currentTarget.form;
                  if (form) {
                    const data = new FormData(form);
                    void run(() => submit(data, true));
                  }
                }}
              >
                기존 기록에 덧붙이기
              </button>
            )}
            {file && duplicate.item.imageUrl && duplicate.kind !== 'photo' && (
              <small>원래 사진을 유지하려면 새 사진을 빼고 메모를 덧붙이거나 따로 저장해 주세요.</small>
            )}
          </div>
        )}
        {capacityNotice && <p role="status">{capacityNotice}</p>}
        <button type="submit" aria-live="polite" disabled={!!capacityNotice || (multi && !chosen.length)}>
          {busy
            ? progress || '저장 중…'
            : multi
              ? chosen.length + (failed ? '장 다시 저장하기' : '장 저장하기')
              : item
                ? '수정 저장'
                : duplicate
                  ? '따로 저장'
                  : '저장하기'}{' '}
          <Check size={16} />
        </button>
        {item && (
          <button
            type="button"
            onClick={() => {
              pick(undefined);
              report('');
              change('read');
            }}
          >
            취소
          </button>
        )}
      </fieldset>
    </form>
  );
}
