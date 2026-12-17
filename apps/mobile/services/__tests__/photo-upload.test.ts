import { readPhotoUpload } from '../photo-upload';
import { manipulateAsync } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
const mockDelete = jest.fn();
jest.mock('expo-image-manipulator', () => ({ manipulateAsync: jest.fn(), SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
const jpg = [255, 216, 255, 224];
const png = [137, 80, 78, 71, 13, 10, 26, 10];
const webp = [82, 73, 70, 70, 12, 0, 0, 0, 87, 69, 66, 80];
beforeEach(() => {
  jest.clearAllMocks();
  (File as unknown as jest.Mock).mockImplementation((uri: string) => {
    const bytes = Uint8Array.from(
      uri.endsWith('shot')
        ? png
        : uri.endsWith('web')
          ? webp
          : uri.endsWith('.jpg')
            ? jpg
            : [0, 0, 0, 32, 102, 116, 121, 112],
    );
    return {
      size: bytes.byteLength,
      arrayBuffer: async () => bytes.buffer,
      delete: () => mockDelete(uri),
    };
  });
  (manipulateAsync as jest.Mock).mockResolvedValue({ uri: 'file:///temp.jpg' });
});
it('확장자가 없는 스크린샷과 지원하는 사진은 원래 바이트를 유지한다', async () => {
  for (const [file, contentType, extension, bytes] of [
    ['shot', 'image/png', 'png', png],
    ['web', 'image/webp', 'webp', webp],
    ['one.jpg', 'image/jpeg', 'jpg', jpg],
  ] as const) {
    const result = await readPhotoUpload('file:///' + file);
    expect(result).toMatchObject({ contentType, extension });
    expect([...new Uint8Array(result.data)]).toEqual(bytes);
  }
  expect(manipulateAsync).not.toHaveBeenCalled();
  expect(mockDelete).not.toHaveBeenCalled();
});
it('아이폰 사진은 지원하는 형식으로 복사하고 만든 임시 파일만 정리한다', async () => {
  const converted = await readPhotoUpload('file:///photo.heic');
  expect(converted.contentType).toBe('image/jpeg');
  expect(manipulateAsync).toHaveBeenCalledTimes(1);
  expect(mockDelete).toHaveBeenCalledTimes(1);
  expect(mockDelete).toHaveBeenCalledWith('file:///temp.jpg');
});
it('기기 파일이 아닌 주소는 읽거나 업로드하지 않는다', async () => {
  await expect(readPhotoUpload('https://example.org/test')).rejects.toThrow();
  expect(File).not.toHaveBeenCalled();
  expect(manipulateAsync).not.toHaveBeenCalled();
});
