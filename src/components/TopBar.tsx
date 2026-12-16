import { LogIn, LogOut, Menu, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { EditableText, useCms } from '../lib/cmsContext.tsx';
import type { PageView } from '../types/market.ts';

interface TopBarProps {
  activePage: PageView;
  planTier: 'free' | 'pro' | 'business';
  isAdmin: boolean;
  userEmail: string | null;
  userName: string | null;
  authLoading: boolean;
  onNavigate: (page: PageView) => void;
  onUpgradeClick: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const PUBLIC_NAV_ITEMS: { id: PageView; cmsKey: string; label: string }[] = [
  { id: 'terminal', cmsKey: 'nav.terminal', label: 'پایانه بازار' },
  { id: 'analytics', cmsKey: 'nav.analytics', label: 'تحلیل و پورتفو' },
  { id: 'academy', cmsKey: 'nav.academy', label: 'آکادمی آموزش' },
  { id: 'monetization', cmsKey: 'nav.monetization', label: 'کسب درآمد و API' },
];

export function TopBar({
  activePage,
  planTier,
  isAdmin,
  userEmail,
  userName,
  authLoading,
  onNavigate,
  onUpgradeClick,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { editMode, setEditMode } = useCms();

  const navItems: { id: PageView; cmsKey?: string; label: string }[] = isAdmin
    ? [...PUBLIC_NAV_ITEMS, { id: 'admin' as PageView, label: 'پنل مدیریت' }]
    : PUBLIC_NAV_ITEMS;

  function handleSelect(page: PageView) {
    onNavigate(page);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const shortAccountLabel = (userName || userEmail?.split('@')[0] || 'حساب کاربری').slice(0, 18);
  const ctaLabel =
    planTier === 'business'
      ? 'میز تجاری فعال'
      : planTier === 'pro'
        ? 'اشتراک پرو فعال'
        : 'ارتقا به نسخه پرو';

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 dark:border-white/10 bg-[#F6F7F9]/95 dark:bg-[#090B0E]/95">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single clean brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('terminal')}
          className="text-xl font-extrabold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <EditableText id="brand.name" fallback="NEXORA" />
        </button>

        {/* Zone 2: 5 concise single-line page links */}
        <nav
          aria-label="ناوبری اصلی"
          className="hidden lg:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                  isActive
                    ? 'text-neutral-950 dark:text-white border-[#D4A853] font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 border-transparent hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {item.cmsKey ? (
                  <EditableText id={item.cmsKey} fallback={item.label} />
                ) : (
                  item.label
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Auth & primary Pro CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setEditMode(!editMode)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                editMode
                  ? 'border-[#D4A853] bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853]'
                  : 'border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-200 hover:border-[#D4A853]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{editMode ? 'پایان ویرایش متن' : 'ویرایش متن (CMS)'}</span>
            </button>
          )}
          {userEmail ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authLoading}
              title={`خروج از ${userEmail}`}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-200 hover:border-rose-400/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <span className="max-w-[110px] truncate">{shortAccountLabel}</span>
              <LogOut className="w-3.5 h-3.5 text-neutral-500" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-200 hover:border-[#D4A853] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 text-[#D4A853]" />
              <span>{authLoading ? 'در حال ورود...' : 'ورود گوگل'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onUpgradeClick}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {ctaLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'بستن منو' : 'باز کردن منو'}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-neutral-200 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#090B0E] px-4 py-4 space-y-1.5">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full text-right py-2.5 px-3 rounded-lg text-sm font-medium cursor-pointer ${
                activePage === item.id
                  ? 'bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853]'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-white/5'
              }`}
            >
              {item.label}
            </button>
          ))}
          {userEmail ? (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignOut();
              }}
              className="w-full py-2.5 px-4 text-sm font-medium rounded-lg border border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-200 cursor-pointer"
            >
              خروج ({shortAccountLabel})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignIn();
              }}
              className="w-full py-2.5 px-4 text-sm font-medium rounded-lg border border-neutral-200 dark:border-white/15 text-neutral-800 dark:text-neutral-100 cursor-pointer"
            >
              ورود با حساب گوگل
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onUpgradeClick();
            }}
            className="w-full mt-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] cursor-pointer"
          >
            {ctaLabel}
          </button>
        </div>
      )}
    </header>
  );
}
