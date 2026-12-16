import {
  ArrowDownLeft,
  ArrowUpRight,
  Moon,
  RefreshCw,
  Search,
  Star,
  Sun,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MarketAsset, MarketCategory } from '../types/market.ts';
import { formatChange, formatPersianTime, formatPrice, MARKET_LABELS } from '../utils/formatters.ts';

interface MarketsTableProps {
  assets: MarketAsset[];
  loading: boolean;
  error: string | null;
  selectedAssetId: string | null;
  watchlistIds: string[];
  theme: 'dark' | 'light';
  lastSync: string | null;
  upstreamStatus: 'live' | 'cached_fallback' | null;
  onToggleTheme: () => void;
  onRefresh: () => void;
  onSelectAsset: (assetId: string) => void;
  onToggleWatch: (assetId: string) => void;
}

const CATEGORIES: (MarketCategory | 'all')[] = [
  'all',
  'fx',
  'gold',
  'crypto',
  'tse',
  'commodities',
];

function MiniSparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const w = 88;
  const h = 26;
  const path = data
    .map((v, idx) => {
      const x = (idx / (data.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <path
        d={path}
        fill="none"
        stroke={positive ? '#10B981' : '#EF4444'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MarketsTable({
  assets,
  loading,
  error,
  selectedAssetId,
  watchlistIds,
  theme,
  lastSync,
  upstreamStatus,
  onToggleTheme,
  onRefresh,
  onSelectAsset,
  onToggleWatch,
}: MarketsTableProps) {
  const [activeCategory, setActiveCategory] = useState<MarketCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'gainers' | 'losers'>('default');

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = assets.filter((item) => {
      const matchesCat = activeCategory === 'all' || item.market === activeCategory;
      const matchesQuery =
        !q ||
        item.nameFa.toLowerCase().includes(q) ||
        item.symbol.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });

    if (sortBy === 'gainers') {
      list = [...list].sort((a, b) => b.change24h - a.change24h);
    } else if (sortBy === 'losers') {
      list = [...list].sort((a, b) => a.change24h - b.change24h);
    }

    return list;
  }, [assets, activeCategory, searchQuery, sortBy]);

  return (
    <div className="space-y-4">
      {/* Workspace Toolbar (Theme toggle, Refresh, Search, Category Filters) */}
      <div className="flex flex-col gap-4 p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/5 overflow-x-auto max-w-full">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {MARKET_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>به‌روزرسانی</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'تغییر به حالت روز' : 'تغییر به حالت شب'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'حالت روز' : 'حالت شب'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی نماد یا نام دارایی (مثلاً دلار، سکه، BTC، فولاد)..."
              className="w-full pr-9 pl-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#D4A853]"
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="sort-select" className="text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
              مرتب‌سازی:
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'default' | 'gainers' | 'losers')}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#D4A853]"
            >
              <option value="default">ترتیب پیش‌فرض بازار</option>
              <option value="gainers">بیشترین رشد ۲۴ ساعته</option>
              <option value="losers">بیشترین افت ۲۴ ساعته</option>
            </select>

            {lastSync && (
              <span className="hidden md:inline text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                {upstreamStatus === 'live' ? 'همگام‌سازی زنده' : 'نرخ مرجع پایدار'} · {formatPersianTime(lastSync)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] overflow-hidden">
        {error ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] cursor-pointer"
            >
              تلاش مجدد
            </button>
          </div>
        ) : loading && assets.length === 0 ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-11 rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse"
              />
            ))}
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              نمادی با این مشخصات در جدول یافت نشد.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
              className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] hover:underline cursor-pointer"
            >
              پاک کردن فیلترها
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-white/10 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-4 w-10">دیدهبان</th>
                  <th className="py-3 px-4">دارایی و نماد</th>
                  <th className="py-3 px-4 text-left">آخرین نرخ</th>
                  <th className="py-3 px-4 text-left">تغییر ۲۴س</th>
                  <th className="py-3 px-4 hidden md:table-cell">روند ۲۴س</th>
                  <th className="py-3 px-4 hidden lg:table-cell">منبع و شفافیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-white/10 text-sm">
                {filteredAssets.map((item) => {
                  const isSelected = item.id === selectedAssetId;
                  const isWatched = watchlistIds.includes(item.id);
                  const isUp = item.change24h >= 0;

                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectAsset(item.id)}
                      className={`h-12 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4A853]/10 dark:bg-[#D4A853]/10'
                          : 'hover:bg-neutral-50 dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <td
                        className="px-4 py-2.5"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWatch(item.id);
                        }}
                      >
                        <button
                          type="button"
                          aria-label={isWatched ? 'حذف از دیدهبان' : 'افزودن به دیدهبان'}
                          className="p-1.5 rounded-md hover:bg-neutral-200/60 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              isWatched
                                ? 'text-[#D4A853] fill-[#D4A853]'
                                : 'text-neutral-400 dark:text-neutral-500'
                            }`}
                          />
                        </button>
                      </td>

                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-neutral-950 dark:text-white leading-tight">
                          {item.nameFa}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 flex items-center gap-1.5">
                          <span className="font-mono-num">{item.symbol}</span>
                          <span aria-hidden="true">·</span>
                          <span>{MARKET_LABELS[item.market]}</span>
                        </div>
                      </td>

                      <td className="px-4 py-2.5 text-left">
                        <div className="font-mono-num font-semibold text-neutral-950 dark:text-white">
                          {formatPrice(item.price, item.unit)}
                        </div>
                        {item.unit !== 'دلار' && (
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {item.unit}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-2.5 text-left">
                        <span
                          className={`inline-flex items-center justify-end gap-0.5 font-mono-num text-xs font-semibold ${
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
                          {formatChange(item.change24h)}
                        </span>
                      </td>

                      <td className="px-4 py-2.5 hidden md:table-cell">
                        <MiniSparkline data={item.sparkline} positive={isUp} />
                      </td>

                      <td className="px-4 py-2.5 hidden lg:table-cell text-xs text-neutral-500 dark:text-neutral-400">
                        {item.sourceLabel} · {item.volumeLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
