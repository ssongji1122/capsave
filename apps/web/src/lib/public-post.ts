import { canonicalInstagramPost } from '@scrave/shared';

export function publicPost(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return;
  const host = url.hostname.replace(/^www\./, '');
  const instagram = canonicalInstagramPost(value);
  if (instagram) return { source: 'instagram', url: instagram } as const;
  if (['threads.net', 'threads.com'].includes(host) && /^\/@[\w.]+\/post\/[\w-]+\/?$/.test(url.pathname))
    return { source: 'threads', url: 'https://www.threads.com' + url.pathname } as const;
  if (['youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
    const id =
      host === 'youtu.be'
        ? url.pathname.slice(1)
        : url.pathname === '/watch'
          ? url.searchParams.get('v')
          : url.pathname.match(/^\/(?:shorts|live)\/([\w-]+)\/?$/)?.[1];
    if (id && /^[\w-]{11}$/.test(id))
      return { source: 'youtube', url: 'https://www.youtube.com/watch?v=' + id } as const;
  }
  if (['blog.naver.com', 'm.blog.naver.com'].includes(host) && /^\/[\w-]+\/\d+\/?$/.test(url.pathname))
    return { source: 'naver', url: 'https://m.blog.naver.com' + url.pathname } as const;
}
