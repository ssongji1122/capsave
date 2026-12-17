import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ uploadToSignedUrl: vi.fn() }));
vi.mock('@/lib/supabase/browser', () => ({
  createClient: () => ({ storage: { from: () => ({ uploadToSignedUrl: mocks.uploadToSignedUrl }) } }),
}));

import { uploadCaptureFile, SERVER_UPLOAD_MAX_BYTES } from '@/lib/capture-upload';

function fileOfSize(size: number) {
  const file = new File(['x'], 'capture.png', { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

const fetchMock = vi.fn();

describe('uploadCaptureFile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
    mocks.uploadToSignedUrl.mockResolvedValue({ data: {}, error: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends small files through the server route', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ path: 'user-1/a.png' }), { status: 200 }));
    expect(await uploadCaptureFile(fileOfSize(SERVER_UPLOAD_MAX_BYTES))).toBe('user-1/a.png');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/upload');
    expect(mocks.uploadToSignedUrl).not.toHaveBeenCalled();
  });

  it('uploads files one byte over the server limit straight to storage, unchanged', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ path: 'user-1/b.png', token: 't' }), { status: 200 }));
    const file = fileOfSize(SERVER_UPLOAD_MAX_BYTES + 1);
    expect(await uploadCaptureFile(file)).toBe('user-1/b.png');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/upload/sign');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ contentType: 'image/png', size: SERVER_UPLOAD_MAX_BYTES + 1 });
    expect(mocks.uploadToSignedUrl).toHaveBeenCalledWith('user-1/b.png', 't', file, { contentType: 'image/png' });
  });

  it('passes on the server reason when signing is refused', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: '파일 크기가 25MB를 초과합니다.' }), { status: 400 }));
    await expect(uploadCaptureFile(fileOfSize(30_000_000))).rejects.toThrow('25MB');
    expect(mocks.uploadToSignedUrl).not.toHaveBeenCalled();
  });

  it('reports a storage failure in plain words', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ path: 'user-1/c.png', token: 't' }), { status: 200 }));
    mocks.uploadToSignedUrl.mockResolvedValue({ data: null, error: new Error('Payload too large') });
    await expect(uploadCaptureFile(fileOfSize(9_000_000))).rejects.toThrow('저장하지 못했습니다');
  });
});
it('큰 사진을 직접 저장할 때도 중복 비교용 값을 전달한다', async () => {
  const digest = 'a1'.repeat(32);
  fetchMock.mockClear().mockResolvedValue(new Response(JSON.stringify({ path: 'user-1/b.png', token: 't' })));
  mocks.uploadToSignedUrl.mockResolvedValue({ error: null });
  vi.stubGlobal('fetch', fetchMock);
  try {
    await uploadCaptureFile(fileOfSize(SERVER_UPLOAD_MAX_BYTES + 1), digest);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).digest).toBe(digest);
  } finally {
    vi.unstubAllGlobals();
  }
});
