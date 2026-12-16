import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LayoutGrid,
  Lock,
  Megaphone,
  Send,
  Sparkles,
  Store,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { EditableText } from '../lib/cmsContext.tsx';
import type {
  MarketAsset,
  MarketCategory,
  SponsoredPartner,
  StorefrontRatePage,
  SubscriptionPlansConfig,
  SubscriptionTier,
} from '../types/market.ts';
import { formatPrice, formatToman, MARKET_LABELS } from '../utils/formatters.ts';
import { SponsoredShowcase } from './SponsoredShowcase.tsx';

interface MonetizationHubProps {
  assets: MarketAsset[];
  sponsors?: SponsoredPartner[];
  planTier: SubscriptionTier;
  plansConfig: SubscriptionPlansConfig;
  onSelectPlan: (
    planName: string,
    priceLabel: string,
    billing: 'monthly' | 'annual',
    tierTarget: 'pro' | 'business',
    amountToman: number
  ) => void;
  onManageSubscription: () => void;
}

const DEFAULT_STORE_ASSETS = ['gold-18k', 'coin-emami', 'coin-half', 'usd-irr', 'usdt-irr'];

export function MonetizationHub({
  assets,
  sponsors = [],
  planTier,
  plansConfig,
  onSelectPlan,
  onManageSubscription,
}: MonetizationHubProps) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual');

  // Service 1: Widget Builder (Free NEXORA vs Commercial Branded)
  const [widgetMarket, setWidgetMarket] = useState<MarketCategory>('gold');
  const [whiteLabel, setWhiteLabel] = useState(false);
  const [widgetBrandName, setWidgetBrandName] = useState('گالری طلای نمونه');
  const [widgetAccentColor, setWidgetAccentColor] = useState('#D4A853');
  const [widgetLogoUrl, setWidgetLogoUrl] = useState('');
  const [copiedWidget, setCopiedWidget] = useState(false);

  // Service 2: Branded Telegram Bot Setup Request
  const [botBizName, setBotBizName] = useState('');
  const [botBrandTitle, setBotBrandTitle] = useState('');
  const [botFocus, setBotFocus] = useState<'gold' | 'fx' | 'all'>('gold');
  const [botDigestHour, setBotDigestHour] = useState('۱۰:۰۰ صبح');
  const [botContact, setBotContact] = useState('');
  const [botSubmitting, setBotSubmitting] = useState(false);
  const [botFeedback, setBotFeedback] = useState<string | null>(null);
  const [botError, setBotError] = useState<string | null>(null);

  // Service 3: Dedicated Store Rate Page Builder
  const [shopName, setShopName] = useState('');
  const [shopTagline, setShopTagline] = useState('نرخ لحظه‌ای طلا و سکه معتبر');
  const [cityOrAddress, setCityOrAddress] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopTelegram, setShopTelegram] = useState('');
  const [shopColor, setShopColor] = useState('#D4A853');
  const [selectedStoreAssetIds, setSelectedStoreAssetIds] =
    useState<string[]>(DEFAULT_STORE_ASSETS);
  const [creatingStore, setCreatingStore] = useState(false);
  const [createdStore, setCreatedStore] = useState<{
    store: StorefrontRatePage;
    shareUrl: string;
  } | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [copiedStoreUrl, setCopiedStoreUrl] = useState(false);

  useEffect(() => {
    if (planTier === 'business') {
      setWhiteLabel(true);
    }
  }, [planTier]);

  const proPrice =
    billing === 'annual' ? plansConfig.proAnnualMonthlyToman : plansConfig.proMonthlyToman;
  const deskPrice =
    billing === 'annual'
      ? plansConfig.businessAnnualMonthlyToman
      : plansConfig.businessMonthlyToman;

  const isBusiness = planTier === 'business';
  const isProOrHigher = planTier === 'pro' || planTier === 'business';
  const effectiveWhiteLabel = isBusiness && whiteLabel;

  const widgetItems = assets.filter((a) => a.market === widgetMarket).slice(0, 4);

  const widgetParams = new URLSearchParams({
    widget: widgetMarket,
    whitelabel: effectiveWhiteLabel ? '1' : '0',
  });
  if (effectiveWhiteLabel && widgetBrandName.trim()) {
    widgetParams.set('brand', widgetBrandName.trim());
    widgetParams.set('color', widgetAccentColor);
    if (widgetLogoUrl.trim()) {
      widgetParams.set('logo', widgetLogoUrl.trim());
    }
  }

  const embedSnippet = `<iframe src="${window.location.origin}/?${widgetParams.toString()}" width="100%" height="290" frameborder="0" title="${
    effectiveWhiteLabel && widgetBrandName.trim()
      ? widgetBrandName.trim()
      : 'NEXORA Market Ticker'
  }"></iframe>`;

  function copyWidgetCode() {
    navigator.clipboard.writeText(embedSnippet).then(() => {
      setCopiedWidget(true);
      setTimeout(() => setCopiedWidget(false), 2000);
    });
  }

  function handleWhiteLabelToggle() {
    if (!isBusiness) {
      const amount = billing === 'annual' ? deskPrice * 12 : deskPrice;
      onSelectPlan(
        'میز تجاری (Business Desk)',
        `${formatToman(deskPrice)} تومان`,
        billing,
        'business',
        amount
      );
      return;
    }
    setWhiteLabel((prev) => !prev);
  }

  function toggleStoreAsset(id: string) {
    setSelectedStoreAssetIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 10) return prev;
      return [...prev, id];
    });
  }

  async function handleCreateStore(e: React.FormEvent) {
    e.preventDefault();
    setStoreError(null);
    setCreatingStore(true);
    try {
      const res = await fetch('/api/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopName,
          shopTagline,
          cityOrAddress,
          phone: shopPhone,
          telegramHandle: shopTelegram,
          brandColor: shopColor,
          assetIds: selectedStoreAssetIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStoreError((json as { error?: string }).error || 'خطا در ساخت صفحه اختصاصی');
        return;
      }
      setCreatedStore(json as { store: StorefrontRatePage; shareUrl: string });
      setShopName('');
    } catch {
      setStoreError('ارتباط با سرور برای ایجاد صفحه فروشگاه برقرار نشد.');
    } finally {
      setCreatingStore(false);
    }
  }

  async function handleBotRequestSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBotError(null);
    setBotFeedback(null);
    setBotSubmitting(true);
    try {
      const res = await fetch('/api/services/bot-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: botBizName,
          botBrandTitle,
          marketFocus: botFocus,
          dailyDigestHour: botDigestHour,
          contact: botContact,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBotError((json as { error?: string }).error || 'خطا در ثبت درخواست ربات اختصاصی');
        return;
      }
      setBotBizName('');
      setBotBrandTitle('');
      setBotContact('');
      setBotFeedback(
        'درخواست راه‌اندازی ربات اختصاصی با موفقیت ثبت شد؛ پس از بررسی در پنل مدیریت فعال می‌شود.'
      );
    } catch {
      setBotError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBotSubmitting(false);
    }
  }

  return (
    <section
      id="monetization"
      className="py-12 lg:py-16 border-b border-neutral-200 dark:border-white/10"
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 space-y-14">
        {/* Header */}
        <div className="max-w-3xl">
          <EditableText
            as="p"
            id="services.eyebrow"
            className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-2"
          />
          <EditableText
            as="h1"
            id="services.title"
            className="text-2xl sm:text-3xl font-extrabold text-neutral-950 dark:text-white tracking-tight"
          />
          <EditableText
            as="p"
            id="services.subtitle"
            className="text-sm text-neutral-600 dark:text-neutral-400 mt-2 leading-relaxed"
          />
        </div>

        {/* SERVICE 1: Widget Builder (Free with NEXORA vs Commercial Branded) */}
        <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
              <LayoutGrid className="w-4 h-4" />
              <span>خدمت ۱ · ابزارک قیمت برای سایت و کانال‌ها</span>
            </div>
            <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
              کارت و جدول زنده قیمت با برند NEXORA (رایگان) یا لوگو و رنگ اختصاصی مشتری (تجاری)
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              مناسب برای وب‌سایت طلافروشی‌ها، صرافی‌ها و رسانه‌های اقتصادی. نسخه رایگان با برند نکسورا (بک‌لینک سئو) و نسخه تجاری با نام، رنگ سازمانی و لوگوی خود مشتری ارائه می‌شود.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <select
                value={widgetMarket}
                onChange={(e) => setWidgetMarket(e.target.value as MarketCategory)}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
              >
                <option value="gold">تابلوی طلا و سکه</option>
                <option value="fx">تابلوی ارزهای خارجی</option>
                <option value="crypto">تابلوی رمزارزها</option>
                <option value="tse">تابلوی بورس ایران</option>
              </select>

              <button
                type="button"
                onClick={handleWhiteLabelToggle}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  effectiveWhiteLabel
                    ? 'border-[#D4A853] bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853]'
                    : 'border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {!effectiveWhiteLabel && <Lock className="w-3.5 h-3.5" />}
                <span>
                  {effectiveWhiteLabel
                    ? 'نسخه تجاری اختصاصی فعال'
                    : isBusiness
                      ? 'تبدیل به ابزارک اختصاصی (Commercial)'
                      : 'شخصی‌سازی برند و رنگ (نیازمند پلن تجاری)'}
                </span>
              </button>
            </div>

            {effectiveWhiteLabel && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg border border-[#D4A853]/30 bg-[#D4A853]/5 text-xs">
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    نام برند روی ابزارک
                  </label>
                  <input
                    type="text"
                    value={widgetBrandName}
                    onChange={(e) => setWidgetBrandName(e.target.value)}
                    placeholder="نام طلافروشی یا صرافی"
                    className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    رنگ سازمانی
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={widgetAccentColor}
                      onChange={(e) => setWidgetAccentColor(e.target.value)}
                      className="w-9 h-8 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span dir="ltr" className="font-mono-num text-[11px] text-neutral-500">
                      {widgetAccentColor}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    آدرس لوگو (اختیاری)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={widgetLogoUrl}
                    onChange={(e) => setWidgetLogoUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#090B0E] text-neutral-900 dark:text-white text-left"
                  />
                </div>
              </div>
            )}

            <div>
              <pre
                dir="ltr"
                className="p-3.5 rounded-lg bg-neutral-100 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/10 text-xs font-mono-num text-neutral-700 dark:text-neutral-300 overflow-x-auto text-left"
              >
                {embedSnippet}
              </pre>
              <button
                type="button"
                onClick={copyWidgetCode}
                className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 transition-opacity cursor-pointer"
              >
                {copiedWidget ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWidget ? 'کد ابزارک کپی شد' : 'کپی کد نصب در سایت'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div
              className="rounded-xl border bg-neutral-50 dark:bg-[#090B0E] p-4 space-y-3"
              style={{
                borderColor: effectiveWhiteLabel ? `${widgetAccentColor}55` : undefined,
              }}
            >
              <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 pb-2 border-b border-neutral-200 dark:border-white/10">
                <div className="flex items-center gap-2">
                  {effectiveWhiteLabel && widgetLogoUrl.trim() && (
                    <img
                      src={widgetLogoUrl}
                      alt={widgetBrandName}
                      className="w-5 h-5 rounded object-cover"
                    />
                  )}
                  <span className="font-semibold text-neutral-900 dark:text-white">
                    {effectiveWhiteLabel && widgetBrandName.trim()
                      ? widgetBrandName
                      : `پیش‌نمایش ابزارک · ${MARKET_LABELS[widgetMarket]}`}
                  </span>
                </div>
                {!effectiveWhiteLabel && (
                  <span className="text-[#9A742B] dark:text-[#D4A853] font-medium">
                    قدرت‌گرفته از NEXORA
                  </span>
                )}
              </div>
              <div className="divide-y divide-neutral-200 dark:divide-white/10">
                {widgetItems.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-neutral-900 dark:text-white">
                      {item.nameFa}
                    </span>
                    <span className="font-mono-num font-bold text-neutral-950 dark:text-white">
                      {formatPrice(item.price, item.unit)}{' '}
                      {item.unit !== 'دلار' ? item.unit : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SERVICES 2 & 3: Branded Telegram Bot + Dedicated Store Rate Page */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* SERVICE 3: Dedicated Store Rate Page Builder (Left/Right 7 cols) */}
          <div className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-6 space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
                <Store className="w-4 h-4" />
                <span>خدمت ۳ · صفحه قیمت اختصاصی برای فروشگاه‌ها</span>
              </div>
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white mt-1">
                ساخت تابلوی نرخ اختصاصی برای طلافروشی‌ها و صرافی‌ها
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                هر فروشگاه یک لینک اختصاصی با نام، رنگ، نرخ‌های منتخب، ساعت به‌روزرسانی و شماره تماس/تلگرام خودش دریافت می‌کند — شروعی ساده و سریع برای فروش اشتراک به طلافروشی‌ها.
              </p>
            </div>

            <form onSubmit={handleCreateStore} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    نام فروشگاه / گالری *
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="مثلاً: گالری طلای زرین"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    توضیح کوتاه زیر عنوان
                  </label>
                  <input
                    type="text"
                    value={shopTagline}
                    onChange={(e) => setShopTagline(e.target.value)}
                    placeholder="نرخ لحظه‌ای طلا و سکه معتبر"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    شماره تماس فروشگاه *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={shopPhone}
                    onChange={(e) => setShopPhone(e.target.value)}
                    placeholder="021-88000000"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white text-left"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    کانال یا شناسه تلگرام
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={shopTelegram}
                    onChange={(e) => setShopTelegram(e.target.value)}
                    placeholder="@zarringold_rates"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white text-left"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    شهر / نشانی یا ساعات کاری
                  </label>
                  <input
                    type="text"
                    value={cityOrAddress}
                    onChange={(e) => setCityOrAddress(e.target.value)}
                    placeholder="تهران · بازار بزرگ · ۱۰ الی ۱۸"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                    رنگ اختصاصی تابلو
                  </label>
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                    <input
                      type="color"
                      value={shopColor}
                      onChange={(e) => setShopColor(e.target.value)}
                      className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span dir="ltr" className="font-mono-num text-xs text-neutral-600 dark:text-neutral-300">
                      {shopColor}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-xs text-neutral-500 dark:text-neutral-400 mb-2">
                  انتخاب نمادهای نمایش‌داده‌شده در صفحه فروشگاه:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {assets.slice(0, 10).map((asset) => {
                    const active = selectedStoreAssetIds.includes(asset.id);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => toggleStoreAsset(asset.id)}
                        className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#D4A853] bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853] font-semibold'
                            : 'border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {asset.nameFa}
                      </button>
                    );
                  })}
                </div>
              </div>

              {storeError && <p className="text-xs text-rose-500">{storeError}</p>}

              <button
                type="submit"
                disabled={creatingStore}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Store className="w-4 h-4" />
                <span>{creatingStore ? 'در حال ساخت صفحه...' : 'ساخت و انتشار لینک اختصاصی فروشگاه'}</span>
              </button>
            </form>

            {createdStore && (
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>صفحه اختصاصی «{createdStore.store.shopName}» آماده شد</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <code
                    dir="ltr"
                    className="flex-1 px-2.5 py-1.5 rounded bg-white/70 dark:bg-[#090B0E] text-neutral-800 dark:text-neutral-200 font-mono-num text-[11px] truncate"
                  >
                    {createdStore.shareUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdStore.shareUrl).then(() => {
                        setCopiedStoreUrl(true);
                        setTimeout(() => setCopiedStoreUrl(false), 2000);
                      });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-semibold cursor-pointer"
                  >
                    {copiedStoreUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedStoreUrl ? 'کپی شد' : 'کپی لینک'}</span>
                  </button>
                  <a
                    href={`/?store=${encodeURIComponent(createdStore.store.slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-emerald-600/40 text-emerald-800 dark:text-emerald-200 font-semibold"
                  >
                    <span>باز کردن صفحه</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* SERVICE 2: Branded Telegram Price & Alert Bot Service (5 cols) */}
          <div className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
                <Bot className="w-4 h-4" />
                <span>خدمت ۲ · ربات تلگرام قیمت و هشدار با برند مشتری</span>
              </div>
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                تحویل ربات اختصاصی گزارش روزانه و هشدار نرخ
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                ربات تلگرام با نام، لوگو و برند کسب‌وکار شما برای ارسال گزارش روزانه، قیمت‌های منتخب و هشدار رسیدن نرخ به عدد هدف (با هزینه راه‌اندازی + نگهداری ماهانه).
              </p>

              <ul className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 pt-1">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>ارسال خودکار گزارش نرخ‌ها در ساعت مشخص روزانه به کانال یا گروه</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>پاسخ‌گویی آنی در تلگرام به نرخ طلا، سکه، دلار و حباب سکه</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>هشدار عبور قیمت از سقف و کف تعیین‌شده با نام برند مشتری</span>
                </li>
              </ul>
            </div>

            <form onSubmit={handleBotRequestSubmit} className="space-y-3 pt-3 border-t border-neutral-200 dark:border-white/10 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={botBizName}
                  onChange={(e) => setBotBizName(e.target.value)}
                  placeholder="نام کسب‌وکار / صرافی"
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                />
                <input
                  type="text"
                  required
                  value={botBrandTitle}
                  onChange={(e) => setBotBrandTitle(e.target.value)}
                  placeholder="عنوان نمایشی ربات (مثلاً: ربات نرخ زرین)"
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                />
                <select
                  value={botFocus}
                  onChange={(e) => setBotFocus(e.target.value as 'gold' | 'fx' | 'all')}
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                >
                  <option value="gold">تمرکز: طلا، سکه و حباب</option>
                  <option value="fx">تمرکز: دلار، تتر و ارز</option>
                  <option value="all">جامع: هر ۵ بازار مالی</option>
                </select>
                <input
                  type="text"
                  value={botDigestHour}
                  onChange={(e) => setBotDigestHour(e.target.value)}
                  placeholder="ساعت گزارش روزانه (مثلاً ۱۰:۰۰)"
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                required
                value={botContact}
                onChange={(e) => setBotContact(e.target.value)}
                placeholder="شماره تماس یا آیدی تلگرام جهت هماهنگی و تحویل ربات"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
              />

              {botError && <p className="text-rose-500">{botError}</p>}
              {botFeedback && <p className="text-emerald-600 dark:text-emerald-400">{botFeedback}</p>}

              <button
                type="submit"
                disabled={botSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 font-semibold rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{botSubmitting ? 'در حال ثبت...' : 'درخواست راه‌اندازی ربات اختصاصی'}</span>
              </button>
            </form>
          </div>
        </div>

        {/* SERVICE 4: Sponsored Partner Showcase (برچسب «حمایت‌شده») */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
                <Megaphone className="w-4 h-4" />
                <span>خدمت ۴ · تبلیغ و معرفی حمایت‌شده</span>
              </div>
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white mt-1">
                معرفی سرویس‌ها و فروشگاه‌های همکار با برچسب شفاف «حمایت‌شده»
              </h2>
            </div>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              مدیریت و تایید جایگاه‌ها منحصراً از طریق پنل مدیریت مالک انجام می‌شود.
            </span>
          </div>

          {sponsors.length > 0 ? (
            <SponsoredShowcase sponsors={sponsors} />
          ) : (
            <div className="rounded-xl border border-dashed border-neutral-300 dark:border-white/15 bg-white dark:bg-[#10141A] p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex px-2 py-0.5 text-[10px] font-semibold rounded bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853] mb-1.5">
                  حمایت‌شده
                </span>
                <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                  جایگاه معرفی همکاران تجاری آماده پذیرش اسپانسر است
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  همگام با افزایش ترافیک پایانه، معرفی طلافروشی‌ها، صرافی‌ها و پلتفرم‌های معتبر با برچسب شفاف «حمایت‌شده» در این بخش و پایانه اصلی نمایش داده می‌شود.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* SERVICE 5 & B2B/Pro Plans: Business Desk First + Pro User Features (Phase 2) */}
        <div className="space-y-8 pt-6 border-t border-neutral-200 dark:border-white/10">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9A742B] dark:text-[#D4A853] mb-1">
                <Sparkles className="w-4 h-4" />
                <span>خدمت ۵ و تعرفه پلن‌ها · امکانات تجاری و کاربران حرفه‌ای</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white tracking-tight">
                پلن‌های تجاری B2B و بسته امکانات حرفه‌ای کاربران
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  billing === 'monthly'
                    ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                پرداخت ماهانه
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  billing === 'annual'
                    ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                سالانه (تخفیف‌دار)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Tier 1: Free */}
            <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-1">
                  برای بازدیدکنندگان و رسانه رایگان با برند نکسورا
                </p>
                <h3 className="text-lg font-bold text-neutral-950 dark:text-white">پایه (رایگان)</h3>
                <div className="mt-4 pb-5 border-b border-neutral-200 dark:border-white/10">
                  <span className="font-mono-num text-3xl font-extrabold text-neutral-950 dark:text-white">
                    ۰
                  </span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-2">
                    تومان / همیشگی
                  </span>
                </div>
                <ul className="mt-5 space-y-3 text-sm text-neutral-600 dark:text-neutral-300">
                  <li className="flex items-center justify-between gap-2">
                    <span>ابزارک قیمت سایت (با برند NEXORA)</span>
                    <span className="font-mono-num text-xs text-emerald-600 dark:text-emerald-400">فعال</span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>سقف نمادهای دیده‌بان</span>
                    <span className="font-mono-num text-xs text-neutral-500">
                      {plansConfig.freeWatchlistLimit} نماد
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>سقف هشدار قیمتی</span>
                    <span className="font-mono-num text-xs text-neutral-500">
                      {plansConfig.freeAlertsLimit} هشدار
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>خروجی تاریخچه و مقایسه بازه</span>
                    <span className="text-xs text-neutral-400">محدود</span>
                  </li>
                </ul>
              </div>
              <a
                href="#markets"
                className="mt-6 w-full inline-flex items-center justify-center py-2.5 px-4 text-sm font-medium rounded-lg border border-neutral-300 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors"
              >
                {planTier === 'free' ? 'هم‌اکنون فعال است' : 'مشاهده تابلوی بازار'}
              </a>
            </div>

            {/* Tier 2: Business / Store & Media Desk (Highlighted primary revenue tier) */}
            <div className="rounded-xl border border-[#D4A853] bg-white dark:bg-[#131820] p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-1">
                  پیشنهاد اصلی B2B · طلافروشی، صرافی و رسانه
                </p>
                <h3 className="text-lg font-bold text-neutral-950 dark:text-white">
                  میز تجاری (Business Desk)
                </h3>
                <div className="mt-4 pb-5 border-b border-neutral-200 dark:border-white/10">
                  <span className="font-mono-num text-3xl font-extrabold text-neutral-950 dark:text-white">
                    {formatToman(deskPrice)}
                  </span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-2">
                    تومان / ماهانه
                  </span>
                  {billing === 'annual' && (
                    <div className="text-[11px] font-mono-num text-[#9A742B] dark:text-[#D4A853] mt-1">
                      مبلغ پرداخت سالانه: {formatToman(deskPrice * 12)} تومان
                    </div>
                  )}
                </div>
                <ul className="mt-5 space-y-3 text-sm text-neutral-700 dark:text-neutral-200">
                  <li className="flex items-center justify-between gap-2">
                    <span>ابزارک اختصاصی با لوگو و رنگ مشتری</span>
                    <span className="font-mono-num text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      شامل‌شده
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>صفحه قیمت اختصاصی فروشگاه</span>
                    <span className="font-mono-num text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      نامحدود
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>راه‌اندازی ربات تلگرام اختصاصی</span>
                    <span className="font-mono-num text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      اولویت‌دار
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>سهمیه وب‌سرویس API تجاری</span>
                    <span className="font-mono-num text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      ۶۰۰ req/min
                    </span>
                  </li>
                </ul>
              </div>
              <div className="mt-6 space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    isBusiness
                      ? onManageSubscription()
                      : onSelectPlan(
                          'میز تجاری (Business Desk)',
                          `${formatToman(billing === 'annual' ? deskPrice * 12 : deskPrice)} تومان`,
                          billing,
                          'business',
                          billing === 'annual' ? deskPrice * 12 : deskPrice
                        )
                  }
                  className="w-full inline-flex items-center justify-center py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer"
                >
                  {isBusiness ? 'مدیریت میز تجاری فعال' : 'خرید و ارسال سفارش به تلگرام'}
                </button>
                {!isBusiness && (
                  <p className="text-[11px] text-center text-neutral-500 dark:text-neutral-400">
                    هماهنگی و پرداخت در تلگرام:{' '}
                    <span dir="ltr" className="font-mono-num font-semibold text-[#9A742B] dark:text-[#D4A853]">
                      @{plansConfig.ownerTelegramHandle || 'Named_kian'}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Tier 3: Pro User Features (Phase 2 B2C) */}
            <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-6 flex flex-col justify-between">
              <div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-1">
                  امکانات حرفه‌ای کاربران (بسته توسعه پس از رشد مخاطب)
                </p>
                <h3 className="text-lg font-bold text-neutral-950 dark:text-white">
                  نکسورا پرو (کاربران حرفه‌ای)
                </h3>
                <div className="mt-4 pb-5 border-b border-neutral-200 dark:border-white/10">
                  <span className="font-mono-num text-3xl font-extrabold text-neutral-950 dark:text-white">
                    {formatToman(proPrice)}
                  </span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-2">
                    تومان / ماهانه
                  </span>
                  {billing === 'annual' && (
                    <div className="text-[11px] font-mono-num text-[#9A742B] dark:text-[#D4A853] mt-1">
                      مبلغ پرداخت سالانه: {formatToman(proPrice * 12)} تومان
                    </div>
                  )}
                </div>
                <ul className="mt-5 space-y-3 text-sm text-neutral-600 dark:text-neutral-300">
                  <li className="flex items-center justify-between gap-2">
                    <span>دیده‌بان بزرگ‌تر و بدون سقف</span>
                    <span className="font-mono-num text-xs text-[#9A742B] dark:text-[#D4A853]">
                      نامحدود
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>هشدارهای بیشتر (تلگرام + حباب)</span>
                    <span className="font-mono-num text-xs text-[#9A742B] dark:text-[#D4A853]">
                      نامحدود
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>مقایسه بازه‌های زمانی قیمت</span>
                    <span className="font-mono-num text-xs text-[#9A742B] dark:text-[#D4A853]">
                      کامل
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span>خروجی تاریخچه و اکسل پورتفوی</span>
                    <span className="font-mono-num text-xs text-[#9A742B] dark:text-[#D4A853]">
                      CSV / PDF
                    </span>
                  </li>
                </ul>
              </div>
              <div className="mt-6 space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    isProOrHigher
                      ? onManageSubscription()
                      : onSelectPlan(
                          'نکسورا پرو',
                          `${formatToman(billing === 'annual' ? proPrice * 12 : proPrice)} تومان`,
                          billing,
                          'pro',
                          billing === 'annual' ? proPrice * 12 : proPrice
                        )
                  }
                  className="w-full inline-flex items-center justify-center py-2.5 px-4 text-sm font-medium rounded-lg border border-neutral-300 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  {isProOrHigher ? 'تمدید / مدیریت اشتراک فعلی' : 'خرید و ارسال سفارش به تلگرام'}
                </button>
                {!isProOrHigher && (
                  <p className="text-[11px] text-center text-neutral-500 dark:text-neutral-400">
                    هماهنگی و پرداخت در تلگرام:{' '}
                    <span dir="ltr" className="font-mono-num font-semibold text-[#9A742B] dark:text-[#D4A853]">
                      @{plansConfig.ownerTelegramHandle || 'Named_kian'}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
