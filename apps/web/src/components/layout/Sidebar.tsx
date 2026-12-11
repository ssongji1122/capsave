'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Plus, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { ARCHIVE_ADD_FORM, useArchiveCapacity } from './useArchiveCapacity';
import { showErrorToast } from '@/lib/notifications';
import { createClient } from '@/lib/supabase/browser';

const addHref = `/dashboard#${ARCHIVE_ADD_FORM}`;
const destinations = [
  ['/dashboard', '보관함'], ['/map', '지도'], ['/places', '장소 모아보기'],
  ['/guides', '동선 가이드'], ['/texts', '텍스트'], ['/import', '가져오기'], ['/settings', '설정'],
] as const;

export function VaultDestinations() {
  return <nav className="vault-links" aria-label="갈 곳">{destinations.slice(1).map(([href, label]) =>
    <Link key={href} href={href}>{label}</Link>)}</nav>;
}

export function ShellHeader({ path, children, add }: { path: string; children: ReactNode; add: ReactNode }) {
  const page = destinations.find(([href]) => href === path)?.[1] ?? '보관함';
  return <header className="vault-header">
    {(path === '/dashboard' || path === '/map') ? <h1 className="vault-mobile-title">{page}</h1> : <span className="vault-mobile-title">{page}</span>}
    <nav aria-label="주요 이동" className="vault-wide">{destinations.slice(0, 4).map(([href, label]) =>
      <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</nav>
    <div className="vault-header-actions">{children}
      <Link href="/settings" className="vault-wide">설정</Link>
      <span className="vault-wide">{add}</span>
    </div>
  </header>;
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { blockedReason } = useArchiveCapacity();
  const home = pathname === '/dashboard';
  const add = (icon: boolean) => <button type={home ? 'submit' : 'button'}
    form={home ? ARCHIVE_ADD_FORM : undefined} aria-label="캡처 추가" aria-disabled={!!blockedReason}
    aria-description={blockedReason || undefined} className={icon ? 'dock-add' : undefined}
    onClick={() => { if (!home) { if (blockedReason) showErrorToast(blockedReason); else router.push(addHref); } }}>
    {icon ? <Plus aria-hidden="true" /> : '캡처 추가'}
  </button>;

  return <>
    {!home && <ShellHeader path={pathname} add={add(false)}>
      <Link href="/dashboard#vault-tools">검색 · 분류 · 정렬</Link>
      {pathname === '/settings' && <button onClick={async () => {
        await createClient().auth.signOut();
        router.push('/login');
        router.refresh();
      }}>로그아웃</button>}
    </ShellHeader>}
    <nav aria-label="하단 메뉴" className="vault-dock">
      <Link href="/dashboard" aria-label="홈" aria-current={home ? 'page' : undefined}><Home aria-hidden="true" /></Link>
      {add(true)}
      <Link href="/settings" aria-label="마이" aria-current={pathname === '/settings' ? 'page' : undefined}><UserRound aria-hidden="true" /></Link>
    </nav>
  </>;
}
