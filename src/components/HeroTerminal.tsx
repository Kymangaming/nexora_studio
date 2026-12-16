import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { lazy, Suspense, useRef } from 'react';
import { EditableText } from '../lib/cmsContext.tsx';
import type { MarketAsset, MarketSummary, PageView } from '../types/market.ts';
import { formatChange, formatPrice, formatToman } from '../utils/formatters.ts';

const HeroBackground3D = lazy(() =>
  import('./three/HeroBackground3D.tsx').then((m) => ({ default: m.HeroBackground3D }))
);
const MarketGlobe3D = lazy(() =>
  import('./three/MarketGlobe3D.tsx').then((m) => ({ default: m.MarketGlobe3D }))
);

interface HeroTerminalProps {
  theme: 'dark' | 'light';
  summary: MarketSummary | null;
  assets: MarketAsset[];
  isAdmin?: boolean;
  onSelectAsset: (assetId: string) => void;
  onNavigate: (page: PageView) => void;
}

export function HeroTerminal({
  theme,
  summary,
  assets,
  isAdmin = false,
  onSelectAsset,
  onNavigate,
}: HeroTerminalProps) {
  const pointerNormRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointerNormRef.current = {
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: ((e.clientY - rect.top) / rect.height) * 2 - 1,
    };
  }

  function handlePointerLeave() {
    pointerNormRef.current = { x: 0, y: 0 };
  }

  const btcAsset = assets.find((a) => a.id === 'btc-usd');
  const usdAsset = assets.find((a) => a.id === 'usd-irr');
  const goldAsset = assets.find((a) => a.id === 'gold-18k');
  const coinAsset = assets.find((a) => a.id === 'coin-emami');

  const heroCards = [
    {
      id: 'usd-irr',
      label: 'دلار آزاد تهران (TGJU)',
      value: summary ? `${formatToman(summary.usdToman)} تومان` : '---',
      change: usdAsset?.change24h ?? 0,
      note: 'مرجع پایش نرخ نقدی',
    },
    {
      id: 'gold-18k',
      label: 'طلای ۱۸ عیار (گرم)',
      value: summary ? `${formatToman(summary.gold18kToman)} تومان` : '---',
      change: goldAsset?.change24h ?? 0,
      note: 'نرخ لحظه‌ای اتحادیه و انس',
    },
    {
      id: 'coin-emami',
      label: 'سکه امامی و حباب ذاتی',
      value: summary ? `${formatToman(summary.emamiCoinToman)} تومان` : '---',
      change: coinAsset?.change24h ?? 0,
      note: summary ? `حباب واقعی: ${summary.emamiBubblePercent >= 0 ? '+' : ''}${summary.emamiBubblePercent}%` : 'در حال محاسبه',
    },
    {
      id: 'btc-usd',
      label: 'بیت‌کوین / شکاف تتر',
      value: btcAsset ? formatPrice(btcAsset.price, 'دلار') : '---',
      change: btcAsset?.change24h ?? 0,
      note: summary ? `تتر ${formatToman(summary.usdtToman)} ت (${summary.usdtUsdSpreadPercent >= 0 ? '+' : ''}${summary.usdtUsdSpreadPercent}%)` : 'داده زنده جهانی',
    },
  ];

  return (
    <section
      id="top"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative overflow-hidden border-b border-neutral-200 dark:border-white/10"
    >
      <Suspense fallback={null}>
        <HeroBackground3D theme={theme} pointerNormRef={pointerNormRef} />
      </Suspense>
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-[#F6F7F9]/35 to-[#F6F7F9]/90 dark:via-[#090B0E]/25 dark:to-[#090B0E]/90"
      />
      <div className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-6 pt-8 pb-10 lg:pt-12 lg:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <EditableText
                as="p"
                id="hero.eyebrow"
                className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-4"
              />

              <EditableText
                as="h1"
                id="hero.title"
                className="font-extrabold tracking-tight text-neutral-950 dark:text-white leading-[1.2] mb-5"
                style={{ fontSize: 'clamp(2.1rem, 3.5vw, 3.3rem)', textWrap: 'balance' }}
              />

              <EditableText
                as="p"
                id="hero.subtitle"
                className="text-base text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-xl mb-8"
              />

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#markets"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0"
                >
                  <EditableText id="hero.ctaPrimary" />
                  <ArrowDownLeft className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('academy')}
                  className="inline-flex items-center justify-center px-5 py-3 text-sm font-medium rounded-lg border border-neutral-300 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200/50 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <EditableText id="hero.ctaSecondary" />
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="inline-flex items-center justify-center px-4 py-3 text-sm font-medium rounded-lg border border-neutral-300 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200/50 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    داشبورد مدیریت
                  </button>
                )}
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-neutral-200 dark:border-white/10 grid grid-cols-3 gap-6">
              <div>
                <div className="font-mono-num text-xl font-semibold text-neutral-950 dark:text-white text-right">
                  {summary?.totalAssets ?? 24}
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  نماد فعال تحت پایش
                </div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-semibold text-neutral-950 dark:text-white text-right">
                  45s
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  به‌روزرسانی از منابع معتبر
                </div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-semibold text-[#9A742B] dark:text-[#D4A853] text-right">
                  0%
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  صرفاً مرجع نرخ (بدون معامله)
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Suspense
              fallback={
                <div className="h-full min-h-[340px] lg:min-h-[430px] rounded-xl border border-neutral-200 dark:border-white/10 bg-[#090B0E] flex items-center justify-center">
                  <span className="text-xs text-neutral-400">در حال آماده‌سازی نمای سه‌بعدی...</span>
                </div>
              }
            >
              <MarketGlobe3D
                emamiBubblePercent={summary?.emamiBubblePercent ?? 0}
                usdtUsdSpreadPercent={summary?.usdtUsdSpreadPercent ?? 0}
                advancingCount={summary?.advancingCount ?? 12}
                decliningCount={summary?.decliningCount ?? 8}
              />
            </Suspense>
          </div>
        </div>

        {/* Full-width 4-column Key Market Strip */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {heroCards.map((card) => {
            const isUp = card.change >= 0;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectAsset(card.id)}
                className="text-right p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] hover:border-[#D4A853]/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
                    {card.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono-num text-xs font-medium ${
                      isUp
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isUp ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                    )}
                    {formatChange(card.change)}
                  </span>
                </div>
                <div className="font-mono-num text-lg font-bold text-neutral-950 dark:text-white text-right">
                  {card.value}
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 flex items-center justify-between">
                  <span>{card.note}</span>
                  <span className="text-[#9A742B] dark:text-[#D4A853] opacity-0 group-hover:opacity-100 transition-opacity">
                    نمودار
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
