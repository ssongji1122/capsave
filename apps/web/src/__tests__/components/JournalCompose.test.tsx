import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { JournalCompose } from '../../components/captures/JournalCompose';
import { SAMPLE_CAPTURES } from '../../lib/sample-captures';
afterEach(cleanup);
it('메모만 저장하고 원본 파일이 없을 때는 업로드하지 않는다', async () => {
  const save = vi.fn().mockResolvedValue(SAMPLE_CAPTURES[0]),
    onSaved = vi.fn();
  render(<JournalCompose save={save} topics={[]} onDetail={vi.fn()} onSaved={onSaved} />);
  fireEvent.change(screen.getByLabelText('글이나 메모'), { target: { value: '퇴근 후 #한강 산책' } });
  fireEvent.click(screen.getByText('저장하기'));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ tags: ['한강'] }), '');
});
it('삭제 후 확정 전 복구할 수 있고 링크로 원문을 연다', async () => {
  const remove = vi.fn(),
    edit = vi.fn();
  render(
    <JournalCompose
      item={{ ...SAMPLE_CAPTURES[0], id: 2, links: ['https://example.org/place'] }}
      edit={edit}
      remove={remove}
      topics={[]}
      onDetail={vi.fn()}
      onSaved={vi.fn()}
    />,
  );
  expect(screen.getByRole('link', { name: /원문 열기/ }).getAttribute('href')).toBe(
    'https://example.org/place',
  );
  fireEvent.click(screen.getByText('삭제'));
  fireEvent.click(screen.getByText('복구'));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('수정'));
  fireEvent.change(screen.getByLabelText('제목'), { target: { value: '고친 제목' } });
  fireEvent.click(screen.getByText('수정 저장'));
  await waitFor(() =>
    expect(edit).toHaveBeenCalledWith(2, expect.objectContaining({ title: '고친 제목' })),
  );
});
it('독서등 원문과 가격 비교를 다른 링크로 연다', () => {
  const url = 'https://example.org/lamp';
  render(
    <JournalCompose
      item={{
        ...SAMPLE_CAPTURES[0],
        id: 2,
        category: 'text',
        title: '창가 독서등',
        summary: '가격 비교 #거실',
        extractedText: '',
        places: [],
        tags: [],
        links: [url],
      }}
      topics={[]}
      onDetail={vi.fn()}
      onSaved={vi.fn()}
    />,
  );
  expect(screen.getByRole('link', { name: /원문 열기/ }).getAttribute('href')).toBe(url);
  const comparison = screen.getByRole('link', { name: /가격 비교/ }) as HTMLAnchorElement;
  expect(new URL(comparison.href).searchParams.get('query')).toBe('창가 독서등');
});
