import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SpaceBackfill } from '@/components/captures/SpaceBackfill';

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('로그인하지 않은 화면에는 보이지 않습니다', async () => {
  fetchMock.mockResolvedValue(json({ error: 'Unauthorized' }, 401));
  const { container } = render(<SpaceBackfill />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(container.textContent).toBe('');
});

it('남은 장수를 보여 주고, 누를 때만 한 묶음을 분석합니다', async () => {
  fetchMock.mockResolvedValueOnce(json({ remaining: 23, deviceOnly: 4 }));
  render(<SpaceBackfill />);
  const button = await screen.findByRole('button', { name: '사진 10장 분석하기' });
  expect(screen.getByText(/23장/)).toBeTruthy();
  expect(screen.getByText(/4장/)).toBeTruthy();
  expect(screen.getByText(/Google Gemini.*제품 개선에 쓰일 수 있어요/)).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fetchMock.mockResolvedValueOnce(json({ processed: 9, failed: 1, stopped: null, remaining: 14, deviceOnly: 4 }));
  fireEvent.click(button);
  expect((await screen.findByRole('status')).textContent).toContain('9장을 분석했어요');
  expect(screen.getByRole('status').textContent).toContain('1장은 읽지 못했어요');
  expect(fetchMock).toHaveBeenLastCalledWith('/api/capture-space', { method: 'POST' });
  expect(screen.getByText(/14장/)).toBeTruthy();
});

it('하루 한도가 차면 언제 다시 되는지 알리고 버튼을 막습니다', async () => {
  fetchMock
    .mockResolvedValueOnce(json({ remaining: 5, deviceOnly: 0 }))
    .mockResolvedValueOnce(json({ processed: 0, failed: 0, stopped: 'daily-limit', remaining: 5, deviceOnly: 0 }));
  render(<SpaceBackfill />);
  const button = await screen.findByRole('button', { name: '사진 5장 분석하기' });
  fireEvent.click(button);
  expect((await screen.findByRole('status')).textContent).toContain('오전 9시');
  expect((button as HTMLButtonElement).disabled).toBe(true);
});

it('분석할 사진이 없으면 버튼을 보이지 않습니다', async () => {
  fetchMock.mockResolvedValue(json({ remaining: 0, deviceOnly: 0 }));
  render(<SpaceBackfill />);
  expect(await screen.findByText('분석할 사진이 없어요.')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('분석 요청이 실패하면 다시 누를 수 있게 둡니다', async () => {
  fetchMock
    .mockResolvedValueOnce(json({ remaining: 5, deviceOnly: 0 }))
    .mockResolvedValueOnce(json({ error: 'x' }, 500));
  render(<SpaceBackfill />);
  const button = await screen.findByRole('button', { name: '사진 5장 분석하기' });
  fireEvent.click(button);
  expect((await screen.findByRole('status')).textContent).toContain('잠시 뒤 다시');
  expect((button as HTMLButtonElement).disabled).toBe(false);
});
