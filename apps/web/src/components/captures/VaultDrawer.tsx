'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

export function VaultDrawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useModalFocusTrap(open, onClose);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    else if (!open && element?.open) element.close();
  }, [open]);

  return <dialog ref={dialog} id="vault-tools" className="vault-drawer" aria-label="보관함 도구"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div ref={content} className="vault-drawer-content">{children}
      <button className="vault-close" onClick={onClose}>닫기</button>
    </div>
  </dialog>;
}
