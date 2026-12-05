'use client';

import { useEffect } from 'react';
import Link from 'next/link';

interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** 화면을 그리다 오류가 나도 흰 화면 대신 돌아갈 길을 보여 줍니다. */
export default function AppError({ error, reset }: AppErrorProps) {
  useEffect(() => {
    console.error('[app-error]', error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-text-primary">
      <div className="w-full max-w-sm text-center">
        <h1 className="text-xl font-bold">화면을 표시하지 못했습니다</h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          저장한 캡처는 그대로 있습니다. 다시 시도해도 같으면 보관함으로 돌아가 주세요.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/dashboard" className="rounded-xl bg-surface-elevated px-6 py-2.5 font-medium text-text-secondary">
            보관함으로
          </Link>
          <button onClick={reset} className="rounded-xl bg-primary px-6 py-2.5 font-semibold text-black">
            다시 시도
          </button>
        </div>
      </div>
    </div>
  );
}
