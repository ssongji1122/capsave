'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ImagePlus, Palette, Search } from 'lucide-react';
import { OAuthButtons } from '@/components/auth/OAuthButtons';
import { getAuthCallbackNextPath } from '@/lib/auth-redirect';
import { APP_NAME_KO, ACCOUNT_PLAN_LINE, ARCHIVE_PROMISE, LAUNCH_TAGLINE } from '@scrave/shared';

export default function LoginForm() {
  const preview = process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview';
  const searchParams = useSearchParams();
  const nextPath = getAuthCallbackNextPath(searchParams.get('next'));

  return (
    <div className="min-h-screen bg-background px-4 py-8 text-text-primary sm:px-6">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="hidden lg:block">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-primary-border bg-primary-surface">
              <ImagePlus size={21} className="text-primary" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold text-primary">Scrave <span className="text-xl font-semibold text-text-secondary">{APP_NAME_KO}</span></h1>
              <p className="text-xs text-text-tertiary" style={{ fontFamily: 'var(--font-label)' }}>PERSONAL ARCHIVE</p>
            </div>
          </div>
          <h2 className="max-w-sm text-3xl font-extrabold leading-tight text-text-primary">
            {LAUNCH_TAGLINE}
          </h2>
          <p className="mt-3 max-w-sm text-sm text-text-secondary">{ARCHIVE_PROMISE}</p>
          <p className="mt-3 max-w-sm text-sm text-text-secondary">{ACCOUNT_PLAN_LINE}</p>
          <div className="mt-8 space-y-3">
            <div className="flex items-center gap-3 rounded-3xl border border-place-border bg-place-surface p-4">
              <ImagePlus size={20} className="text-place-accent" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-text-primary">모으기</p>
                <p className="text-xs text-text-tertiary">캡처와 사진, 링크와 메모</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-3xl border border-text-border bg-text-surface p-4">
              <Search size={20} className="text-text-accent" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-text-primary">다시 찾기</p>
                <p className="text-xs text-text-tertiary">주제별로 보거나 단어로 검색하기</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-3xl border border-primary-border bg-primary-surface p-4">
              <Palette size={20} className="text-primary" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-text-primary">취향 보기</p>
                <p className="text-xs text-text-tertiary">모아 둔 사진으로 만든 내 팔레트</p>
              </div>
            </div>
          </div>
        </section>

        <div className="w-full max-w-md justify-self-center rounded-3xl border border-border bg-surface p-5 sm:p-6">
          <div className="mb-7 text-center lg:hidden">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary-border bg-primary-surface">
              <ImagePlus size={22} className="text-primary" aria-hidden="true" />
            </div>
            <h1 className="text-3xl font-extrabold text-primary">Scrave <span className="text-xl font-semibold text-text-secondary">{APP_NAME_KO}</span></h1>
            <p className="mt-1 text-sm text-text-secondary [text-wrap:balance]">{LAUNCH_TAGLINE}</p>
            <p className="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-text-secondary [text-wrap:balance]">{ARCHIVE_PROMISE}</p>
            <p className="mt-2 text-xs text-text-tertiary">{ACCOUNT_PLAN_LINE}</p>
          </div>

          <div className="mb-6 hidden lg:block">
            <p className="text-xs font-semibold text-primary" style={{ fontFamily: 'var(--font-label)' }}>SIGN IN</p>
            <h2 className="mt-1 text-2xl font-bold text-text-primary">로그인</h2>
          </div>

          <OAuthButtons nextPath={nextPath} />

          <p className="text-text-tertiary text-center text-xs mt-6">
            소셜 계정으로 로그인하면 자동으로 계정이 생성됩니다.
          </p>

          <Link
            href="/"
            className="mt-3 block w-full text-center text-sm text-text-tertiary transition-colors hover:text-primary"
          >
            {preview ? '스크레이브 사용법' : '← 체험하기'}
          </Link>
        </div>
      </div>
    </div>
  );
}
