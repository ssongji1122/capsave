import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { it, expect, vi, afterEach, beforeEach } from 'vitest';
import { JournalCompose } from '../../components/captures/JournalCompose';
import { SAMPLE_CAPTURES } from '../../lib/sample-captures';
import { uploadCaptureFile } from '@/lib/capture-upload';
import { webcrypto } from 'node:crypto';

vi.mock('@/lib/capture-upload', () => ({ uploadCaptureFile: vi.fn() }));
const entry = { ...SAMPLE_CAPTURES[0], id: 7, imageUrl: '' };
const photo = (content: string) =>
  Object.assign(new File([content], content + '.png', { type: 'image/png' }), {
    arrayBuffer: async () => new TextEncoder().encode(content).buffer,
  });
const choose = (...files: File[]) =>
  fireEvent.change(screen.getByLabelText('사진이나 스크린샷'), { target: { files } });
const props = {
  topics: [],
  onDetail: vi.fn(),
  onSaved: vi.fn(),
  save: vi.fn(),
  edit: vi.fn(),
  existing: [entry],
};
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview');
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL() {
        return 'blob:preview';
      }
      static revokeObjectURL() {}
    },
  );
  vi.mocked(uploadCaptureFile).mockResolvedValue('owner/1.png');
  props.edit.mockResolvedValue(entry);
  props.save.mockResolvedValue(entry);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it('기존 기록의 제목과 메모, 링크를 보존하고 새 메모만 덧붙인다', async () => {
  render(<JournalCompose {...props} />);
  fireEvent.change(screen.getByLabelText('원문 링크'), { target: { value: entry.links[0] } });
  fireEvent.change(screen.getByLabelText('글이나 메모'), { target: { value: '한강 산책' } });
  fireEvent.click(screen.getByText('저장하기'));
  fireEvent.click(await screen.findByText('기존 기록에 덧붙이기'));
  await waitFor(() =>
    expect(props.edit).toHaveBeenCalledWith(
      entry.id,
      expect.objectContaining({ title: entry.title, summary: entry.summary + '\n\n한강 산책' }),
    ),
  );
  expect(props.save).not.toHaveBeenCalled();
});
it('원문만 있는 기록에 사진과 주제를 보태고 나머지 태그를 유지한다', async () => {
  render(<JournalCompose {...props} item={entry} />);
  fireEvent.click(screen.getByText('수정'));
  choose(photo('one'));
  fireEvent.change(screen.getByLabelText('주제'), { target: { value: '산책' } });
  fireEvent.click(screen.getByText('수정 저장'));
  await waitFor(() =>
    expect(props.edit).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ tags: ['산책', ...entry.tags.slice(1)], imageUrl: 'owner/1.png' }),
    ),
  );
  expect(props.save).not.toHaveBeenCalled();
});
it('여러 장 중 같은 파일은 제외하고 실패한 사진만 다시 저장한다', async () => {
  const old = {
    ...entry,
    imageUrl: 'owner/1_' + require('node:crypto').createHash('sha256').update('old').digest('hex') + '.png',
  };
  props.save.mockResolvedValueOnce(entry).mockRejectedValueOnce(Error('실패'));
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
  render(<JournalCompose {...props} existing={[old]} />);
  choose(photo('old'), photo('one'), photo('one'), photo('two'));
  fireEvent.click(await screen.findByText('2장 저장하기'));
  await screen.findByText('1장 다시 저장하기');
  expect(props.onSaved).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledWith('/api/upload', expect.objectContaining({ method: 'DELETE' }));
  fireEvent.click(screen.getByText('1장 다시 저장하기'));
  await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
  expect(vi.mocked(uploadCaptureFile).mock.calls.map(([file]) => file.name)).toEqual([
    'one.png',
    'two.png',
    'two.png',
  ]);
  expect(props.save.mock.calls.every(([, , enrich]) => enrich === false)).toBe(true);
});

it('선택을 바꿔도 저장할 사진 수와 제외한 수를 정확히 표시한다', async () => {
  render(<JournalCompose {...props} />);
  choose(photo('one'), photo('two'));
  fireEvent.click(await screen.findByRole('checkbox', { name: 'one.png' }));
  expect(screen.getByText('1장 선택 · 1장 제외')).toBeTruthy();
  expect(screen.getByText('1장 저장하기')).toBeTruthy();
});
it('열한 장은 올리지 않고 선택 한도를 알린다', async () => {
  render(<JournalCompose {...props} />);
  choose(...Array.from({ length: 11 }, (_, i) => photo(String(i))));
  expect((await screen.findByRole('alert')).textContent).toContain('10장');
  expect(uploadCaptureFile).not.toHaveBeenCalled();
});
it('메모 칸에 공개 주소 하나를 붙이면 가져오기를 끌 수 있다', async () => {
  render(<JournalCompose {...props} />);
  vi.stubGlobal('fetch', vi.fn());
  const url = 'https://www.instagram.com/reel/ExampleTest/';
  fireEvent.change(screen.getByLabelText('글이나 메모'), { target: { value: url } });
  fireEvent.click(screen.getByLabelText('공개 글과 대표 사진 가져오기'));
  fireEvent.click(screen.getByText('저장하기'));
  await waitFor(() => expect(props.save).toHaveBeenCalledWith(expect.objectContaining({ links: [url] }), ''));
  expect(fetch).not.toHaveBeenCalled();
});
it('새 메모가 없으면 같은 글을 덧붙이지 않는다', async () => {
  render(<JournalCompose {...props} />);
  fireEvent.change(screen.getByLabelText('글이나 메모'), { target: { value: entry.summary } });
  fireEvent.click(screen.getByText('저장하기'));
  await screen.findByText('기존 기록 열기');
  expect(screen.queryByText('기존 기록에 덧붙이기')).toBeNull();
});
it('처음에는 한 줄 메모와 사진, 링크만 보이고 제목과 주제는 펼쳐서 쓴다', async () => {
  render(<JournalCompose {...props} />);
  const note = screen.getByLabelText('글이나 메모');
  expect(note.getAttribute('placeholder')).toBe('링크나 짧은 메모를 남겨도 좋아요');
  const options = screen.getByText('제목과 주제 더하기').closest('details')!;
  expect(options.open).toBe(false);
  expect(options.contains(screen.getByLabelText('제목'))).toBe(true);
  expect(options.contains(screen.getByLabelText('주제'))).toBe(true);
  expect(options.contains(note)).toBe(false);
  expect(screen.queryByText('다시 보고 싶은 이유를 적어 보세요.')).toBeNull();
});
