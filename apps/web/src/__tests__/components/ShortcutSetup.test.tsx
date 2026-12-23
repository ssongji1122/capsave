import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { StrictMode } from 'react';
import { ShortcutSetup } from '@/components/captures/ShortcutSetup';
import { beginShortcutPairing, consumeShortcutPairing } from '@/lib/shortcut-connection';
import { webcrypto } from 'node:crypto';

const digest = 'ab'.repeat(32);
const accountId = 'owner';
const active = '2030-01-01T00:00:00Z';
function setup() {
  vi.stubGlobal('crypto', webcrypto);
  const write = vi.fn(),
    writeText = vi.fn();
  vi.stubGlobal('navigator', { clipboard: { write, writeText } });
  const api = {
    accountId,
    status: vi.fn().mockResolvedValue(null),
    connect: vi.fn().mockResolvedValue(active),
    disconnect: vi.fn(),
  };
  return { api, write, writeText };
}
function callback() {
  const link = new URL(beginShortcutPairing(accountId));
  expect(link.protocol).toBe('shortcuts:');
  expect(link.host).toBe('run-shortcut');
  expect(link.searchParams.get('name')).toBe('Scrave Tap');
  const nonce = link.searchParams.get('text');
  expect(nonce).toMatch(/^[a-f0-9]{64}$/);
  return '#scrave=' + nonce + '.' + digest.toUpperCase();
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, '', '/');
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('기기에서만 키를 만들고 같은 브라우저에서 시작한 최신 요청을 한 번만 사용한다', () => {
  setup();
  const old = callback(),
    fresh = callback();
  expect(fresh).not.toBe(old);
  expect(JSON.stringify(localStorage)).not.toContain('sc1_');
  expect(consumeShortcutPairing(accountId, old)).toBeNull();
  expect(consumeShortcutPairing('other', fresh)).toBeNull();
  expect(consumeShortcutPairing(accountId, fresh + '.')).toBeNull();
  expect(consumeShortcutPairing(accountId, fresh)).toBe(digest);
  expect(consumeShortcutPairing(accountId, fresh)).toBeNull();
});
it('5분 뒤에는 연결할 수 없다', () => {
  setup();
  vi.useFakeTimers();
  const response = callback();
  vi.advanceTimersByTime(300001);
  expect(consumeShortcutPairing(accountId, response)).toBeNull();
});
it('다운로드나 복사 없이 Apple에서 단축어를 추가하고 연결은 따로 시작한다', async () => {
  const { api, write, writeText } = setup();
  const template = 'https://www.icloud.com/shortcuts/' + 'a'.repeat(32);
  render(<ShortcutSetup api={api} template={template} />);
  const add = await screen.findByRole('link', { name: '단축어 추가하기' });
  expect(add.getAttribute('href')).toMatch(/^https:\/\/www\.icloud\.com\/shortcuts\/[0-9a-f]{32}$/);
  expect(add.hasAttribute('download')).toBe(false);
  fireEvent.click(add);
  await screen.findByText('내 계정에 연결하기');
  expect(api.connect).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(writeText).not.toHaveBeenCalled();
});
it('같은 계정으로 돌아오면 해시만 등록하고 확인한 뒤에만 해제한다', async () => {
  const { api, write } = setup();
  history.replaceState(null, '', callback());
  render(
    <StrictMode>
      <ShortcutSetup api={api} />
    </StrictMode>,
  );
  const revoke = await screen.findByText('연결 해제');
  expect(screen.getByText('Scrave Tap을 연결했어요.')).toBeTruthy();
  expect(screen.queryByText(/이전에 설치한/)).toBeNull();
  expect(location.hash).toBe('');
  expect(api.connect.mock.calls).toEqual([[digest]]);
  expect(write).not.toHaveBeenCalled();
  expect(document.body.textContent).not.toContain(digest);
  fireEvent.click(revoke);
  expect(api.disconnect).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('해제하기'));
  await waitFor(() => expect(api.disconnect).toHaveBeenCalledOnce());
  await screen.findByText('내 계정에 연결하기');
});
it('브라우저를 바꾸면 등록하지 않고 다시 연결할 수 있다', async () => {
  const { api } = setup();
  const fragment = callback();
  localStorage.clear();
  history.replaceState(null, '', fragment);
  render(<ShortcutSetup api={api} />);
  await screen.findByRole('alert');
  expect(location.hash).toBe('');
  expect(api.connect).not.toHaveBeenCalled();
  await screen.findByText('내 계정에 연결하기');
});
it('이미 연결된 계정의 키를 변경하거나 클립보드를 덮어쓰지 않는다', async () => {
  const { api, write } = setup();
  api.status.mockResolvedValue(active);
  history.replaceState(null, '', callback());
  render(<ShortcutSetup api={api} />);
  await screen.findByText('연결 해제');
  expect(api.connect).not.toHaveBeenCalled();
  expect(api.disconnect).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  expect(location.hash).toBe('');
});
it('등록이 실패하면 완료로 표시하지 않고 상태를 다시 확인한다', async () => {
  const { api } = setup();
  api.connect.mockRejectedValue(Error());
  history.replaceState(null, '', callback());
  render(<ShortcutSetup api={api} />);
  await screen.findByRole('alert');
  expect(screen.queryByText('연결 해제')).toBeNull();
  fireEvent.click(screen.getByText('다시 불러오기'));
  await screen.findByText('내 계정에 연결하기');
  expect(api.connect).toHaveBeenCalledOnce();
});

it('동기화된 단축어가 있으면 추가 링크 없이 연결을 시작한다', async () => {
  const { api } = setup();
  render(<ShortcutSetup api={api} />);
  await screen.findByText('내 계정에 연결하기');
  expect(screen.queryByText('단축어 추가하기')).toBeNull();
  expect(document.querySelector('[download]')).toBeNull();
});
it('단축어 저장에 실패해 빈 값의 해시가 오면 등록하지 않는다', () => {
  setup();
  const empty = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  expect(consumeShortcutPairing(accountId, callback().split('.')[0] + '.' + empty)).toBeNull();
});
