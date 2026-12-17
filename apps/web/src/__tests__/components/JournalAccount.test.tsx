import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import HomePage from '@/app/(app)/dashboard/page';
import { SAMPLE_CAPTURES } from '@/lib/sample-captures';
const empty: never[] = [];
const accountRows = SAMPLE_CAPTURES.map((item, i) => ({ ...item, id: i + 1, userId: 'owner' }));
const saved = vi.fn();
vi.mock('@/contexts/CapturesContext', () => ({
  useOptionalCaptures: () => null,
  useCaptures: () => ({
    accountId: 'owner',
    captures: accountRows,
    isAuthReady: true,
    isAuthenticated: true,
    hasMore: false,
    saveCapture: saved,
  }),
}));
vi.mock('@/contexts/GuestCapturesContext', () => ({
  useGuestCaptures: () => ({ guestCaptures: empty, remainingSlots: 3 }),
}));
afterEach(() => {
  cleanup();
  localStorage.clear();
});
it('계정 첫 화면에서 저장을 누르면 내 보관함에 기록합니다', async () => {
  saved.mockResolvedValue(accountRows[0]);
  render(<HomePage />);
  await screen.findByRole('button', { name: '무드' });
  fireEvent.click(screen.getByRole('button', { name: '추가' }));
  fireEvent.change(screen.getByLabelText('글이나 메모'), { target: { value: '한강 산책' } });
  fireEvent.click(screen.getByText('저장하기'));
  await waitFor(() =>
    expect(saved).toHaveBeenCalledWith(expect.objectContaining({ title: '한강 산책' }), ''),
  );
});
it('이 기기 휴지통에서 재방문 후 복구하고 계정별로 구분합니다', async () => {
  const screenView = render(<HomePage />);
  const title = SAMPLE_CAPTURES[0].title;
  await screen.findByRole('button', { name: '무드' });
  fireEvent.click(screen.getByRole('button', { name: '검색' }));
  fireEvent.click(screen.getByRole('button', { name: title }));
  fireEvent.click(screen.getByText('삭제'));
  fireEvent.click(screen.getByText('이 기기 휴지통으로 이동'));
  expect(JSON.parse(localStorage.getItem('scrave.journal.trash.owner') || '[]')).toEqual(['1']);
  expect(localStorage.getItem('scrave.journal.trash.other')).toBeNull();
  screenView.unmount();
  render(<HomePage />);
  fireEvent.click(await screen.findByText('이 기기 휴지통 · 1'));
  fireEvent.click(screen.getByText('복구'));
  fireEvent.click(screen.getByRole('button', { name: '검색' }));
  expect(screen.getByRole('button', { name: title })).toBeTruthy();
});

it('분석을 사용하지 않는 미리보기에서 고른 사진을 메모와 바로 저장하도록 안내한다', async () => {
  vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview');
  try {
    render(<HomePage />);
    await screen.findByRole('button', { name: '무드' });
    expect(screen.queryByText('사진 여러 장 가져오기')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(screen.getByLabelText('사진이나 스크린샷')).toBeTruthy();
    expect(screen.getByText('사진 고르기')).toBeTruthy();
    expect((screen.getByLabelText('사진이나 스크린샷') as HTMLInputElement).multiple).toBe(true);
    expect(screen.getByText(/사진 속 글은 읽지 않으니/)).toBeTruthy();
    expect(screen.queryByText(/사진·인스타그램·스레드 내용 분석/)).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});

it('저장 전에 같은 글을 안내하고 기존 기록을 열거나 별도 저장한다', async () => {
  saved.mockClear();
  saved.mockResolvedValue(accountRows[0]);
  render(<HomePage />);
  await screen.findByRole('button', { name: '무드' });
  const duplicate = async () => {
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    fireEvent.change(screen.getByLabelText('글이나 메모'), { target: { value: accountRows[0].summary } });
    fireEvent.click(screen.getByText('저장하기'));
    await screen.findByText('같은 내용의 글이 있어요.');
  };
  await duplicate();
  expect(saved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('기존 기록 열기'));
  expect(screen.getByRole('heading', { name: accountRows[0].title })).toBeTruthy();
  await duplicate();
  fireEvent.click(screen.getByText('따로 저장'));
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
});

it('중복된 원문을 읽고 뒤로 가면 쓰던 메모와 주소가 그대로 남는다', async () => {
  render(<HomePage />);
  fireEvent.click(await screen.findByRole('button', { name: '추가' }));
  const url = accountRows[0].links[0];
  fireEvent.change(screen.getByLabelText('원문 링크'), { target: { value: url } });
  fireEvent.change(screen.getByLabelText('글이나 메모'), { target: { value: '한강 산책' } });
  fireEvent.click(screen.getByText('저장하기'));
  fireEvent.click(await screen.findByText('기존 기록 열기'));
  expect(screen.getByRole('heading', { name: accountRows[0].title })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '뒤로' }));
  expect((screen.getByLabelText('글이나 메모') as HTMLTextAreaElement).value).toBe('한강 산책');
  expect((screen.getByLabelText('원문 링크') as HTMLInputElement).value).toBe(url);
});
