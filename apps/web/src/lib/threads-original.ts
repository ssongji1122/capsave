import { readBoundedResponse } from './instagram-original';

const THREADS_HOSTS = new Set(['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com']);
const POST_PATH = /^\/@([\w.]+)\/post\/([\w-]+)\/?$/;
const MAX_HTML_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

// Next bundles this server-side HTML parser, including HTML entity decoding.
const { parse }: { parse(html: string): {
  querySelector(selector: string): { getAttribute(name: string): string | undefined } | null;
} } = require('next/dist/compiled/node-html-parser');

export function canonicalThreadsPost(value: string): string | null {
  try {
    const url = new URL(value);
    const match = url.pathname.match(POST_PATH);
    if (!match || url.protocol !== 'https:' || url.port || url.username || url.password ||
        !THREADS_HOSTS.has(url.hostname)) return null;
    return `https://www.threads.com/@${match[1]}/post/${match[2]}`;
  } catch {
    return null;
  }
}

export function parseThreadsOriginal(value: string, html: string) {
  const url = canonicalThreadsPost(value);
  if (!url) throw new Error('스레드 게시물 주소를 확인해 주세요.');
  const author = new URL(url).pathname.split('/')[1].slice(1);
  const document = parse(html);
  const caption = document.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ?? '';
  const image = document.querySelector('meta[property="og:image"]')?.getAttribute('content')?.trim();
  const images = image && URL.canParse(image) && new URL(image).protocol === 'https:' ? [{ url: image }] : [];
  return { url, author, caption, images };
}

export async function inspectThreadsOriginal(value: string) {
  const url = canonicalThreadsPost(value);
  if (!url) throw new Error('스레드 게시물 주소를 확인해 주세요.');
  const response = await fetch(url, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const bytes = await readBoundedResponse(response, MAX_HTML_BYTES);
  return parseThreadsOriginal(url, new TextDecoder().decode(bytes));
}
