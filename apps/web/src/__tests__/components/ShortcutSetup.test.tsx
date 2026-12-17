import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ShortcutSetup } from '@/components/captures/ShortcutSetup';
import { makeShortcutKey } from '@/lib/shortcut-connection';
import { webcrypto } from 'node:crypto';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
  const start = await screen.findByText('단축어 설치하기');
  expect(connect).not.toHaveBeenCalled();
  fireEvent.click(start);
  const link = await screen.findByRole('link', { name: '단축어 다시 받기' });
  expect(link.getAttribute('href')).toBe('/Scrave.shortcut');
  expect(JSON.stringify(connect.mock.calls)).not.toContain('sc1_');
  fireEvent.click(screen.getByText('연결 해제'));
  fireEvent.click(screen.getByText('해제하기'));
  await waitFor(() => expect(disconnect).toHaveBeenCalledOnce());
  await screen.findByText('단축어 설치하기');
  expect(screen.queryByText('단축어 다시 받기')).toBeNull();
});

function setup(allowed = true) {
  vi.stubGlobal('crypto', webcrypto);
  const write = vi.fn().mockImplementation(async () => {
    if (!allowed) throw Error('blocked');
  });
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { write, writeText } });
  vi.stubGlobal(
    'ClipboardItem',
    class {
      constructor(public items: Record<string, Promise<Blob>>) {}
    },
  );
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const api = {
    status: vi.fn().mockResolvedValue(null),
    connect: vi.fn().mockResolvedValue('2030-01-01T00:00:00Z'),
    disconnect: vi.fn(),
  };
  return { api, write, writeText, download };
}

it('한 번 누르면 즉시 복사를 요청하고 연결이 완료된 뒤 서명 파일을 한 번 받는다', async () => {
  const { api, write, download } = setup();
  render(<ShortcutSetup api={api} />);
  const start = await screen.findByText('단축어 설치하기');
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(start);
  expect(write).toHaveBeenCalledOnce();
  expect(download).not.toHaveBeenCalled();
  await waitFor(() => expect(download).toHaveBeenCalledOnce());
  expect(api.connect).toHaveBeenCalledOnce();
  const link = download.mock.instances[0] as unknown as HTMLAnchorElement;
  expect(link.getAttribute('href')).toBe('/Scrave.shortcut');
  expect(link.download).toBe('Scrave.shortcut');
  expect(await screen.findByText('연결 키를 복사했어요.')).toBeTruthy();
});

it('자동 복사가 막히면 같은 키로 다시 시도하고 파일을 받는다', async () => {
  const { api, download, writeText } = setup(false);
  render(<ShortcutSetup api={api} />);
  fireEvent.click(await screen.findByText('단축어 설치하기'));
  const retry = await screen.findByText('복사하고 단축어 받기');
  expect(download).not.toHaveBeenCalled();
  fireEvent.click(retry);
  await waitFor(() => expect(download).toHaveBeenCalledOnce());
  expect(writeText).toHaveBeenCalledOnce();
  expect(api.connect).toHaveBeenCalledOnce();
});
it('이미 연결된 계정의 키를 변경하거나 클립보드를 덮어쓰지 않는다', async () => {
  const { api, write, download } = setup();
  api.status.mockResolvedValue('2030-01-01T00:00:00Z');
  render(<ShortcutSetup api={api} />);
  await screen.findByText('연결 해제');
  expect(api.connect).not.toHaveBeenCalled();
  expect(api.disconnect).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
});
