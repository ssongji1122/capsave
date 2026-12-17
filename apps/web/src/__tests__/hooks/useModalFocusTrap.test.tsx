import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

function Sheet() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const ref = useModalFocusTrap(open, () => setOpen(false));
  return <>
    <button onClick={() => setOpen(true)}>열기</button>
    {open && <div ref={ref} role="dialog">
      <button>처음</button><button onClick={() => setCount(count + 1)}>마지막 {count}</button>
    </div>}
  </>;
}
afterEach(cleanup);

it('keeps focus when a sheet updates, cycles Tab, and restores the trigger on Escape', () => {
  render(<Sheet />);
  const trigger = screen.getByText('열기');
  trigger.focus();
  fireEvent.click(trigger);
  expect(document.activeElement).toBe(screen.getByText('처음'));
  fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
  const last = screen.getByText('마지막 0');
  expect(document.activeElement).toBe(last);
  fireEvent.click(last);
  expect(document.activeElement).toBe(screen.getByText('마지막 1'));
  fireEvent.keyDown(document, { key: 'Tab' });
  expect(document.activeElement).toBe(screen.getByText('처음'));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
