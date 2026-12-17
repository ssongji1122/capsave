import sharp from 'sharp';
import { type AnalysisResult } from '@scrave/shared';
import { MAX_UPLOAD_SIZE } from './constants';
import { inspectInstagramOriginal, readBoundedResponse, trustedInstagramImage } from './instagram-original';
import { inspectThreadsOriginal } from './threads-original';
import type { publicPost } from './public-post';

type Post = NonNullable<ReturnType<typeof publicPost>>;
const MAX_HTML_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const COVER_WIDTH = 720;
const TITLE_LENGTH = 56;
const MAX_PIXELS = 32_000_000;
const {
  parse,
}: {
  parse(html: string): {
    querySelector(selector: string): { getAttribute(name: string): string | undefined } | null;
  };
} = require('next/dist/compiled/node-html-parser');

async function readPage(url: string) {
  const page = await fetch(url, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const doc = parse(new TextDecoder().decode(await readBoundedResponse(page, MAX_HTML_BYTES)));
  const field = (key: string) =>
    doc.querySelector(`meta[property="og:${key}"]`)?.getAttribute('content')?.trim() || '';
  return {
    title: field('title'),
    caption: field('description'),
    author: '',
    images: [{ url: field('image') }],
  };
}
async function coverOf(post: Post, raw: string) {
  if (!raw) return null;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const allowed =
    post.source === 'youtube'
      ? ['i.ytimg.com', 'img.youtube.com'].includes(url.hostname)
      : post.source === 'naver'
        ? [
            'blogthumb.pstatic.net',
            'postfiles.pstatic.net',
            'blogfiles.pstatic.net',
            'mblogthumb-phinf.pstatic.net',
          ].includes(url.hostname)
        : trustedInstagramImage(raw);
  if (!allowed) return null;
  const image = await fetch(url.href, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
  const bytes = await readBoundedResponse(image, MAX_UPLOAD_SIZE);
  const original = sharp(bytes, { limitInputPixels: MAX_PIXELS });
  const { format } = await original.metadata();
  if (!format || !['jpeg', 'png', 'webp'].includes(format)) return null;
  return (
    await original
      .rotate()
      .resize({ width: COVER_WIDTH, height: COVER_WIDTH, fit: 'inside', withoutEnlargement: true })
      .jpeg()
      .toBuffer()
  ).toString('base64');
}

export async function publicPostPreview(post: Post, skipCover: boolean) {
  const data =
    post.source === 'instagram'
      ? await inspectInstagramOriginal(post.url)
      : post.source === 'threads'
        ? await inspectThreadsOriginal(post.url)
        : await readPage(post.url);
  const cover = skipCover ? null : await coverOf(post, data.images[0]?.url).catch(() => null);
  const caption = data.caption.trim();
  const title =
    ('title' in data && typeof data.title === 'string' && data.title) ||
    caption.split('\n')[0].slice(0, TITLE_LENGTH);
  if (!title && !cover) return null;
  const result: AnalysisResult = {
    title: title || data.author || new URL(post.url).hostname,
    summary: caption,
    source: post.source,
    sourceAccountId: data.author ? '@' + data.author : null,
    category: 'text',
    links: [],
    places: [],
    tags: [],
    extractedText: '',
    confidence: 1,
  };
  return { result, cover };
}
