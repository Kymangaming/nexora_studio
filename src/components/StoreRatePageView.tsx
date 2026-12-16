import { Clock, MapPin, Phone, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { MarketAsset, StorefrontRatePage } from '../types/market.ts';
import { formatChange, formatPersianTime, formatPrice } from '../utils/formatters.ts';

interface StoreRatePageViewProps {
  slug: string;
}

interface StoreRatesPayload {
  store: StorefrontRatePage;
  assets: MarketAsset[];
  lastSync: string;
  upstreamStatus: 'live' | 'cached_fallback';
}

export function StoreRatePageView({ slug }: StoreRatePageViewProps) {
  const [data, setData] = useState<StoreRatesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStore = useCallback(async () => {
    try {
      const res = await fetch(`/api/stores/${encodeURIComponent(slug)}`);
      const json = await res.json();
      if (!res.ok) {
        setError((json as { error?: string }).error || 'صفحه قیمت فروشگاه یافت نشد.');
        return;
      }
      setData(json as StoreRatesPayload);
      setError(null);
      if ((json as StoreRatesPayload).store?.shopName) {
        document.title = `${(json as StoreRatesPayload).store.shopName} | تابلوی نرخ لحظه‌ای`;
      }
    } catch {
      setError('خطا در دریافت اطلاعات صفحه قیمت فروشگاه.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadStore();
    const id = window.setInterval(loadStore, 45_000);
    return () => window.clearInterval(id);
  }, [loadStore]);

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#090B0E] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#10141A] p-8 space-y-4">
          <div className="h-8 w-56 bg-white/10 rounded animate-pulse" />
          <div className="h-48 bg-white/5 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#090B0E] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#10141A] p-7 text-center space-y-4">
          <h1 className="text-lg font-bold">تابلوی قیمت در دسترس نیست</h1>
          <p className="text-xs text-neutral-400">{error || 'نشانی فروشگاه معتبر نیست.'}</p>
          <a
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E]"
          >
            بازگشت به نکسورا
          </a>
        </div>
      </div>
    );
  }

  const { store, assets, lastSync } = data;
  const accent = /^#[0-9A-Fa-f]{6}$/.test(store.brandColor) ? store.brandColor : '#D4A853';

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F3F4F6] py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Store Header Banner */}
        <header
          className="rounded-2xl border bg-[#10141A] p-6 space-y-4"
          style={{ borderColor: `${accent}55` }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {store.logoUrl ? (
                <img
                  src={store.logoUrl}
                  alt={store.shopName}
                  className="w-12 h-12 rounded-xl object-cover border border-white/15"
                />
              ) : (
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-extrabold text-[#090B0E]"
                  style={{ backgroundColor: accent }}
                >
                  {store.shopName.slice(0, 1)}
                </div>
              )}
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-white">{store.shopName}</h1>
                <p className="text-xs text-neutral-400 mt-0.5">{store.shopTagline}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-neutral-300 bg-[#090B0E] px-3 py-2 rounded-lg border border-white/10">
              <Clock className="w-3.5 h-3.5" style={{ color: accent }} />
              <span>بروزرسانی: {formatPersianTime(lastSync)}</span>
              <button
                type="button"
                onClick={loadStore}
                aria-label="به‌روزرسانی"
                className="mr-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-white/10 text-xs text-neutral-300">
            {store.cityOrAddress && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-neutral-400" />
                {store.cityOrAddress}
              </span>
            )}
            {store.phone && (
              <a
                href={`tel:${store.phone}`}
                className="inline-flex items-center gap-1.5 hover:text-white font-mono-num"
              >
                <Phone className="w-3.5 h-3.5" style={{ color: accent }} />
                {store.phone}
              </a>
            )}
            {store.telegramHandle && (
              <a
                href={`https://t.me/${store.telegramHandle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <Send className="w-3.5 h-3.5" style={{ color: accent }} />
                @{store.telegramHandle}
              </a>
            )}
          </div>
        </header>

        {/* Store Selected Rates Board */}
        <section className="rounded-2xl border border-white/10 bg-[#10141A] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">تابلوی نرخ‌های منتخب فروشگاه</h2>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              پایش لحظه‌ای نرخ بازار
            </span>
          </div>

          <div className="divide-y divide-white/10">
            {assets.map((asset) => {
              const isUp = asset.change24h >= 0;
              return (
                <div
                  key={asset.id}
                  className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.02]"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{asset.nameFa}</div>
                    <div className="text-[11px] text-neutral-400 mt-0.5">
                      {asset.symbol} · مرجع: {asset.sourceLabel}
                    </div>
                  </div>

                  <div className="text-left">
                    <div className="font-mono-num text-base sm:text-lg font-extrabold text-white">
                      {formatPrice(asset.price, asset.unit)}{' '}
                      <span className="text-xs font-normal text-neutral-400">
                        {asset.unit !== 'دلار' ? asset.unit : ''}
                      </span>
                    </div>
                    <div
                      className={`font-mono-num text-xs font-semibold mt-0.5 ${
                        isUp ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatChange(asset.change24h)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="text-center text-[11px] text-neutral-500 space-y-1 pt-2">
          <p>
            نرخ‌های فوق صرفاً جنبه اطلاع‌رسانی دارند؛ برای استعلام قیمت قطعی یا سفارش با شماره تماس و راه ارتباطی فروشگاه ارتباط بگیرید.
          </p>
          <p>
            میزبانی تابلوی زنده نرخ‌ها توسط{' '}
            <a href="/" className="hover:underline" style={{ color: accent }}>
              NEXORA
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}
