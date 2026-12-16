import { ExternalLink, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { MarketAsset, MarketCategory, MarketsResponse } from '../types/market.ts';
import { formatChange, formatPersianTime, formatPrice, MARKET_LABELS } from '../utils/formatters.ts';

interface WidgetEmbedViewProps {
  market: MarketCategory;
  whiteLabel: boolean;
  brandName?: string;
  accentColor?: string;
  logoUrl?: string;
}

function safeColor(raw?: string): string {
  return raw && /^#[0-9A-Fa-f]{6}$/.test(raw) ? raw : '#D4A853';
}

function safeLogoUrl(raw?: string): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

export function WidgetEmbedView({
  market,
  whiteLabel,
  brandName,
  accentColor,
  logoUrl,
}: WidgetEmbedViewProps) {
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const accent = whiteLabel ? safeColor(accentColor) : '#D4A853';
  const cleanLogo = whiteLabel ? safeLogoUrl(logoUrl) : '';
  const displayBrand = whiteLabel && brandName?.trim() ? brandName.trim() : '';

  const fetchRates = useCallback(async () => {
    try {
      const res = await fetch('/api/markets');
      if (!res.ok) return;
      const json = (await res.json()) as MarketsResponse;
      setAssets(json.assets.filter((a) => a.market === market).slice(0, 5));
      setLastSync(json.lastSync);
    } finally {
      setLoading(false);
    }
  }, [market]);

  useEffect(() => {
    fetchRates();
    const id = window.setInterval(fetchRates, 45_000);
    return () => window.clearInterval(id);
  }, [fetchRates]);

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F3F4F6] p-3 flex items-center justify-center">
      <div
        className="w-full max-w-md rounded-xl border bg-[#10141A] p-4 space-y-3"
        style={{ borderColor: `${accent}45` }}
      >
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {cleanLogo && (
              <img
                src={cleanLogo}
                alt={displayBrand || 'لوگو'}
                className="w-6 h-6 rounded object-cover border border-white/15 shrink-0"
              />
            )}
            <div className="min-w-0">
              <span className="font-bold text-white block truncate">
                {displayBrand || `نرخ زنده ${MARKET_LABELS[market] ?? 'بازار'}`}
              </span>
              {lastSync && (
                <span className="text-[10px] text-neutral-400">
                  بروزرسانی: {formatPersianTime(lastSync)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!whiteLabel && (
              <a
                href={window.location.origin}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: accent }}
              >
                <span>NEXORA</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={fetchRates}
              aria-label="بروزرسانی نرخ"
              className="p-1 text-neutral-400 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading && assets.length === 0 ? (
          <div className="space-y-2 py-2">
            <div className="h-6 rounded bg-white/5 animate-pulse" />
            <div className="h-6 rounded bg-white/5 animate-pulse" />
            <div className="h-6 rounded bg-white/5 animate-pulse" />
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {assets.map((item) => {
              const isUp = item.change24h >= 0;
              return (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-white">{item.nameFa}</div>
                    <div className="font-mono-num text-[11px] text-neutral-400">{item.symbol}</div>
                  </div>
                  <div className="text-left">
                    <div className="font-mono-num font-bold text-white" style={{ color: '#FFFFFF' }}>
                      {formatPrice(item.price, item.unit)} {item.unit !== 'دلار' ? item.unit : ''}
                    </div>
                    <div
                      className={`font-mono-num text-[11px] ${
                        isUp ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatChange(item.change24h)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
