import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { BatchAnalyzeModal } from '@/components/upload/BatchAnalyzeModal';

vi.mock('@/lib/single-analysis-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/single-analysis-request')>()),
  prepareSingleAnalysisImage: vi.fn().mockResolvedValue('AAAA'),
}));
vi.mock('@/hooks/useModalFocusTrap', () => ({ useModalFocusTrap: () => ({ current: null }) }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function stubObjectUrls() {
  vi.stubGlobal('URL', class extends URL { static createObjectURL() { return 'blob:preview'; } static revokeObjectURL() {} });
}

it('shows the platform payload limit instead of a generic AI failure', async () => {
  stubObjectUrls();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Request Entity Too Large', { status: 413 })));
  render(<BatchAnalyzeModal files={[new File(['original'], 'a.jpg')]} onSave={vi.fn()} onCancel={vi.fn()} />);
  await waitFor(() => expect(screen.getByText(/전송 용량/)).toBeTruthy());
  expect(screen.queryByText('AI 통합 분석 실패')).toBeNull();
});

it('shows the server reason when a request is refused', async () => {
  stubObjectUrls();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: '일일 체험 한도를 초과했습니다' }), { status: 429 })));
  render(<BatchAnalyzeModal files={[new File(['original'], 'a.jpg')]} onSave={vi.fn()} onCancel={vi.fn()} />);
  await waitFor(() => expect(screen.getByText('일일 체험 한도를 초과했습니다')).toBeTruthy());
});
