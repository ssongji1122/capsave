import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CaptureItem } from '@scrave/shared';
import { PlaceListTools } from '@/components/captures/PlaceListTools';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const fresh = new Date().toISOString();
const base = { category: 'place', extractedText: '', links: [], tags: [], source: 'other', imageUrl: '', createdAt: fresh, userId: 'u', confidence: 1, reclassifiedAt: null, deletedAt: null, sourceAccountId: null } as const;
const captures = [
  { ...base, id: 1, title: '성수', summary: '성수 카페', places: [{ name: '오브젝트 성수', address: '서울 성동구', lat: 37.5446, lng: 127.0557, geocodedAt: fresh }, { name: '후보 가게' }] },
  { ...base, id: 2, title: '해운대', summary: '바다 카페', places: [{ name: '해운대 카페', address: '부산 해운대구', lat: 35.1587, lng: 129.1604, geocodedAt: fresh }] },
] as unknown as CaptureItem[];

beforeEach(() => {
  vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(1) });
});

it('확인된 장소를 링크로만 볼 수 있는 목록으로 저장하고 주소를 복사합니다', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ guide: { slug: 'my-list-bbbbbbbbbb' } }) });
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  render(<PlaceListTools captures={captures} />);
  fireEvent.click(screen.getByRole('button', { name: '확인된 장소 2곳 공유' }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(body.visibility).toBe('unlisted');
  expect(body.guide.places).toHaveLength(2);
  expect(await screen.findByText(/\/g\/my-list-bbbbbbbbbb/)).toBeTruthy();
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/g/my-list-bbbbbbbbbb'));
});

it('지금 위치에서 가까운 저장 장소를 거리순으로 보여 주고, 확인 안 된 장소 수를 알려 줍니다', async () => {
  vi.stubGlobal('navigator', {
    geolocation: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 37.545, longitude: 127.056 } }) },
  });
  render(<PlaceListTools captures={captures} />);
  fireEvent.click(screen.getByRole('button', { name: '근처 저장 장소 보기' }));
  const list = await screen.findByRole('list', { name: '근처 저장 장소' });
  expect(list.textContent).toContain('오브젝트 성수');
  expect(list.textContent).not.toContain('해운대 카페');
  expect(screen.getByText(/위치를 확인하지 못한 장소 1곳은 빠졌어요/)).toBeTruthy();
});

it('위치 권한을 거절하면 이유를 알려 줍니다', async () => {
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (_ok: unknown, fail: () => void) => fail() } });
  render(<PlaceListTools captures={captures} />);
  fireEvent.click(screen.getByRole('button', { name: '근처 저장 장소 보기' }));
  expect((await screen.findByRole('alert')).textContent).toContain('위치');
});

it('클립보드를 쓸 수 없어도 생성된 링크를 표시하고 복사 성공으로 안내하지 않는다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ guide: { slug: 'my-list' } }) }));
  vi.stubGlobal('navigator', {});
  render(<PlaceListTools captures={captures} />);
  fireEvent.click(screen.getByRole('button', { name: '확인된 장소 2곳 공유' }));
  expect(await screen.findByText(/\/g\/my-list/)).toBeTruthy();
  expect(screen.queryByText(/링크를 복사했어요/)).toBeNull();
});
it('저장한 장소가 바뀌면 이미 연 근처 목록도 현재 보관함과 맞춘다', async () => {
  vi.stubGlobal('navigator', {
    geolocation: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 37.545, longitude: 127.056 } }) },
  });
  const {rerender} = render(<PlaceListTools captures={captures} />);
  fireEvent.click(screen.getByRole('button', { name: '근처 저장 장소 보기' }));
  expect(await screen.findByRole('list', {name:'근처 저장 장소'})).toBeTruthy();
  rerender(<PlaceListTools captures={captures.slice(1)} />);
  expect(screen.queryByRole('list', {name:'근처 저장 장소'})).toBeNull();
});
