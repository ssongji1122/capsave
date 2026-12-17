import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FREE_PLAN_FULL_LINE } from '@scrave/shared';
import { PersonalJournal } from '@/components/captures/PersonalJournal';
import { SAMPLE_CAPTURES } from '@/lib/sample-captures';
import { JournalCompose } from '@/components/captures/JournalCompose';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const owner = 'owner';
const items = SAMPLE_CAPTURES.slice(0, 2).map((c, i) => ({
  id: String(i + 1),
  createdAt: c.createdAt,
  title: c.title,
  note: c.summary,
  section: i === 0 ? ('places' as const) : ('questions' as const),
  src: c.imageUrl,
  capture: { ...c, id: i + 1, userId: owner },
}));
const props = { account: owner, items, onOpen: vi.fn(), onAdd: vi.fn(), save: vi.fn() };
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('첫 기록에만 사용법을 보이고 저장 창에서 사진 처리와 메모를 안내한다', () => {
  render(<PersonalJournal {...props} items={[]} />);
  expect(screen.getByText('그거, 어디에 저장했더라?')).toBeTruthy();
  expect(screen.queryByText(/Google Gemini/)).toBeNull();
  click('첫 기록 남기기');
  const sheet = screen.getByRole('dialog', { name: '기록 추가' });
  expect(within(sheet).getByText(/고른 사진만/)).toBeTruthy();
  expect(within(sheet).getByText(/Google Gemini/)).toBeTruthy();
  expect(within(sheet).getByLabelText('글이나 메모')).toBeTruthy();
  click('닫기');
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('저장 공간이 없으면 분석이나 업로드 전에 한도를 안내한다', () => {
  const save = vi.fn();
  render(<JournalCompose topics={[]} remaining={0} save={save} onSaved={vi.fn()} />);
  expect(screen.getByText(FREE_PLAN_FULL_LINE)).toBeTruthy();
  expect((screen.getByRole('button', { name: '저장하기' }) as HTMLButtonElement).disabled).toBe(true);
  expect(save).not.toHaveBeenCalled();
});
it('주제에서 갈 곳을 열어야 장소 도구가 보이고 위치는 요청하지 않는다', () => {
  const locate = vi.fn();
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: locate } });
  render(<PersonalJournal {...props} />);
  expect(screen.queryByText('그거, 어디에 저장했더라?')).toBeNull();
  click('주제');
  expect(screen.queryByText('근처 저장 장소 보기')).toBeNull();
  click('갈 곳 1개');
  expect(screen.getByRole('region', { name: '장소 목록 도구' })).toBeTruthy();
  expect(locate).not.toHaveBeenCalled();
  expect(screen.getByText('확인됨')).toBeTruthy();
  expect(screen.getByRole('button', { name: items[0].title })).toBeTruthy();
  click('뒤로');
  expect(screen.getByRole('button', { name: '갈 곳 1개' })).toBeTruthy();
});
it('사진에서 색을 뽑아 개수 없이 누른 색만 보고 전체로 돌아온다', async () => {
  vi.stubGlobal(
    'Image',
    class {
      decode() {
        return Promise.resolve();
      }
    },
  );
  const pixel = vi.fn().mockReturnValueOnce([200, 0, 0, 255]).mockReturnValue([0, 0, 200, 255]);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage() {},
    getImageData: () => ({ data: new Uint8ClampedArray(pixel()) }),
  } as unknown as CanvasRenderingContext2D);
  render(<PersonalJournal {...props} />);
  await screen.findByRole('button', { name: '내 팔레트' });
  click('내 팔레트');
  expect(screen.getByText('내가 좋아한 것들이 쌓이는 곳.')).toBeTruthy();
  const strip = screen.getByRole('group', { name: '색으로 찾기' });
  expect(strip.textContent).toBe('');
  expect(screen.queryByText(/빨강 1/)).toBeNull();
  click('빨강 계열');
  expect(screen.getByRole('button', { name: items[0].title })).toBeTruthy();
  expect(screen.queryByRole('button', { name: items[1].title })).toBeNull();
  click('전체 보기');
  expect(screen.getByRole('button', { name: items[1].title })).toBeTruthy();
});

it('상세에서 같은 분류로 이동해 저장한 기록을 다시 찾는다', () => {
  render(<PersonalJournal {...props} />);
  click(items[0].title);
  click('갈 곳 모아보기');
  expect(screen.getByRole('region', { name: '장소 목록 도구' })).toBeTruthy();
  expect(screen.getByRole('button', { name: items[0].title })).toBeTruthy();
});

it('메모가 있어도 검색한 단어가 나온 사진 속 문장을 보여 준다', () => {
  const capture = { ...items[0].capture, extractedText: '디자인 플러그인\n설치는 터미널에 한 줄씩 붙여넣기' };
  render(<PersonalJournal {...props} items={[{ ...items[0], capture }]} />);
  click('검색');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '터미널 디자인' } });
  expect(screen.getByRole('button', { name: items[0].title }).querySelector('mark')?.textContent).toBe('터미널');
});
