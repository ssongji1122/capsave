import { describe, expect, it } from 'vitest';
import { parseThreadsOriginal } from '@/lib/threads-original';

const image = 'https://scontent.xx.fbcdn.net/frame.jpg?v=1&x=2';
const html = `<meta content='서울 &amp; 부산 &#x2764;' property="og:description">
  <meta property="og:image" content="${image.replace('&', '&amp;')}">`;

describe('parseThreadsOriginal', () => {
  it.each(['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com'])('reads %s', host => {
    const post = parseThreadsOriginal(`https://${host}/@a.b/post/A_1-/?tracking=x#frag`, html);
    expect(post).toMatchObject({ author: 'a.b', caption: '서울 & 부산 ❤', images: [{ url: image }] });
    expect(post.url).toBe('https://www.threads.com/@a.b/post/A_1-');
  });
  it.each(['https://elsewhere.com/@a/post/p', 'https://threads.net/@a/reply/p',
    'https://threads.com:8888/@a/post/p', 'https://a@threads.com/@a/post/p',
    'http://threads.com/@a/post/p'])('rejects %s', url => {
    expect(() => parseThreadsOriginal(url, html)).toThrow();
  });
  it('ignores a non-HTTPS image', () => {
    expect(parseThreadsOriginal('https://threads.com/@a/post/p', html.replace('https:', 'http:')).images).toEqual([]);
  });
});
