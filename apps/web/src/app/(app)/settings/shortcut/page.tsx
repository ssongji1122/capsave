'use client';

import { useMemo } from 'react';
import { useCaptures } from '@/contexts/CapturesContext';
import { ShortcutSetup } from '@/components/captures/ShortcutSetup';
import { shortcutConnection } from '@/lib/shortcut-connection';

export default function ShortcutPage() {
  const { accountId, isAuthReady } = useCaptures();
  const api = useMemo(() => (accountId ? shortcutConnection(accountId) : null), [accountId]);
  if (!isAuthReady)
    return (
      <p role="status" className="p-6">
        연결 상태를 확인하고 있어요.
      </p>
    );
  if (!api)
    return (
      <a className="block p-6" href="/login?next=%2Fsettings%2Fshortcut">
        로그인하고 연결하기
      </a>
    );
  return <ShortcutSetup key={accountId} api={api} />;
}
