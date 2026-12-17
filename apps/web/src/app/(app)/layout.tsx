import { CapturesProvider } from '@/contexts/CapturesContext';
import { GuestCapturesProvider } from '@/contexts/GuestCapturesContext';
import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext';
import { Cormorant_Garamond, Noto_Serif_KR } from 'next/font/google';
import { Sidebar } from '@/components/layout/Sidebar';
import { GuestMigration } from '@/components/auth/GuestMigration';

const cormorant = Cormorant_Garamond({ weight: ['300', '400'], subsets: ['latin'], variable: '--vault-cormorant', display: 'swap' });
const noto = Noto_Serif_KR({ weight: ['300', '400'], preload: false, variable: '--vault-noto', display: 'swap' });

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <UserPreferencesProvider>
      <CapturesProvider>
        <GuestCapturesProvider>
          <GuestMigration />
          <div className={`vault-shell ${cormorant.variable} ${noto.variable}`}>
            <Sidebar />
            <main className="vault-main min-w-0">
              {children}
            </main>
          </div>
        </GuestCapturesProvider>
      </CapturesProvider>
    </UserPreferencesProvider>
  );
}
