import { Bell, CheckCircle2, Cloud, Send, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MarketAsset, PriceAlert } from '../types/market.ts';
import { formatChange, formatPrice } from '../utils/formatters.ts';

interface WatchlistAndAlertsProps {
  assets: MarketAsset[];
  watchlistIds: string[];
  alerts: PriceAlert[];
  isPro: boolean;
  freeWatchlistLimit?: number;
  freeAlertsLimit?: number;
  telegramChatId: string;
  isAuthenticated: boolean;
  userEmail: string | null;
  onSelectAsset: (assetId: string) => void;
  onToggleWatch: (assetId: string) => void;
  onAddAlert: (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'triggered'>) => void;
  onRemoveAlert: (id: string) => void;
  onSaveTelegramChatId: (chatId: string) => void;
  onSignInRequest: () => void;
  onRequirePro: () => void;
}

export function WatchlistAndAlerts({
  assets,
  watchlistIds,
  alerts,
  isPro,
  freeWatchlistLimit = 5,
  freeAlertsLimit = 2,
  telegramChatId,
  isAuthenticated,
  userEmail,
  onSelectAsset,
  onToggleWatch,
  onAddAlert,
  onRemoveAlert,
  onSaveTelegramChatId,
  onSignInRequest,
  onRequirePro,
}: WatchlistAndAlertsProps) {
  const [alertAssetId, setAlertAssetId] = useState('usd-irr');
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [targetPrice, setTargetPrice] = useState('72500');
  const [channel, setChannel] = useState<'telegram' | 'sms' | 'webhook'>('telegram');
  const [chatIdDraft, setChatIdDraft] = useState(telegramChatId);

  useEffect(() => {
    setChatIdDraft(telegramChatId);
  }, [telegramChatId]);

  const watchedAssets = assets.filter((a) => watchlistIds.includes(a.id));

  function handleAlertSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isPro && alerts.length >= freeAlertsLimit) {
      onRequirePro();
      return;
    }
    const asset = assets.find((a) => a.id === alertAssetId);
    const numPrice = Number(targetPrice);
    if (!asset || !Number.isFinite(numPrice) || numPrice <= 0) return;

    onAddAlert({
      assetId: asset.id,
      symbol: asset.symbol,
      nameFa: asset.nameFa,
      condition,
      targetPrice: numPrice,
      channel,
    });
  }

  function handleSaveChatId(e: React.FormEvent) {
    e.preventDefault();
    onSaveTelegramChatId(chatIdDraft.trim());
  }

  return (
    <section id="watchlist" className="py-12 lg:py-16 border-b border-neutral-200 dark:border-white/10">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-2">
              ۰۲. پیگیری هوشمند و هشدار قیمتی
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white tracking-tight">
              دیدهبان شخصی و موتور هشدار لحظه‌ای تلگرام
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {isAuthenticated ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                <Cloud className="w-3.5 h-3.5" />
                <span>همگام‌سازی ابری فعال ({userEmail})</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onSignInRequest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#10141A] text-neutral-800 dark:text-neutral-200 hover:border-[#D4A853] transition-colors cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5 text-[#D4A853]" />
                <span>ورود گوگل برای ذخیره دائمی در همه دستگاه‌ها</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Watchlist Panel */}
          <div className="lg:col-span-6 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
              <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                دیدهبان شما ({watchedAssets.length})
              </h3>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                {isPro ? 'نامحدود (پرو)' : `سقف رایگان: ${freeWatchlistLimit} نماد`}
              </span>
            </div>

            {watchedAssets.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Star className="w-8 h-8 text-neutral-400 mx-auto" />
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  هنوز نمادی به دیدهبان اضافه نکرده‌اید. از جدول بالا روی ستاره هر نماد بزنید.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-white/10">
                {watchedAssets.map((item) => {
                  const isUp = item.change24h >= 0;
                  return (
                    <div
                      key={item.id}
                      onClick={() => onSelectAsset(item.id)}
                      className="py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-neutral-50 dark:hover:bg-white/[0.02] px-2 rounded-lg transition-colors"
                    >
                      <div>
                        <div className="text-sm font-semibold text-neutral-950 dark:text-white">
                          {item.nameFa}
                        </div>
                        <div className="font-mono-num text-xs text-neutral-500 dark:text-neutral-400">
                          {item.symbol}
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-left">
                          <div className="font-mono-num text-sm font-bold text-neutral-950 dark:text-white">
                            {formatPrice(item.price, item.unit)}
                          </div>
                          <div
                            className={`font-mono-num text-xs ${
                              isUp
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatChange(item.change24h)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatch(item.id);
                          }}
                          aria-label="حذف از دیدهبان"
                          className="p-1.5 text-[#D4A853] hover:opacity-75 cursor-pointer"
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Price Alerts Engine */}
          <div className="lg:col-span-6 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
              <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                ثبت هشدار قیمتی خودکار
              </h3>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                {isPro ? 'تلگرام، پیامک و وب‌هوک فعال' : `حداکثر ${freeAlertsLimit} هشدار در پلن رایگان`}
              </span>
            </div>

            {/* Personal Telegram Chat ID Linker */}
            <form
              onSubmit={handleSaveChatId}
              className="p-3.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-neutral-900 dark:text-white inline-flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#D4A853]" />
                  <span>اتصال تلگرام شخصی برای دریافت هشدار</span>
                </span>
                <a
                  href="https://t.me/theterprice_bot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-[#9A742B] dark:text-[#D4A853] hover:underline"
                >
                  باز کردن ربات @theterprice_bot
                </a>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={chatIdDraft}
                  onChange={(e) => setChatIdDraft(e.target.value)}
                  placeholder="Chat ID (مثلاً 123456789)"
                  className="flex-1 px-3 py-2 text-xs font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white text-left focus:outline-none focus:border-[#D4A853]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white hover:border-[#D4A853] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ذخیره شناسه چت
                </button>
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                در ربات نکسورا دستور <span dir="ltr" className="font-mono-num">/id</span> را ارسال کنید و کد عددی دریافتی را اینجا ذخیره نمایید.
              </p>
            </form>

            <form onSubmit={handleAlertSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={alertAssetId}
                onChange={(e) => {
                  setAlertAssetId(e.target.value);
                  const found = assets.find((a) => a.id === e.target.value);
                  if (found) setTargetPrice(String(Math.round(found.price * 1.01)));
                }}
                className="px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
              >
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nameFa}
                  </option>
                ))}
              </select>

              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as 'above' | 'below')}
                className="px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
              >
                <option value="above">عبور به بالاتر از</option>
                <option value="below">افت به پایین‌تر از</option>
              </select>

              <input
                type="number"
                step="any"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="قیمت هدف"
                className="px-3 py-2.5 text-sm font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
              />

              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'telegram' | 'sms' | 'webhook')}
                className="px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
              >
                <option value="telegram">ارسال به ربات تلگرام</option>
                <option value="sms">ارسال پیامک فوری (پرو)</option>
                <option value="webhook">وب‌هوک اختصاصی (پرو)</option>
              </select>

              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                <span>فعال‌سازی هشدار قیمتی</span>
              </button>
            </form>

            <div className="space-y-2 pt-2">
              {alerts.length === 0 ? (
                <p className="text-xs text-neutral-500 text-center py-4">
                  هشداری ثبت نشده است.
                </p>
              ) : (
                alerts.map((al) => {
                  const live = assets.find((a) => a.id === al.assetId);
                  const hit =
                    live &&
                    ((al.condition === 'above' && live.price >= al.targetPrice) ||
                      (al.condition === 'below' && live.price <= al.targetPrice));

                  return (
                    <div
                      key={al.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]"
                    >
                      <div className="text-xs space-y-0.5">
                        <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                          <span>{al.nameFa}</span>
                          {hit && (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              هدف تاچ شد
                            </span>
                          )}
                        </div>
                        <div className="text-neutral-500 dark:text-neutral-400">
                          {al.condition === 'above' ? 'بالاتر از' : 'پایین‌تر از'}{' '}
                          <span className="font-mono-num text-neutral-800 dark:text-neutral-200">
                            {al.targetPrice.toLocaleString('en-US')}
                          </span>{' '}
                          ·{' '}
                          {al.channel === 'telegram'
                            ? 'تلگرام'
                            : al.channel === 'sms'
                              ? 'پیامک'
                              : 'وب‌هوک'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveAlert(al.id)}
                        aria-label="حذف هشدار"
                        className="p-1.5 text-neutral-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
