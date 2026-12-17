import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  APP_NAME_KO,
  FREE_PLAN_LINE,
  FREE_PLAN_FULL_LINE,
  INPUT_METHODS_LINE,
  LAUNCH_TAGLINE,
  WEB_GUEST_PHOTO_LINE,
} from '@scrave/shared';
import Home from '@/app/page';
vi.mock('@/contexts/GuestCapturesContext', () => ({
  GuestCapturesProvider: ({ children }: { children: React.ReactNode }) => children,
  useGuestCaptures: () => ({ guestCaptures: [], remainingSlots: 3, isGuestFull: false }),
}));
afterEach(cleanup);
it('첫 화면에서 쓰임새와 저장 방법을 먼저 보여주고 무료 한도 설명은 접어 둔다', () => {
  render(<Home />);
  expect(screen.getByText(APP_NAME_KO)).toBeTruthy();
  expect(screen.getByRole('heading', { name: LAUNCH_TAGLINE })).toBeTruthy();
  expect(screen.getByText(INPUT_METHODS_LINE)).toBeTruthy();
  expect(screen.getByText(WEB_GUEST_PHOTO_LINE)).toBeTruthy();
  expect(screen.getByText(FREE_PLAN_LINE).closest('summary')).toBeTruthy();
  expect(screen.getByText(FREE_PLAN_FULL_LINE).closest('details')?.open).toBe(false);
  expect(screen.queryByText('분류 현황')).toBeNull();
  expect(screen.queryByText('성수 브런치 저장 샘플')).toBeNull();
});

it('미리보기에서는 게스트 분석 대신 로그인 후 저장으로 이어진다', () => {
  vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview');
  try {
    render(<Home />);
    expect(screen.getByRole('link', { name: '로그인하고 모으기' }).getAttribute('href')).toBe('/login?next=%2Fdashboard');
    expect(screen.queryByText(FREE_PLAN_LINE)).toBeNull();
    expect(screen.queryByText(WEB_GUEST_PHOTO_LINE)).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
