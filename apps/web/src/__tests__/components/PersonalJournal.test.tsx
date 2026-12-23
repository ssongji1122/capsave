import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { PersonalJournal } from '../../components/captures/PersonalJournal';
import HomePage from '@/app/(app)/dashboard/page';
import { SAMPLE_CAPTURES } from '@/lib/sample-captures';
vi.mock('@/contexts/CapturesContext', () => ({
  useCaptures: () => ({
    captures: SAMPLE_CAPTURES,
    isAuthReady: true,
    isAuthenticated: true,
    hasMore: false,
  }),
}));
vi.mock('@/contexts/GuestCapturesContext', () => ({
  useGuestCaptures: () => ({ guestCaptures: empty, remainingSlots: 3 }),
}));
const empty: never[] = [];
afterEach(() => {
  cleanup();
  localStorage.clear();
});
it('웹 보관함의 현재 자료로 새 보기를 열고 선택을 기억한다', () => {
  const { unmount } = render(<HomePage />);
  fireEvent.click(screen.getByRole('button', { name: '새 보관함' }));
  expect(screen.getByRole('button', { name: '주제' })).toBeTruthy();
  unmount();
  render(<HomePage />);
  expect(screen.getByRole('button', { name: '주제' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '기존 보기' }));
  expect(screen.getByRole('button', { name: '새 보관함' })).toBeTruthy();
});
it('같은 원본을 주제와 검색에서 다시 열고 누락된 이미지를 집계하지 않는다', () => {
  const open = vi.fn(),
    add = vi.fn();
  render(
    <PersonalJournal
      items={[
        { id: '1', title: '작은 카페', createdAt: '2026-12-16', section: 'places', note: '연희동' },
      ]}
      onOpen={open}
      onAdd={add}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '주제' }));
  fireEvent.click(screen.getByRole('button', { name: /장소 1개/ }));
  fireEvent.click(screen.getByRole('button', { name: '작은 카페' }));
  expect(open).toHaveBeenCalledWith('1');
  fireEvent.click(screen.getByRole('button', { name: '검색' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '연희동' } });
  expect(screen.getByRole('button', { name: '작은 카페' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '팔레트' }));
  expect(screen.getByText(/사진을 저장하면/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '추가' }));
  expect(add).toHaveBeenCalled();
});
it('무드와 링크 검색 범위를 바꾸고 선택한 자료를 엽니다', () => {
  const open = vi.fn();
  render(
    <PersonalJournal
      items={[
        {
          id: '1',
          title: '조명 가게',
          note: '',
          createdAt: '2026-12-16',
          section: 'shopping',
          url: 'https://example.org/light',
        },
        { id: '2', title: '조명 메모', note: '책상', createdAt: '2026-12-16', section: 'questions' },
      ]}
      onAdd={vi.fn()}
      onOpen={open}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '무드' }));
  fireEvent.click(screen.getByRole('button', { name: '검색' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '조명' } });
  fireEvent.click(screen.getByRole('radio', { name: '링크' }));
  expect(screen.queryByText('조명 메모')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '조명 가게' }));
  expect(open).toHaveBeenCalledWith('1');
});
it('사진 속 공간의 모습으로 찾고 찾은 이유를 보여 줍니다', () => {
  const capture = { ...SAMPLE_CAPTURES[0]!, spaceFeatures: ['통창', '우드톤'] };
  render(
    <PersonalJournal
      items={[{ id: '1', title: '작은 카페', createdAt: '2026-12-16', section: 'places', note: '', capture }]}
      onOpen={vi.fn()}
      onAdd={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '검색' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '통창' } });
  expect(screen.getByRole('button', { name: '작은 카페' }).textContent).toContain('사진 속 공간 · 통창');
});
