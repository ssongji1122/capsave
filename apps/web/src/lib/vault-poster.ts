import { captureImages, extractStoragePath, isLocalAssetRef, type CaptureItem } from '@scrave/shared';

const HASH_MULTIPLIER = 31;
const PALETTE = ['sky', 'cobalt', 'charcoal', 'butter', 'forest'] as const;
export type PosterColor = typeof PALETTE[number];

export function posterColors(ids: readonly number[]): PosterColor[] {
  let previous = -1;
  return ids.map(id => {
    // Hash the string so negative guest ids and large numeric ids use the same palette.
    let hash = 0;
    for (const digit of String(id)) hash = (Math.imul(hash, HASH_MULTIPLIER) + digit.charCodeAt(0)) >>> 0;
    const index = hash % PALETTE.length;
    previous = index === previous ? (index + 1) % PALETTE.length : index;
    return PALETTE[previous];
  });
}

export function posterImageUrl(item: CaptureItem) {
  const images = captureImages(item).filter(image => !isLocalAssetRef(image.imageUrl));
  const image = images.find(image => image.label === '게시물 원본') ?? images[0];
  if (!image) return undefined;
  return image.imageUrl.startsWith('data:') ? image.imageUrl
    : `/api/image?path=${encodeURIComponent(extractStoragePath(image.imageUrl))}`;
}
