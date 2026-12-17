import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ShortcutSetup } from '@/components/captures/ShortcutSetup';
import { makeShortcutKey } from '@/lib/shortcut-connection';
import { webcrypto } from 'node:crypto';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it('기기에서만 원래 키를 보여 주고 서버에는 해시만 보낸다', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const a = await makeShortcutKey(),
    b = await makeShortcutKey();
  expect(a.key).toMatch(/^sc1_[0-9a-f]{64}$/);
  expect(a.key).not.toBe(b.key);
  expect(a.hash).toHaveLength(64);
  expect(a.hash).not.toBe(a.key.slice(4));
});
it('직접 연결하기 전에는 키를 만들지 않고 해제하면 파일과 키를 숨긴다', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const connect = vi.fn().mockResolvedValue('2030-01-01T00:00:00Z');
  const disconnect = vi.fn().mockResolvedValue(undefined);
  const api = { status: vi.fn().mockResolvedValue(null), connect, disconnect };
  render(<ShortcutSetup api={api} />);
  const start = await screen.findByText('저장 전용 키 만들기');
  expect(connect).not.toHaveBeenCalled();
  fireEvent.click(start);
  const link = await screen.findByRole('link', { name: '단축어 내려받기' });
  expect(link.getAttribute('href')).toBe('/Scrave.shortcut');
  expect(JSON.stringify(connect.mock.calls)).not.toContain('sc1_');
  fireEvent.click(screen.getByText('연결 해제'));
  fireEvent.click(screen.getByText('해제하기'));
  await waitFor(() => expect(disconnect).toHaveBeenCalledOnce());
  await screen.findByText('저장 전용 키 만들기');
  expect(screen.queryByText('단축어 내려받기')).toBeNull();
});
