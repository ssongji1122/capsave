// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { MAX_FREE_CAPTURES } from '@scrave/shared';

const mocks = vi.hoisted(() => ({
  getAuthUserAndTouch: vi.fn(),
  createClient: vi.fn(),
  countUserCaptures: vi.fn(),
  createSignedUploadUrl: vi.fn(),
}));

vi.mock('@/lib/api-auth', () => ({ getAuthUserAndTouch: mocks.getAuthUserAndTouch }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
vi.mock('@scrave/shared', async () => {
  const actual = await vi.importActual<typeof import('@scrave/shared')>('@scrave/shared');
  return { ...actual, countUserCaptures: mocks.countUserCaptures };
});

import { POST } from '@/app/api/upload/sign/route';

const TEN_MB = 10 * 1024 * 1024;

function signRequest(body: unknown) {
  return new NextRequest('http://localhost/api/upload/sign', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/upload/sign', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthUserAndTouch.mockResolvedValue({ id: 'user-1' });
    mocks.countUserCaptures.mockResolvedValue(0);
    mocks.createSignedUploadUrl.mockImplementation(async (path: string) => ({
      data: { path, token: 'signed-token' },
      error: null,
    }));
    mocks.createClient.mockResolvedValue({
      storage: { from: vi.fn(() => ({ createSignedUploadUrl: mocks.createSignedUploadUrl })) },
    });
  });

  it('keeps only valid photo digests in unique storage paths', async () => {
    for (const digest of ['ab'.repeat(32), '../invalid']) {
      const response = await POST(signRequest({ contentType: 'image/png', size: TEN_MB, digest }));
      const { path } = await response.json();
      expect(path.includes('_' + digest + '.png')).toBe(digest.length === 64);
    }
  });

  it('rejects guests', async () => {
    mocks.getAuthUserAndTouch.mockResolvedValue(null);
    const response = await POST(signRequest({ contentType: 'image/png', size: TEN_MB }));
    expect(response.status).toBe(401);
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('issues a one-time upload token inside the user folder for a 10 MB original', async () => {
    const response = await POST(signRequest({ contentType: 'image/png', size: TEN_MB }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.token).toBe('signed-token');
    expect(body.path).toMatch(/^user-1\/\d+_[a-z0-9]+\.png$/);
  });

  it('rejects unsupported types, empty files and files over the selection limit', async () => {
    expect((await POST(signRequest({ contentType: 'image/gif', size: 10 }))).status).toBe(400);
    expect((await POST(signRequest({ contentType: 'image/png', size: 0 }))).status).toBe(400);
    expect((await POST(signRequest({ contentType: 'image/png', size: 26 * 1024 * 1024 }))).status).toBe(400);
    expect((await POST(signRequest({ contentType: 'image/png' }))).status).toBe(400);
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('enforces the free plan capture limit', async () => {
    mocks.countUserCaptures.mockResolvedValue(MAX_FREE_CAPTURES);
    const response = await POST(signRequest({ contentType: 'image/jpeg', size: TEN_MB }));
    expect(response.status).toBe(403);
    expect(mocks.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('returns a readable message when the storage refuses', async () => {
    mocks.createSignedUploadUrl.mockResolvedValue({ data: null, error: new Error('<none>') });
    const response = await POST(signRequest({ contentType: 'image/png', size: TEN_MB }));
    expect(response.status).toBe(500);
    expect((await response.json()).error).toContain('저장하지 못했습니다');
  });
});
