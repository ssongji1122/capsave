'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/browser';
import { Home, Plus, Map, Settings, LogOut } from 'lucide-react';

import { ARCHIVE_ADD_FORM, useArchiveCapacity } from './useArchiveCapacity';
import { showErrorToast } from '@/lib/notifications';
import styles from '../captures/EditorialArchive.module.css';

const addHref = `/dashboard#${ARCHIVE_ADD_FORM}`;
const navItems = [
  { href: '/dashboard', label: '보관함', icon: Home, description: 'my craves' },
  { href: addHref, label: '추가', icon: Plus, description: '캡처 추가하기' },
  { href: '/map', label: '지도', icon: Map, description: '저장한 장소' },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const { blockedReason } = useArchiveCapacity();

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const mobileTabs = navItems.filter(item => item.href !== addHref).map(({ href, label, icon: Icon }) => (
    <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
      className={`flex min-h-11 min-w-11 flex-col items-center justify-center text-xs ${pathname === href ? 'font-semibold text-primary' : 'text-text-tertiary'}`}>
      <Icon size={22} aria-hidden="true" />{label}
    </Link>
  ));

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-surface border-r border-border">
        <div className="p-6">
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-text-primary">
            <svg width="22" height="22" viewBox="0 0 100 100" aria-hidden="true">
              <path fill="var(--color-primary)" d="M28 22c10-12 30-12 38 0 14-6 28 6 24 22 10 10 6 30-10 34-4 12-22 16-32 8-12 8-30 2-32-12C2 66 0 46 12 40c-2-8 6-16 16-18z" />
              <ellipse cx="44" cy="46" rx="3.5" ry="4.5" fill="currentColor" />
              <ellipse cx="56" cy="46" rx="3.5" ry="4.5" fill="currentColor" />
            </svg>
            scrave
          </h1>
          <p className="text-xs text-text-secondary mt-1.5">scrap, save your crave</p>
        </div>
        <nav className="flex-1 px-3">
          {navItems.filter(item => pathname !== '/dashboard' || item.href !== addHref).map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl mb-1 transition-colors ${
                  isActive
                    ? 'bg-surface-elevated text-primary'
                    : 'text-text-secondary hover:bg-surface-elevated hover:text-text-primary'
                }`}
              >
                <Icon size={18} />
                <div>
                  <div className="font-semibold text-sm">{item.label}</div>
                  <div className="text-xs text-text-tertiary">{item.description}</div>
                </div>
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-border space-y-1">
          <Link
            href="/settings"
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
              pathname.startsWith('/settings')
                ? 'bg-surface-elevated text-primary'
                : 'text-text-secondary hover:bg-surface-elevated hover:text-text-primary'
            }`}
          >
            <Settings size={18} />
            <span className="font-semibold text-sm">설정</span>
          </Link>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-text-tertiary hover:bg-surface-elevated hover:text-text-secondary text-sm font-medium text-left transition-colors"
          >
            <LogOut size={18} />
            <span>로그아웃</span>
          </button>
        </div>
      </aside>

      {/* Mobile bottom tab bar */}
      <nav aria-label="하단 메뉴" className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="grid grid-cols-3 items-center justify-items-center py-1">
          {mobileTabs[0]}
          <button type={pathname === '/dashboard' ? 'submit' : 'button'} form={pathname === '/dashboard' ? ARCHIVE_ADD_FORM : undefined}
            aria-label="캡처 추가" aria-disabled={!!blockedReason} aria-description={blockedReason || undefined} className={styles.addButton}
            onClick={() => {
              if (pathname === '/dashboard') return;
              if (blockedReason) showErrorToast(blockedReason);
              else router.push(addHref);
            }}>
            <Plus aria-hidden="true" />
          </button>
          {mobileTabs[1]}
        </div>
      </nav>
    </>
  );
}
