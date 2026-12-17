'use client';
import React, { useState, useEffect, useRef } from 'react';
import {
  digestHex,
  findDuplicate,
  type Duplicate,
  buildArchiveLinks,
  type CaptureItem,
  type AnalysisResult,
} from '@scrave/shared';
import { ArrowUpRight, Check } from 'lucide-react';
import { draftResult, analyzeDraft, sourceLink } from '@/lib/journal-entry';
import { saveSingleCaptureFile } from '@/lib/single-capture-flow';
import { uploadCaptureFile } from '@/lib/capture-upload';
import { MAX_UPLOAD_SIZE } from '@/lib/constants';

type Props = {
  trash?: () => void;
  topics: string[];
  existing?: CaptureItem[];
  item?: CaptureItem;
  photo?: string;
  save?: (result: AnalysisResult, imageUrl: string, enrich?: boolean) => Promise<CaptureItem>;
  edit?: (id: number, patch: { title: string; summary: string }) => Promise<CaptureItem>;
  remove?: (id: number) => Promise<boolean>;
  onSaved: (item: CaptureItem | undefined, message: string) => void;
  onDetail: () => void;
};
export function JournalCompose({
  trash,
  topics,
  existing = [],
  item,
  photo,
  save,
  edit,
  remove,
  onSaved,
  onDetail,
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
      lock.current = false;
      wait(false);
    }
  }
  async function submit(data: FormData) {
    const get = (key: string) => String(data.get(key) || '').trim();
    const title = get('title'),
      note = get('note');
    if (item && edit) {
      const changed = await edit(item.id, { title, summary: note });
      change('read');
      onSaved(changed, '수정했어요.');
      return;
    }
    if (!save) throw Error('저장하려면 로그인해 주세요.');
    if (file && file.size > MAX_UPLOAD_SIZE) throw Error('5MB 이하의 사진을 골라 주세요.');
    const draft = { file, title, note, topic: get('topic'), quote: data.has('quote'), url: get('url') };
    const digest =
      file && globalThis.crypto?.subtle
        ? digestHex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))
        : undefined;
    const match = findDuplicate(existing, draftResult(draft), digest);
    if (match && (match.item.id !== duplicate?.item.id || match.kind !== duplicate.kind)) {
      warn(match);
      return;
    }
    const prepared = await analyzeDraft(draft, undefined, analyze);
    const image = prepared.file;
    let written: CaptureItem | undefined;
    if (image) {
      await saveSingleCaptureFile({
        file: image,
        imageUrl: '',
        isGuest: false,
        result: prepared.result,
        uploadFile: (selected) => uploadCaptureFile(selected, digest),
        onSave: async (result, path) => {
          written = await save(result, path, analyze);
        },
        deleteUploadedFile: (path) =>
          fetch('/api/upload', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths: [path] }),
          }),
      });
    } else written = await save(prepared.result, '');
    onSaved(written, prepared.notice || '내 기록에 저장했어요.');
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
        <p>{item.summary}</p>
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
        <button className="related" onClick={onDetail}>
          출처와 관련 정보 보기 <ArrowUpRight size={16} />
        </button>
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
        <span>내 기록</span>
      </div>
      <fieldset disabled={busy}>
        {!item && (
          <div className="photoChoice">
            {preview && <img src={preview} alt="선택한 사진" />}
            <label>
              {!file && (
                <span className="photoPrint" aria-hidden="true">
                  <span />
                </span>
              )}
              <span className="photoText">
                <span>{file?.name || '사진 한 장 고르기'}</span>
                <small>{file ? '다른 사진으로 바꾸기' : '사진 또는 스크린샷 · 최대 5MB'}</small>
              </span>
              <ArrowUpRight aria-hidden size={18} />
              <input
                aria-label="사진이나 스크린샷"
                type="file"
                key={file?.name || 'no-file'}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </label>
            {file && (
              <button
                type="button"
                onClick={() => {
                  pick(undefined);
                  warn(undefined);
                }}
              >
                빼기
              </button>
            )}
          </div>
        )}
        <label>
          글이나 메모
          <textarea
            name="note"
            defaultValue={item?.summary}
            rows={3}
            placeholder="다시 보고 싶은 이유를 적어 보세요."
          />
        </label>
        {!item && (
          <>
            <label className="checkbox">
              <input type="checkbox" name="quote" />
              문장 모음에 넣기
            </label>
            <label>
              원문 링크
              <input name="url" type="url" placeholder="https://" />
            </label>
          </>
        )}
        <label>
          제목
          <input
            name="title"
            defaultValue={item?.title}
            required={!!item}
            placeholder="비워 두면 내용에서 가져와요."
          />
        </label>
        {!item && (
          <>
            <label>
              주제
              <input name="topic" list="book-topics" placeholder="예를 들어 여행, 집과 가구" />
            </label>
            <datalist id="book-topics">
              {topics.map((topic) => (
                <option key={topic} value={topic} />
              ))}
            </datalist>
            {previewOnly ? (
              <small>미리보기에서는 분석 없이 사진과 메모를 내 계정에 저장해요.</small>
            ) : (
              <label className="checkbox">
                <input type="checkbox" checked={analyze} onChange={(e) => request(e.target.checked)} />
                사진·인스타그램·스레드 내용 분석
              </label>
            )}
            {analyze && <small>분석할 사진이나 공개 게시물은 Google Gemini로 보내요.</small>}
          </>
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
            <button type="button" onClick={() => onSaved(duplicate.item, '기존 기록을 열었어요.')}>
              기존 기록 열기 <ArrowUpRight size={16} />
            </button>
          </div>
        )}
        <button type="submit">
          {busy ? '저장 중…' : item ? '수정 저장' : duplicate ? '따로 저장' : '저장하기'}{' '}
          <Check size={16} />
        </button>
        {item && (
          <button type="button" onClick={() => change('read')}>
            취소
          </button>
        )}
      </fieldset>
    </form>
  );
}
