import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getAssetInfoAsync } from 'expo-media-library';
import { getSignedImageUrl, parseLocalAssetRef, DEFAULT_SIGNED_URL_EXPIRY } from '@scrave/shared';
import { supabase } from '@/services/supabase';

const cache = new Map<string, { url: string; expiresAt: number }>();
const TTL_MS = (DEFAULT_SIGNED_URL_EXPIRY - 600) * 1000;
export const MISSING_LOCAL_PHOTO = '폰에서 원본 사진을 열 수 없습니다.';

function passthrough(value: string): boolean {
  return value.startsWith('file://') || value.startsWith('data:') || value.startsWith('http');
}

// undefined while resolving, null when no image is available.
export function useSignedImage(pathOrUrl: string | null | undefined): string | null | undefined {
  const [resolved, setResolved] = useState<{ path: string; url: string | null }>();
  const assetId = parseLocalAssetRef(pathOrUrl);

  useEffect(() => {
    if (!pathOrUrl || passthrough(pathOrUrl)) return;
    const path = pathOrUrl;
    let revision = 0;
    async function resolve() {
      const request = ++revision;
      const cached = cache.get(path);
      if (!assetId && cached && cached.expiresAt > Date.now()) {
        setResolved({ path, url: cached.url });
        return;
      }
      let url: string | null;
      try {
        url = assetId ? (await getAssetInfoAsync(assetId)).localUri ?? null
          : await getSignedImageUrl(supabase, path);
      } catch {
        url = null;
      }
      if (request !== revision) return;
      if (url) cache.set(path, { url, expiresAt: Date.now() + TTL_MS });
      else cache.delete(path);
      setResolved({ path, url });
    }
    void resolve();
    const subscription = assetId && AppState.addEventListener('change', state => {
      if (state === 'active') void resolve();
    });
    return () => {
      revision++;
      if (subscription) subscription.remove();
    };
  }, [pathOrUrl, assetId]);

  if (!pathOrUrl) return null;
  if (passthrough(pathOrUrl)) return pathOrUrl;
  if (resolved?.path === pathOrUrl) return resolved.url;
  const cached = cache.get(pathOrUrl);
  return cached && cached.expiresAt > Date.now() ? cached.url : undefined;
}
