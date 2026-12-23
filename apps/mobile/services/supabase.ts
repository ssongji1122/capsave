import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { withPhotoDigest } from '@scrave/shared';
import { preparePhoto } from './photo-upload';
import { buildStoragePath } from './upload-flow';

const supabaseUrl =
  Constants.expoConfig?.extra?.supabaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey =
  Constants.expoConfig?.extra?.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    '[supabase] 환경변수가 없습니다. .env 파일에 EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY를 설정하고 expo start --clear로 재시작하세요.',
  );
}

const SecureStoreAdapter = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: SecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/**
 * 로컬 이미지 URI를 Supabase Storage에 업로드하고 path를 반환한다.
 */
export async function uploadImageToStorage(
  localUri: string,
  userId: string,
  prepared?: Awaited<ReturnType<typeof preparePhoto>>,
): Promise<string> {
  const { data, contentType, extension, digest } = prepared ?? await preparePhoto(localUri);
  const path = withPhotoDigest(buildStoragePath(userId).replace(/\.jpg$/, '.' + extension), digest);

  const { error } = await supabase.storage.from('captures').upload(path, data, {
    contentType,
    upsert: false,
  });

  if (error) {
    throw new Error(`이미지 업로드 실패: ${error.message}`);
  }

  return path;
}

export async function deleteImageFromStorage(path: string): Promise<void> {
  if (!path) return;

  const { error } = await supabase.storage.from('captures').remove([path]);

  if (error) {
    throw new Error(`이미지 삭제 실패: ${error.message}`);
  }
}
