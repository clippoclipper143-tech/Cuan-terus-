import { LogOut } from 'lucide-react';
import { ActiveSection, UserProfile } from '../types';
import { formatNumber } from '../utils/format';

interface HeaderProps {
  activeSection: ActiveSection;
  totalUsers: number | null;
  user: UserProfile | null;
  onSelectSection: (section: ActiveSection) => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: ActiveSection; label: string; mobileLabel: string }[] = [
  { id: 'arena', label: 'Arena Klik', mobileLabel: 'Arena Klik' },
  { id: 'topup', label: 'Top Up QRIS', mobileLabel: 'QRIS' },
  { id: 'withdraw', label: 'Tarik Saldo', mobileLabel: 'Tarik Saldo' },
  { id: 'history', label: 'Riwayat', mobileLabel: 'Riwayat' },
];

export function Header({
  activeSection,
  totalUsers,
  user,
  onSelectSection,
  onLogout,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => user && onSelectSection('arena')}
          className="whitespace-nowrap shrink-0 font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
        >
          Cuan Terus
        </button>

        {/* Mobile Total Pengguna inline indicator */}
        <span className="md:hidden whitespace-nowrap shrink-0 text-xs font-medium text-slate-600">
          Pengguna:{' '}
          <strong className="font-mono font-semibold tabular-nums text-slate-900">
            {totalUsers !== null ? formatNumber(totalUsers) : '—'}
          </strong>
        </span>

        {/* Zone 2: Concise single-line navigation links (only when logged in) */}
        {user && (
          <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
                    isActive
                      ? 'text-emerald-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-emerald-600"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        )}

        {/* Zone 3: Desktop Total Pengguna + Account Actions */}
        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
          <span className="hidden md:inline whitespace-nowrap shrink-0 text-xs font-medium text-slate-600">
            Total Pengguna:{' '}
            <strong className="font-mono font-semibold tabular-nums text-slate-900">
              {totalUsers !== null ? formatNumber(totalUsers) : '—'}
            </strong>
          </span>
          {user && (
            <>
              <button
                type="button"
                onClick={() => onSelectSection('topup')}
                className="whitespace-nowrap shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 active:translate-y-px sm:px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                Top Up QRIS
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label={`Keluar dari akun ${user.name}`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline">{user.name} · Keluar</span>
                <span className="sm:hidden">Keluar</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile navigation strip — compact single row without truncation */}
      {user && (
        <nav
          aria-label="Navigasi seluler"
          className="flex md:hidden items-center justify-between border-t border-slate-100 px-2 py-1.5"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`min-h-[36px] flex-1 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.mobileLabel}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
