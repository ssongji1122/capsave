import { digest, CryptoDigestAlgorithm } from 'expo-crypto';
import { digestHex } from '@scrave/shared';
import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

// Matches the existing captures bucket. Avoid loading larger originals into JS memory.
const STORAGE_MAX_BYTES = 25 * 1024 * 1024;
const JPEG_QUALITY = 0.94;
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
const WEBP_OFFSET = 8;

function photoFormat(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const starts = (signature: number[], offset = 0) =>
    signature.every((v, index) => bytes[offset + index] === v);
  if (starts(JPEG_SIGNATURE)) return { extension: 'jpg', contentType: 'image/jpeg' };
  if (starts(PNG_SIGNATURE)) return { extension: 'png', contentType: 'image/png' };
  if (starts(RIFF) && starts(WEBP, WEBP_OFFSET)) return { extension: 'webp', contentType: 'image/webp' };
  return null;
}

async function read(uri: string) {
  if (uri.startsWith('blob:')) {
    const blob = await (await fetch(uri)).blob();
    if (blob.size > STORAGE_MAX_BYTES) return null;
    return blob.arrayBuffer();
  }
  const file = new File(uri);
  if (file.size > STORAGE_MAX_BYTES) return null;
  return file.arrayBuffer();
}

export async function readPhotoUpload(uri: string) {
  if (!/^(file:\/\/|content:\/\/|blob:)/.test(uri)) throw Error('기기에서 선택한 사진만 올릴 수 있어요.');
  const original = await read(uri);
  const format = original && photoFormat(original);
  if (original && format) return { ...format, data: original };
  const copy = await manipulateAsync(uri, [], { format: SaveFormat.JPEG, compress: JPEG_QUALITY });
  try {
    const data = await read(copy.uri);
    if (!data || photoFormat(data)?.extension !== 'jpg')
      throw Error('사진을 25MB 이내로 변환하지 못했어요.');
    return { contentType: 'image/jpeg', extension: 'jpg', data };
  } finally {
    if (copy.uri !== uri) {
      try {
        if (copy.uri.startsWith('file://')) new File(copy.uri).delete();
        else if (copy.uri.startsWith('blob:')) URL.revokeObjectURL(copy.uri);
      } catch {
        /* The OS can evict the conversion cache before this point. */
      }
    }
  }
}

export async function preparePhoto(uri: string) {
  const photo = await readPhotoUpload(uri);
  const bytes = await digest(CryptoDigestAlgorithm.SHA256, new Uint8Array(photo.data));
  return { ...photo, digest: digestHex(bytes) };
}
