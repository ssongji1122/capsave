import { canonicalInstagramPost, savedImagePath } from './capture-gallery';

interface Content {
  summary: string;
  links: string[];
  imageUrl?: string;
  imageUri?: string;
  extractedText?: string;
}

export type Duplicate<T> = { item: T; kind: 'photo' | 'link' | 'text' };

const SHA256_HEX = /^[a-f0-9]{64}$/;
const IMAGE_DIGEST = /_([a-f0-9]{64})\.(?:jpg|jpeg|webp|png)$/;
const TRACKING_PARAM = /^(utm_.+|fbclid|gclid|igsh|igshid)$/i;

// Retain the unique suffix so removing a separately saved copy cannot delete the other file.
export function withPhotoDigest(path: string, digest: unknown): string {
  return typeof digest === 'string' && SHA256_HEX.test(digest)
    ? path.replace(/\.[^.\/]+$/, (extension) => '_' + digest + extension)
    : path;
}

export function digestHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

function sourceKey(value: string): string | undefined {
  if (savedImagePath(value)) return;
  const instagram = canonicalInstagramPost(value);
  if (instagram) return instagram;
  try {
    const u = new URL(value);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return;
    const host = u.hostname.replace(/^(www|m)\./, '');
    if (host === 'youtu.be' || host === 'youtube.com') {
      const video =
        host === 'youtu.be'
          ? u.pathname.slice(1)
          : u.pathname === '/watch'
            ? u.searchParams.get('v')
            : u.pathname.match(/^\/shorts\/([\w-]+)/)?.[1];
      if (video && /^[\w-]+$/.test(video)) return 'youtube:' + video;
    }
    const remove: string[] = [];
    u.searchParams.forEach((_, key) => {
      if (TRACKING_PARAM.test(key)) remove.push(key);
    });
    remove.forEach((key) => u.searchParams.delete(key));
    return u.href;
  } catch {
    return;
  }
}

const normalize = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ');

export function findDuplicate<T extends Content>(
  records: readonly T[],
  draft: Content,
  digest?: string,
): Duplicate<T> | undefined {
  if (digest && SHA256_HEX.test(digest)) {
    const photo = records.find((r) => IMAGE_DIGEST.exec(r.imageUrl || r.imageUri || '')?.[1] === digest);
    if (photo) return { item: photo, kind: 'photo' };
  }
  const keys = new Set(draft.links.map(sourceKey).filter(Boolean));
  if (keys.size) {
    const link = records.find((r) => r.links.some((url) => keys.has(sourceKey(url))));
    if (link) return { item: link, kind: 'link' };
  }
  const body = normalize(draft.summary);
  if (body && !digest && !draft.links.length && !draft.imageUri && !draft.imageUrl) {
    const text = records.find(
      (r) => normalize(r.summary) === body || (r.extractedText && normalize(r.extractedText) === body),
    );
    if (text) return { item: text, kind: 'text' };
  }
}
