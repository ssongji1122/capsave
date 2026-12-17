import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PlaceStatusList } from '@/components/captures/PlaceStatusList';

afterEach(cleanup);
const now = new Date('2026-12-17T00:00:00Z');
const places = [
  { name: '해운대 블루라인', address: '부산 해운대구', lat: 35.16, lng: 129.16, geocodedAt: '2026-12-16T00:00:00Z' },
  { name: '제주 돌담 카페' },
  { name: 'Cafe Kitsune Paris', geocodedAt: '2026-12-16T00:00:00Z' },
];

it('장소마다 확인됨·후보·못 찾음을 나눠 보여 줍니다', () => {
  render(<PlaceStatusList places={places} now={now} />);
  const items = screen.getAllByRole('listitem');
  expect(items[0].textContent).toContain('확인됨');
  expect(items[1].textContent).toContain('후보');
  expect(items[2].textContent).toContain('못 찾음');
  expect(screen.getByText('확인됨 1 · 후보 1 · 못 찾음 1')).toBeTruthy();
});

it('고칠 수 없는 화면에서는 고치기 버튼을 두지 않습니다', () => {
  render(<PlaceStatusList places={places} now={now} />);
  expect(screen.queryByRole('button', { name: /고치기/ })).toBeNull();
});

it('이름과 주소를 한 번에 고치고 다시 찾게 합니다', async () => {
  const fix = vi.fn().mockResolvedValue([{ ...places[2], name: '메종 키츠네 카페', address: '파리 팔레루아얄', lat: 48.86, lng: 2.33 }]);
  render(<PlaceStatusList places={places} now={now} onFix={fix} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cafe Kitsune Paris 고치기' }));
  fireEvent.change(screen.getByLabelText('장소 이름'), { target: { value: '메종 키츠네 카페' } });
  fireEvent.change(screen.getByLabelText('주소 (선택)'), { target: { value: '파리 팔레루아얄' } });
  fireEvent.click(screen.getByRole('button', { name: '저장하고 다시 찾기' }));
  await waitFor(() => expect(fix).toHaveBeenCalledWith(2, { name: '메종 키츠네 카페', address: '파리 팔레루아얄' }));
  expect(await screen.findByRole('status')).toBeTruthy();
});

it('다시 찾기에 실패하면 고친 내용을 지우지 않고 알려 줍니다', async () => {
  const fix = vi.fn().mockResolvedValue(null);
  render(<PlaceStatusList places={places} now={now} onFix={fix} />);
  fireEvent.click(screen.getByRole('button', { name: '제주 돌담 카페 고치기' }));
  fireEvent.click(screen.getByRole('button', { name: '저장하고 다시 찾기' }));
  expect((await screen.findByRole('alert')).textContent).toContain('저장하지 못했어요');
  expect((screen.getByLabelText('장소 이름') as HTMLInputElement).value).toBe('제주 돌담 카페');
});
