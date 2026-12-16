import { BellPlus, ExternalLink, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { HistoryPoint, MarketAsset, TimeRange } from '../types/market.ts';
import { formatChange, formatPersianTime, formatPrice, formatToman, MARKET_LABELS } from '../utils/formatters.ts';

interface InteractiveMarketChartProps {
  asset: MarketAsset | null;
  isWatched: boolean;
  onToggleWatch: (assetId: string) => void;
  onOpenAlertModal: (asset: MarketAsset) => void;
  onPartnerClick: (asset: MarketAsset) => void;
}

const RANGES: { id: TimeRange; label: string }[] = [
  { id: '1D', label: '۲۴ ساعت' },
  { id: '1W', label: '۱ هفته' },
  { id: '1M', label: '۱ ماه' },
  { id: '1Y', label: '۱ سال' },
];

export function InteractiveMarketChart({
  asset,
  isWatched,
  onToggleWatch,
  onOpenAlertModal,
  onPartnerClick,
}: InteractiveMarketChartProps) {
  const [range, setRange] = useState<TimeRange>('1D');
  const [points, setPoints] = useState<HistoryPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!asset) return;
    let cancelled = false;
    setLoading(true);
    setHoverIdx(null);

    fetch(`/api/markets/${encodeURIComponent(asset.id)}/history?range=${range}`)
      .then((res) => res.json())
      .then((data: { points?: HistoryPoint[] }) => {
        if (!cancelled && Array.isArray(data.points)) {
          setPoints(data.points);
        }
      })
      .catch(() => {
        if (!cancelled) setPoints([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [asset?.id, range]);

  if (!asset) {
    return (
      <div className="p-8 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-center text-sm text-neutral-500">
        برای مشاهده نمودار تحلیلی، یکی از نمادهای جدول را انتخاب کنید.
      </div>
    );
  }

  const width = 760;
  const height = 250;
  const padX = 12;
  const padY = 18;

  const values = points.map((p) => p.price);
  const minVal = values.length ? Math.min(...values) : asset.low24h;
  const maxVal = values.length ? Math.max(...values) : asset.high24h;
  const span = maxVal - minVal || 1;

  const coords = points.map((p, idx) => {
    const x = padX + (idx / Math.max(points.length - 1, 1)) * (width - padX * 2);
    const y = padY + (1 - (p.price - minVal) / span) * (height - padY * 2);
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath = coords.length
    ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`
    : '';

  const isPositive = asset.change24h >= 0;
  const strokeColor = isPositive ? '#10B981' : '#EF4444';
  const activeCoord = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;
  const displayedPrice = activeCoord ? activeCoord.point.price : asset.price;

  const bubblePercent =
    asset.intrinsicValue && asset.intrinsicValue > 0
      ? Number((((asset.price - asset.intrinsicValue) / asset.intrinsicValue) * 100).toFixed(2))
      : null;

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-neutral-200 dark:border-white/10">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
            <span>{MARKET_LABELS[asset.market]}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{asset.symbol}</span>
            <span aria-hidden="true">·</span>
            <span>{asset.sourceLabel}</span>
          </div>
          <h3 className="text-xl font-bold text-neutral-950 dark:text-white">
            {asset.nameFa}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleWatch(asset.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isWatched
                ? 'border-[#D4A853] bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853]'
                : 'border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isWatched ? 'fill-current' : ''}`} />
            <span>{isWatched ? 'در دیدهبان' : 'افزودن به دیدهبان'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAlertModal(asset)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BellPlus className="w-3.5 h-3.5" />
            <span>ثبت هشدار قیمت</span>
          </button>

          <button
            type="button"
            onClick={() => onPartnerClick(asset)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{asset.partnerActionLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Price & Range Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-4">
        <div className="flex items-baseline gap-3">
          <span className="font-mono-num text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white">
            {formatPrice(displayedPrice, asset.unit)}
          </span>
          {asset.unit !== 'دلار' && (
            <span className="text-xs text-neutral-500 dark:text-neutral-400">{asset.unit}</span>
          )}
          <span
            className={`font-mono-num text-sm font-semibold ${
              isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatChange(asset.change24h)}
          </span>
          {activeCoord && (
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              زمان: {activeCoord.point.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/5">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                range === item.id
                  ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive SVG Chart */}
      <div className="relative w-full h-[250px] select-none">
        {loading ? (
          <div className="w-full h-full rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse" />
        ) : coords.length > 0 ? (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full overflow-visible"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={`grad-${asset.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.26" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0.2, 0.5, 0.8].map((ratio) => {
              const y = padY + ratio * (height - padY * 2);
              return (
                <line
                  key={ratio}
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-neutral-200 dark:text-white/5"
                  strokeDasharray="3 4"
                />
              );
            })}

            <path d={areaPath} fill={`url(#grad-${asset.id})`} />
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {activeCoord && (
              <g>
                <line
                  x1={activeCoord.x}
                  x2={activeCoord.x}
                  y1={padY}
                  y2={height - padY}
                  stroke="#D4A853"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r="5"
                  fill={strokeColor}
                  stroke="#090B0E"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* Interactive hover hit zones */}
            {coords.map((c, idx) => {
              const sliceW = (width - padX * 2) / Math.max(coords.length, 1);
              return (
                <rect
                  key={idx}
                  x={c.x - sliceW / 2}
                  y={0}
                  width={sliceW}
                  height={height}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              );
            })}
          </svg>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-neutral-500">
            داده‌ای برای بازه انتخاب‌شده دریافت نشد.
          </div>
        )}
      </div>

      {/* Bottom Stats Strip */}
      <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block mb-1">بیشترین ۲۴ ساعت</span>
          <span className="font-mono-num font-semibold text-neutral-900 dark:text-white">
            {formatPrice(asset.high24h, asset.unit)}
          </span>
        </div>
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block mb-1">کمترین ۲۴ ساعت</span>
          <span className="font-mono-num font-semibold text-neutral-900 dark:text-white">
            {formatPrice(asset.low24h, asset.unit)}
          </span>
        </div>
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block mb-1">
            {bubblePercent !== null ? 'ارزش ذاتی / حباب' : 'حجم / وضعیت بازار'}
          </span>
          <span className="font-mono-num font-semibold text-neutral-900 dark:text-white">
            {bubblePercent !== null && asset.intrinsicValue
              ? `${formatToman(asset.intrinsicValue)} (${bubblePercent >= 0 ? '+' : ''}${bubblePercent}%)`
              : asset.volumeLabel}
          </span>
        </div>
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block mb-1">آخرین ثبت نرخ</span>
          <span className="font-medium text-neutral-900 dark:text-white">
            {formatPersianTime(asset.updatedAt)}
          </span>
        </div>
      </div>
    </div>
  );
}
