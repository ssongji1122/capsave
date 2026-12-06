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

it('leaves the clipboard alone while typing or while another window is open', () => {
  const select = vi.fn();
  const file = new File(['photo'], 'photo.png', { type: 'image/png' });
  const clipboardData = { items: [{ type: file.type, getAsFile: () => file }] };
  render(<><UploadZone archive onImageSelected={select} /><textarea aria-label="메모" /></>);
  fireEvent.paste(screen.getByLabelText('메모'), { clipboardData });
  expect(select).not.toHaveBeenCalled();
  const modal = document.createElement('div');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  document.body.appendChild(modal);
  fireEvent.paste(document.body, { clipboardData });
  expect(select).not.toHaveBeenCalled();
  modal.remove();
  fireEvent.paste(document.body, { clipboardData });
  expect(select).toHaveBeenCalledWith(file);
});
