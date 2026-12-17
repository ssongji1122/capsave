import {
  canonicalInstagramPost,
  mapRowToCapture,
  safeArchiveUrl,
  savedImagePath,
  type AnalysisResult,
  type CaptureItem,
} from '@scrave/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicPost } from './public-post';
import { filterCapturesByArchiveQuery } from './archive-search';
import { postAnalysis, readSingleAnalysis } from './analysis-response';
import { prepareSingleAnalysisImage, singleAnalysisError } from './single-analysis-request';

export type Draft = {
  note?: string;
  url?: string;
  topic?: string;
  title?: string;
  quote?: boolean;
  file?: File;
};
const TITLE_LIMIT = 56;
export const QUOTE_TAG = '내 문장';

function linkTitle(raw: string) {
  const url = new URL(raw);
  const host = url.hostname.replace(/^www\./, '');
  const key =
    url.searchParams.get('v') || url.searchParams.get('id') || url.pathname.split('/').filter(Boolean).pop();
  if (!key) return host;
  let label = key;
  try {
    label = decodeURIComponent(key);
  } catch {
    /* Preserve a malformed path as typed. */
  }
  return (host === 'instagram.com' ? 'Instagram' : host) + ' · ' + label.slice(0, TITLE_LIMIT);
}
export function draftResult(input: Draft, observed?: AnalysisResult): AnalysisResult {
  const text = input.note?.trim() || '';
  const url = input.url?.trim() || (/^https?:\/\/\S+$/i.test(text) ? text : '');
  if (url && !safeArchiveUrl(url)) throw Error('올바른 웹 주소를 입력해 주세요.');
  if (!text && !url && !input.file) throw Error('사진, 글 또는 링크를 넣어 주세요.');
  if (input.quote && (input.file || url || !text)) throw Error('문장으로 남길 때는 글만 넣어 주세요.');
  const note = url === text ? '' : text;
  const extracted = (note.match(/https?:\/\/[^\s<>]+/gi) || []).map((s) => s.replace(/[.,)]+$/, ''));
  const links = [
    ...new Set([url, ...extracted, ...(observed?.links ?? [])].filter((v) => v && safeArchiveUrl(v))),
  ];
  const topic = input.topic?.trim();
  const tags = [
    ...new Set(
      [
        topic,
        ...(input.quote ? [QUOTE_TAG] : []),
        ...Array.from(note.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu), (m) => m[1]),
        ...(observed?.tags ?? []),
      ].filter((s): s is string => !!s),
    ),
  ];
  const host = links[0] ? new URL(links[0]).hostname : '';
  const source = /(^|\.)instagram\.com$/.test(host)
    ? 'instagram'
    : /(^|\.)(youtube\.com|youtu\.be)$/.test(host)
      ? 'youtube'
      : /(^|\.)naver\.(com|me)$/.test(host)
        ? 'naver'
        : 'other';
  return {
    category: 'text',
    confidence: 1,
    sourceAccountId: null,
    source,
    places: [],
    extractedText: '',
    ...observed,
    title:
      input.title?.trim() ||
      observed?.title ||
      (url ? linkTitle(url) : note.split('\n')[0].slice(0, TITLE_LIMIT) || input.file!.name),
    summary: [note, observed?.summary].filter(Boolean).join('\n\n'),
    links,
    tags,
  };
}
const sourceNames: Record<string, string> = {
  instagram: '인스타그램',
  threads: '스레드',
  youtube: '유튜브',
  naver: '네이버',
  google: '구글',
};

export function searchJournal(item: CaptureItem, query: string) {
  const source = [item.source, sourceNames[item.source], item.sourceAccountId];
  for (const link of item.links) {
    const post = publicPost(link);
    if (post) source.push(sourceNames[post.source]);
  }
  return (
    filterCapturesByArchiveQuery([{ ...item, source: source.join(' ') }], query)
      .length > 0
  );
}
export const sourceLink = (item: CaptureItem) =>
  item.links.find(
    (l) =>
      safeArchiveUrl(l) &&
      !savedImagePath(l) &&
      !/^https:\/\/(map\.naver\.com\/p\/search|www\.google\.com\/maps\/search)/.test(l),
  );
