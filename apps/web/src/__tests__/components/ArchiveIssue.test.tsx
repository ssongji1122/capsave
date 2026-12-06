import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { mapRowToCapture, type CaptureRow } from '@scrave/shared';
import { UpcomingCaptureBanner } from '@/components/captures/UpcomingCaptureBanner';
import { ArchiveIssue } from '@/components/captures/ArchiveIssue';
import { useArchiveCapacity } from '@/components/layout/useArchiveCapacity';

const mocks = vi.hoisted(() => ({
  account: vi.fn(), guest: vi.fn(), client: vi.fn(),
}));
vi.mock('@/contexts/CapturesContext', () => ({ useCaptures: mocks.account }));
vi.mock('@/contexts/GuestCapturesContext', () => ({ useGuestCaptures: mocks.guest }));
vi.mock('@/lib/supabase/browser', () => ({ createClient: mocks.client }));
afterEach(cleanup);

it('uses account-wide counts for a paginated archive and adds this month’s local guest saves', async () => {
  const date = new Date();
  const saved = { createdAt: date.toISOString(), userId: 'owner' };
  mocks.account.mockReturnValue({
    captures: [saved], isAuthenticated: true, isAuthReady: true, hasMore: true,
    freeRemaining: 99, isFreeLimitReached: false,
  });
  mocks.guest.mockReturnValue({ guestCaptures: [saved, { createdAt: '2020-01-01' }] });
  const dates = { gte: vi.fn().mockReturnThis(), lt: vi.fn().mockResolvedValue({ count: 28 }) };
  const monthly = { eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnValue(dates) };
  const capacity = { eq: vi.fn().mockReturnThis(), is: vi.fn().mockResolvedValue({ count: 100 }) };
  const select = vi.fn().mockReturnValueOnce(monthly).mockReturnValueOnce(capacity);
  mocks.client.mockReturnValue({ from: () => ({ select }) });

  render(<ArchiveIssue today={date} />);
  expect(await screen.findByText('이번 달에 29장을 모았어요')).toBeTruthy();
  expect(select).toHaveBeenCalledWith('*', { count: 'exact', head: true });
  expect(monthly.eq).toHaveBeenCalledWith('user_id', 'owner');
  expect(monthly.is).toHaveBeenCalledWith('deleted_at', null);
  expect(dates.gte).toHaveBeenCalledWith('created_at', new Date(date.getFullYear(), date.getMonth(), 1).toISOString());
  expect(dates.lt).toHaveBeenCalledWith('created_at', new Date(date.getFullYear(), date.getMonth() + 1, 1).toISOString());
  const { result } = renderHook(useArchiveCapacity);
  await waitFor(() => expect(result.current.remaining).toBe(0));
  expect(result.current.blockedReason).toContain('저장 한도');
  expect(capacity.eq).toHaveBeenCalledWith('user_id', 'owner');
});

it('opens the closest saved capture even when its row is beyond the displayed page', async () => {
  const recent: CaptureRow = {
    id: 51, category: 'place', title: '최근 저장', summary: '12월 10일',
    places: [], extracted_text: '', links: [], tags: [], source: 'other', image_url: '',
    created_at: '2026-12-06', user_id: 'owner', confidence: 1, reclassified_at: null,
    deleted_at: null, source_account_id: null,
  };
  const older = { ...recent, id: 10, title: '먼저 저장한 일정', summary: '12월 7일', created_at: '2026-10-01' };
  const query = {
    select: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: [recent, older], error: null }),
  };
  mocks.client.mockReturnValue({ from: () => query });
  const onView = vi.fn();
  render(<UpcomingCaptureBanner today={new Date(2026, 11, 6)} account={[mapRowToCapture(recent)]}
    guest={[]} hasMore onView={onView} />);
  expect(await screen.findByText(older.title)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '보기' }));
  expect(onView).toHaveBeenCalledWith(mapRowToCapture(older));
});
