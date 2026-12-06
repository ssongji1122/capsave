import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { UploadZone } from '@/components/upload/UploadZone';

afterEach(cleanup);

it('validates dropped photos anywhere and blocks clipboard and picker input at capacity', () => {
  const select = vi.fn();
  const file = new File(['photo'], 'photo.png', { type: 'image/png' });
  const view = render(<UploadZone archive onImageSelected={select} />);
  fireEvent.drop(document.body, { dataTransfer: { files: [file], types: ['Files'] } });
  expect(select).toHaveBeenCalledWith(file);
  fireEvent.drop(document.body, { dataTransfer: { files: [new File([], 'empty.png')], types: ['Files'] } });
  expect(screen.getByRole('alert').textContent).toContain('빈 파일');
  const paste = () => fireEvent.paste(document.body, { clipboardData: { items: [{ type: file.type, getAsFile: () => file }] } });
  paste();
  expect(select).toHaveBeenCalledTimes(2);
  view.rerender(<UploadZone archive blockedReason="저장 한도에 도달했어요." onImageSelected={select} />);
  paste();
  fireEvent.drop(document.body, { dataTransfer: { files: [file], types: ['Files'] } });
  fireEvent.change(view.container.querySelector('input')!, { target: { files: [file] } });
  expect(select).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('alert').textContent).toContain('한도');
});