export async function analyzeDraft(
  input: Draft,
  request = postAnalysis,
  enabled = true,
  metadataOnly = false,
) {
  const original = draftResult(input);
  if (!enabled && !metadataOnly) return { result: original, file: input.file, notice: '' };
  const url = original.links[0];
  if (input.file && enabled && !metadataOnly) {
    const image = await prepareSingleAnalysisImage(input.file);
    const response = await request('/api/analyze', JSON.stringify({ image }));
    if (!response.ok) throw Error(await singleAnalysisError(response));
    const analysis = readSingleAnalysis(await response.json());
    return { result: draftResult(input, analysis), file: input.file, notice: '' };
  }
  if (
    url &&
    ((metadataOnly && publicPost(url)) ||
      canonicalInstagramPost(url) ||
      /^https:\/\/(www\.)?threads\.(net|com)\//i.test(url))
  ) {
    try {
      const response = await request(
        '/api/analyze-link',
        JSON.stringify({ url, ...(metadataOnly && { metadataOnly: true, skipCover: !!input.file }) }),
      );
      if (!response.ok) throw Error();
      const { result, cover } = await response.json();
      const analysis = readSingleAnalysis(result);
      const file =
        input.file ??
        (cover
          ? new File([Uint8Array.from(atob(cover), (c) => c.charCodeAt(0))], 'cover.jpg', {
              type: 'image/jpeg',
            })
          : undefined);
      return { result: draftResult(input, analysis), file, notice: '' };
    } catch {
      return {
        result: original,
        file: input.file,
        notice: '게시물을 읽지 못해 원문 주소와 입력한 내용만 저장했어요.',
      };
    }
  }
  return { result: original, file: input.file, notice: '' };
}

export type JournalPatch = Pick<CaptureItem, 'title' | 'summary'> &
  Partial<Pick<CaptureItem, 'tags' | 'links' | 'imageUrl'>>;
export const primaryTopic = (item: CaptureItem) => item.tags.find((tag) => tag !== QUOTE_TAG) || '';

export function journalPatch(item: CaptureItem, draft: Draft, append: boolean): JournalPatch {
  const raw = draft.note?.trim() || '';
  const note = append && !draft.url && /^https?:\/\/\S+$/.test(raw) ? '' : raw;
  const original = item.summary || '';
  const summary = append
    ? [original, note && !original.split('\n\n').includes(note) ? note : ''].filter(Boolean).join('\n\n')
    : note;
  const title = append ? item.title : draft.title?.trim() || '';
  const patch: JournalPatch = { title, summary };
  const previous = primaryTopic(item);
  const topic = draft.topic?.trim() || '';
  if (topic !== previous && (!append || topic)) {
    patch.tags = [
      ...new Set([topic, ...item.tags.filter((tag) => append || tag !== previous)].filter(Boolean)),
    ];
  }
  if (append) {
    const links = draftResult(draft).links.filter((link) => !item.links.includes(link));
    if (links.length) patch.links = [...item.links, ...links];
  }
  return patch;
}

export async function updateJournalEntry(
  client: SupabaseClient,
  userId: string,
  id: number,
  patch: JournalPatch,
) {
  const title = patch.title.trim();
  if (!title || !userId) throw Error('제목과 로그인 상태를 확인해 주세요.');
  const { data, error } = await client
    .from('captures')
    .update({
      title,
      summary: patch.summary.trim(),
      ...(patch.tags && { tags: patch.tags }),
      ...(patch.links && { links: patch.links }),
      ...(patch.imageUrl && { image_url: patch.imageUrl }),
    })
    .eq('user_id', userId)
    .eq('id', id)
    .is('deleted_at', null)
    .select()
    .single();
  if (error || !data) throw Error('수정하지 못했어요. 기록을 다시 열어 주세요.');
  return mapRowToCapture(data);
}

const subjects = { places: '장소', questions: '읽을거리', shopping: '물건·인테리어', travel: '여행·예약' };
export const number = (n: number) => String(n).padStart(2, '0');
export type JournalItem = {
  id: string;
  section: keyof typeof subjects;
  title: string;
  note: string;
  createdAt: string;
  src?: string;
  keywords?: string;
  photo?: boolean;
  url?: string;
  capture?: CaptureItem;
};
export function toRow(item: JournalItem) {
  const c = item.capture;
  const date = new Date(item.createdAt);
  const day = [date.getFullYear(), number(date.getMonth() + 1), number(date.getDate())].join('-');
  const quote = !!c?.tags.includes(QUOTE_TAG);
  const topic = c?.tags.find((t) => t !== QUOTE_TAG) || subjects[item.section];
  const source =
    c?.sourceAccountId || (c?.source && c.source !== 'other' ? c.source : item.src ? '내 사진' : '내 메모');
  return {
    ...item,
    day,
    topic,
    source,
    text: item.note || c?.summary || c?.extractedText || '',
    quote,
    photo: item.src,
  };
}
export type Row = ReturnType<typeof toRow>;
export const domain = (r: Row) => (r.url ? new URL(r.url).hostname.replace(/^www\./, '') : r.source);
