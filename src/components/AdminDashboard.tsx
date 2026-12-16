import {
  Activity,
  Check,
  Database,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Type,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CMS_FIELDS,
  CMS_SECTION_LABELS,
  type CmsSectionId,
  useCms,
} from '../lib/cmsContext.tsx';
import { adminFetch } from '../lib/firebase.ts';
import type {
  AcademyArticle,
  BotServiceRequest,
  CheckoutOrder,
  IssuedApiKey,
  MarketAsset,
  MarketCategory,
  SponsoredPartner,
  StorefrontRatePage,
  SubscriptionPlansConfig,
  UpstreamFeedHealth,
} from '../types/market.ts';
import { formatPersianTime, formatPrice, formatToman, MARKET_LABELS } from '../utils/formatters.ts';
import { NewsletterAdminWidget } from './NewsletterAdminWidget.tsx';
import { TelegramBotAdminWidget } from './TelegramBotAdminWidget.tsx';

interface AdminDashboardProps {
  onMarketsMutated: () => void;
  onPlansMutated?: () => void;
  onOpenVisualCms?: () => void;
}

interface AdminOverviewResponse {
  assets: MarketAsset[];
  feeds: UpstreamFeedHealth[];
  lastSync: string;
  upstreamStatus: 'live' | 'cached_fallback';
  apiKeys: IssuedApiKey[];
  orders: CheckoutOrder[];
  academyArticles: AcademyArticle[];
  subscriptionConfig: SubscriptionPlansConfig;
  storefronts?: StorefrontRatePage[];
  sponsors?: SponsoredPartner[];
  botRequests?: BotServiceRequest[];
}

const FALLBACK_PLANS: SubscriptionPlansConfig = {
  proMonthlyToman: 290000,
  proAnnualMonthlyToman: 210000,
  businessMonthlyToman: 990000,
  businessAnnualMonthlyToman: 690000,
  freeWatchlistLimit: 5,
  freeAlertsLimit: 2,
  sendInvoiceEmail: true,
  ownerTelegramHandle: 'Named_kian',
};

export function AdminDashboard({
  onMarketsMutated,
  onPlansMutated,
  onOpenVisualCms,
}: AdminDashboardProps) {
  const { overrides: cmsOverrides, saveUpdates: saveCmsUpdates, resetAll: resetAllCms, setEditMode } =
    useCms();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<'symbols' | 'feeds' | 'academy' | 'keys' | 'cms'>(
    'symbols'
  );
  const [cmsSearch, setCmsSearch] = useState('');
  const [cmsSectionFilter, setCmsSectionFilter] = useState<'all' | CmsSectionId>('all');
  const [cmsDrafts, setCmsDrafts] = useState<Record<string, string>>({});
  const [savingCms, setSavingCms] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [planDraft, setPlanDraft] = useState<SubscriptionPlansConfig>(FALLBACK_PLANS);
  const [savingPlans, setSavingPlans] = useState(false);

  // Add Symbol Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSymbol, setNewSymbol] = useState('');
  const [newNameFa, setNewNameFa] = useState('');
  const [newMarket, setNewMarket] = useState<MarketCategory>('fx');
  const [newUnit, setNewUnit] = useState<'تومان' | 'دلار' | 'واحد'>('تومان');
  const [newPrice, setNewPrice] = useState('');
  const [newSourceLabel, setNewSourceLabel] = useState('نرخ اختصاصی مدیر');

  // Inline Price Overrides
  const [overrideInputs, setOverrideInputs] = useState<Record<string, string>>({});
  const [searchFilter, setSearchFilter] = useState('');

  // Academy Form
  const [artTitle, setArtTitle] = useState('');
  const [artCategory, setArtCategory] = useState('طلا و سکه');
  const [artLevel, setArtLevel] = useState<'مقدماتی' | 'متوسط' | 'تخصصی'>('مقدماتی');
  const [artSummary, setArtSummary] = useState('');
  const [artBody, setArtBody] = useState('');

  // Sponsor Form
  const [spTitle, setSpTitle] = useState('');
  const [spCategory, setSpCategory] = useState('طلافروشی / صرافی همکار');
  const [spDesc, setSpDesc] = useState('');
  const [spUrl, setSpUrl] = useState('');

  const showNotice = useCallback((msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const f of CMS_FIELDS) {
      next[f.key] = cmsOverrides[f.key] ?? f.defaultValue;
    }
    setCmsDrafts(next);
  }, [cmsOverrides]);

  const filteredCmsFields = useMemo(() => {
    const q = cmsSearch.trim().toLowerCase();
    return CMS_FIELDS.filter((f) => {
      if (cmsSectionFilter !== 'all' && f.section !== cmsSectionFilter) return false;
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.key.toLowerCase().includes(q) ||
        f.defaultValue.toLowerCase().includes(q) ||
        (cmsDrafts[f.key] ?? '').toLowerCase().includes(q)
      );
    });
  }, [cmsSearch, cmsSectionFilter, cmsDrafts]);

  async function handleSaveAllCms() {
    setSavingCms(true);
    const updates: Record<string, string | null> = {};
    for (const f of CMS_FIELDS) {
      const val = (cmsDrafts[f.key] ?? f.defaultValue).trim();
      if (!val || val === f.defaultValue) {
        if (cmsOverrides[f.key] !== undefined) {
          updates[f.key] = null;
        }
      } else if (val !== cmsOverrides[f.key]) {
        updates[f.key] = val;
      }
    }
    if (Object.keys(updates).length === 0) {
      showNotice('تغییری نسبت به نسخه منتشرشده فعلی وجود ندارد.');
      setSavingCms(false);
      return;
    }
    await saveCmsUpdates(updates);
    setSavingCms(false);
  }

  const loadAdminOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/overview');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showNotice((err as { error?: string }).error || 'عدم دسترسی به داشبورد مدیریت');
        return;
      }
      const json = (await res.json()) as AdminOverviewResponse;
      setData(json);
      if (json.subscriptionConfig) {
        setPlanDraft(json.subscriptionConfig);
      }
      const map: Record<string, string> = {};
      json.assets.forEach((a) => {
        map[a.id] = a.overridePrice ? String(a.overridePrice) : '';
      });
      setOverrideInputs(map);
    } catch {
      showNotice('خطا در بارگذاری داشبورد مدیریت');
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  async function handleForceSync() {
    setSyncing(true);
    try {
      await adminFetch('/api/markets/sync', { method: 'POST' });
      await loadAdminOverview();
      onMarketsMutated();
      showNotice('تمام منابع زنده (TGJU، والکس، نوبیتکس، CoinGecko و یاهو) همگام‌سازی شدند.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleCreateAsset(e: React.FormEvent) {
    e.preventDefault();
    const res = await adminFetch('/api/admin/assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol: newSymbol,
        nameFa: newNameFa,
        market: newMarket,
        unit: newUnit,
        price: Number(newPrice),
        sourceLabel: newSourceLabel,
        partnerActionLabel: 'مشاهده جزئیات نرخ',
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showNotice(json.error || 'خطا در افزودن نماد');
      return;
    }
    setNewSymbol('');
    setNewNameFa('');
    setNewPrice('');
    setShowAddForm(false);
    await loadAdminOverview();
    onMarketsMutated();
    showNotice('نماد جدید با موفقیت به تابلو اضافه شد.');
  }

  async function handleToggleEnabled(asset: MarketAsset) {
    await adminFetch(`/api/admin/assets/${encodeURIComponent(asset.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: asset.enabled === false }),
    });
    await loadAdminOverview();
    onMarketsMutated();
    showNotice(
      asset.enabled === false
        ? `نماد ${asset.nameFa} در تابلوی عمومی فعال شد.`
        : `نماد ${asset.nameFa} از تابلوی عمومی مخفی شد.`
    );
  }

  async function handleSaveOverride(assetId: string, clear = false) {
    const raw = overrideInputs[assetId];
    const overridePrice = clear ? null : Number(raw);
    if (!clear && (overridePrice === null || !Number.isFinite(overridePrice) || overridePrice <= 0)) {
      showNotice('برای ثبت نرخ دستی، عدد مثبت معتبر وارد کنید.');
      return;
    }
    const res = await adminFetch(`/api/admin/assets/${encodeURIComponent(assetId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ overridePrice }),
    });
    if (res.ok) {
      await loadAdminOverview();
      onMarketsMutated();
      showNotice(clear ? 'نرخ به منبع زنده خودکار بازگشت.' : 'نرخ دستی روی نماد اعمال شد.');
    }
  }

  async function handleDeleteAsset(assetId: string) {
    const res = await adminFetch(`/api/admin/assets/${encodeURIComponent(assetId)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      showNotice(json.error || 'حذف انجام نشد');
      return;
    }
    await loadAdminOverview();
    onMarketsMutated();
    showNotice('نماد سفارشی حذف شد.');
  }

  async function handleAddArticle(e: React.FormEvent) {
    e.preventDefault();
    const res = await adminFetch('/api/academy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: artTitle,
        category: artCategory,
        level: artLevel,
        summary: artSummary,
        body: artBody,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showNotice(json.error || 'خطا در ثبت مقاله');
      return;
    }
    setArtTitle('');
    setArtSummary('');
    setArtBody('');
    await loadAdminOverview();
    showNotice('مقاله آموزشی جدید منتشر شد.');
  }

  async function handleDeleteArticle(id: string) {
    await adminFetch(`/api/academy/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadAdminOverview();
    showNotice('مقاله حذف شد.');
  }

  async function handleToggleApiKey(key: IssuedApiKey) {
    await adminFetch(`/api/admin/keys/${encodeURIComponent(key.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !key.active }),
    });
    await loadAdminOverview();
    showNotice(`وضعیت کلید ${key.businessName} به‌روزرسانی شد.`);
  }

  async function handleSavePlans(e: React.FormEvent) {
    e.preventDefault();
    setSavingPlans(true);
    try {
      const res = await adminFetch('/api/admin/plans', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(planDraft),
      });
      if (!res.ok) {
        showNotice('ذخیره تنظیمات اشتراک با خطا مواجه شد.');
        return;
      }
      await loadAdminOverview();
      onPlansMutated?.();
      showNotice('تعرفه‌ها، محدودیت‌های رایگان و تنظیمات فاکتور ایمیلی ذخیره شد.');
    } finally {
      setSavingPlans(false);
    }
  }

  async function handleToggleOrderStatus(
    order: CheckoutOrder,
    explicitStatus?: 'activated' | 'cancelled'
  ) {
    const nextStatus =
      explicitStatus ?? (order.status === 'activated' ? 'cancelled' : 'activated');
    const res = await adminFetch(`/api/admin/orders/${encodeURIComponent(order.invoiceId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadAdminOverview();
      showNotice(
        nextStatus === 'activated'
          ? `اشتراک ${order.invoiceId} تایید و فعال شد.`
          : `سفارش ${order.invoiceId} لغو شد.`
      );
    }
  }

  async function handleAddSponsor(e: React.FormEvent) {
    e.preventDefault();
    const res = await adminFetch('/api/admin/sponsors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: spTitle,
        category: spCategory,
        description: spDesc,
        targetUrl: spUrl,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showNotice((json as { error?: string }).error || 'ثبت اسپانسر ناموفق بود.');
      return;
    }
    setSpTitle('');
    setSpDesc('');
    setSpUrl('');
    await loadAdminOverview();
    showNotice('معرفی همکار با برچسب «حمایت‌شده» ثبت و فعال شد.');
  }

  async function handleToggleSponsor(sp: SponsoredPartner) {
    await adminFetch(`/api/admin/sponsors/${encodeURIComponent(sp.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !sp.active }),
    });
    await loadAdminOverview();
    showNotice('وضعیت جایگاه حمایت‌شده به‌روزرسانی شد.');
  }

  async function handleDeleteSponsor(id: string) {
    await adminFetch(`/api/admin/sponsors/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadAdminOverview();
    showNotice('جایگاه حمایت‌شده حذف شد.');
  }

  async function handleToggleStorefront(st: StorefrontRatePage) {
    await adminFetch(`/api/admin/stores/${encodeURIComponent(st.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !st.active }),
    });
    await loadAdminOverview();
    showNotice(`وضعیت صفحه فروشگاه ${st.shopName} به‌روزرسانی شد.`);
  }

  async function handleDeleteStorefront(id: string) {
    await adminFetch(`/api/admin/stores/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadAdminOverview();
    showNotice('صفحه فروشگاه حذف شد.');
  }

  async function handleToggleBotRequest(reqItem: BotServiceRequest) {
    const nextStatus = reqItem.status === 'active' ? 'pending' : 'active';
    await adminFetch(`/api/admin/bot-requests/${encodeURIComponent(reqItem.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadAdminOverview();
    showNotice(`وضعیت ربات اختصاصی ${reqItem.businessName} تغییر یافت.`);
  }

  const assets = data?.assets ?? [];
  const filteredAssets = assets.filter((a) => {
    const q = searchFilter.trim().toLowerCase();
    return !q || a.nameFa.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q);
  });

  const onlineFeedCount = data?.feeds.filter((f) => f.status === 'online').length ?? 0;
  const activeOrdersCount =
    data?.orders.filter((o) => o.status === 'activated').length ?? 0;
  const totalActiveRevenue =
    data?.orders
      .filter((o) => o.status === 'activated')
      .reduce((acc, o) => acc + (o.amountToman || 0), 0) ?? 0;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header & Global Sync */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-white/10">
        <div>
          <p className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-1">
            پنل مدیریت و عملیات پایانه NEXORA
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white">
            داشبورد مدیریت نمادها، منابع نرخ و محتوای آکادمی
          </h1>
        </div>

        <button
          type="button"
          onClick={handleForceSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'در حال دریافت از منابع...' : 'همگام‌سازی زنده منابع'}</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg border border-[#D4A853]/50 bg-[#D4A853]/10 text-xs font-medium text-neutral-900 dark:text-white">
          {feedback}
        </div>
      )}

      {/* 4 Admin Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A]">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">نمادهای فعال / کل</div>
          <div className="font-mono-num text-2xl font-bold text-neutral-950 dark:text-white mt-1 text-right">
            {assets.filter((a) => a.enabled !== false).length} / {assets.length}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A]">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">منابع داده آنلاین</div>
          <div className="font-mono-num text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 text-right">
            {onlineFeedCount} / {data?.feeds.length ?? 5}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A]">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">کلیدهای API صادرشده</div>
          <div className="font-mono-num text-2xl font-bold text-neutral-950 dark:text-white mt-1 text-right">
            {data?.apiKeys.length ?? 0}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A]">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">اشتراک‌های فعال</div>
          <div className="font-mono-num text-2xl font-bold text-[#9A742B] dark:text-[#D4A853] mt-1 text-right">
            {activeOrdersCount} / {data?.orders.length ?? 0}
          </div>
          {totalActiveRevenue > 0 && (
            <div className="font-mono-num text-[11px] text-neutral-500 mt-0.5 text-right">
              {formatToman(totalActiveRevenue)} تومان
            </div>
          )}
        </div>
      </div>

      <TelegramBotAdminWidget onNotify={showNotice} />

      <NewsletterAdminWidget onNotify={showNotice} />

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 overflow-x-auto max-w-full w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('symbols')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'symbols'
              ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>مدیریت نمادها و نرخ‌ها</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('feeds')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'feeds'
              ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>سلامت منابع قیمت</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('academy')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'academy'
              ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>مدیریت مقالات آکادمی</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('keys')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'keys'
              ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>اشتراک‌ها، تعرفه و API</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('cms')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'cms'
              ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          <span>محتوای سایت (CMS)</span>
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-neutral-200/60 dark:bg-white/5 animate-pulse" />
      ) : (
        <>
          {/* TAB 1: SYMBOLS MANAGEMENT */}
          {activeTab === 'symbols' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="جستجو در نمادها..."
                  className="px-3.5 py-2 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white w-full sm:w-72"
                />

                <button
                  type="button"
                  onClick={() => setShowAddForm((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showAddForm ? 'بستن فرم افزودن' : 'افزودن نماد جدید'}</span>
                </button>
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleCreateAsset}
                  className="p-5 rounded-xl border border-[#D4A853]/50 bg-white dark:bg-[#10141A] grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3"
                >
                  <input
                    type="text"
                    value={symbolValueFallback(newSymbol)}
                    onChange={(e) => setNewSymbol(e.target.value)}
                    placeholder="کد نماد (مثلاً CHF/IRR)"
                    className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newNameFa}
                    onChange={(e) => setNewNameFa(e.target.value)}
                    placeholder="نام فارسی (مثلاً فرانک سوئیس)"
                    className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                  <select
                    value={newMarket}
                    onChange={(e) => setNewMarket(e.target.value as MarketCategory)}
                    className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  >
                    <option value="fx">ارزهای خارجی</option>
                    <option value="gold">طلا و سکه</option>
                    <option value="crypto">رمزارزها</option>
                    <option value="tse">بورس ایران</option>
                    <option value="commodities">کالاهای جهانی</option>
                  </select>
                  <select
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value as 'تومان' | 'دلار' | 'واحد')}
                    className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  >
                    <option value="تومان">تومان</option>
                    <option value="دلار">دلار</option>
                    <option value="واحد">واحد</option>
                  </select>
                  <input
                    type="number"
                    step="any"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="قیمت اولیه"
                    className="px-3 py-2 text-xs font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] cursor-pointer"
                  >
                    ثبت در تابلو
                  </button>
                </form>
              )}

              <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] overflow-x-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-white/10 text-neutral-500 dark:text-neutral-400">
                      <th className="py-3 px-4">نماد و بازار</th>
                      <th className="py-3 px-4 text-left">نرخ فعلی</th>
                      <th className="py-3 px-4">منبع</th>
                      <th className="py-3 px-4">تنظیم دستی قیمت (Override)</th>
                      <th className="py-3 px-4">وضعیت نمایش</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-white/10">
                    {filteredAssets.map((asset) => {
                      const isEnabled = asset.enabled !== false;
                      return (
                        <tr key={asset.id} className="hover:bg-neutral-50 dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-4">
                            <div className="font-bold text-neutral-950 dark:text-white">
                              {asset.nameFa}
                            </div>
                            <div className="text-[11px] text-neutral-500 mt-0.5">
                              <span className="font-mono-num">{asset.symbol}</span> ·{' '}
                              {MARKET_LABELS[asset.market]}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-left font-mono-num font-semibold text-neutral-950 dark:text-white">
                            {formatPrice(asset.price, asset.unit)}{' '}
                            {asset.unit !== 'دلار' ? asset.unit : ''}
                          </td>
                          <td className="py-3 px-4 text-neutral-600 dark:text-neutral-400">
                            {asset.sourceLabel}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="any"
                                value={overrideInputs[asset.id] ?? ''}
                                onChange={(e) =>
                                  setOverrideInputs((prev) => ({
                                    ...prev,
                                    [asset.id]: e.target.value,
                                  }))
                                }
                                placeholder="نرخ خودکار منبع"
                                className="w-32 px-2.5 py-1.5 font-mono-num rounded-md border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveOverride(asset.id, false)}
                                title="اعمال نرخ دستی"
                                className="p-1.5 rounded-md bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600/25 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              {asset.overridePrice !== null && asset.overridePrice !== undefined && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveOverride(asset.id, true)}
                                  title="بازگشت به نرخ خودکار"
                                  className="p-1.5 rounded-md bg-neutral-200/70 dark:bg-white/10 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleToggleEnabled(asset)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                                  isEnabled
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-neutral-200 dark:bg-white/10 text-neutral-500'
                                }`}
                              >
                                {isEnabled ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                                <span>{isEnabled ? 'فعال در تابلو' : 'مخفی'}</span>
                              </button>

                              {asset.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAsset(asset.id)}
                                  aria-label="حذف نماد"
                                  className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: UPSTREAM FEED HEALTH */}
          {activeTab === 'feeds' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data?.feeds.map((feed) => (
                <div
                  key={feed.id}
                  className="p-5 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] flex items-start justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-bold text-neutral-950 dark:text-white">
                      {feed.name}
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                      {feed.note}
                    </p>
                    <div className="text-[11px] text-neutral-400 mt-3">
                      آخرین بررسی: {formatPersianTime(feed.lastChecked)} · تأخیر پاسخ:{' '}
                      <span className="font-mono-num">{feed.latencyMs}ms</span>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 ${
                      feed.status === 'online'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {feed.status === 'online' ? 'متصل و معتبر' : 'حالت پشتیبان'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: ACADEMY CMS */}
          {activeTab === 'academy' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleAddArticle}
                className="lg:col-span-5 p-5 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] space-y-3 h-fit"
              >
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  انتشار درس جدید در آکادمی
                </h3>
                <input
                  type="text"
                  value={artTitle}
                  onChange={(e) => setArtTitle(e.target.value)}
                  placeholder="عنوان مقاله آموزشی..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={artCategory}
                    onChange={(e) => setArtCategory(e.target.value)}
                    placeholder="دسته‌بندی"
                    className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  />
                  <select
                    value={artLevel}
                    onChange={(e) => setArtLevel(e.target.value as 'مقدماتی' | 'متوسط' | 'تخصصی')}
                    className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                  >
                    <option value="مقدماتی">مقدماتی</option>
                    <option value="متوسط">متوسط</option>
                    <option value="تخصصی">تخصصی</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={artSummary}
                  onChange={(e) => setArtSummary(e.target.value)}
                  placeholder="خلاصه یک‌خطی..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                />
                <textarea
                  rows={4}
                  value={artBody}
                  onChange={(e) => setArtBody(e.target.value)}
                  placeholder="متن کامل آموزش..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] cursor-pointer"
                >
                  انتشار در صفحه آموزش
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {data?.academyArticles.map((art) => (
                  <div
                    key={art.id}
                    className="p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] flex items-start justify-between gap-4"
                  >
                    <div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {art.category} · {art.level} · {art.publishedAt}
                      </div>
                      <h4 className="text-sm font-bold text-neutral-950 dark:text-white mt-1">
                        {art.title}
                      </h4>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                        {art.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteArticle(art.id)}
                      aria-label="حذف مقاله"
                      className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-md cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: SUBSCRIPTION SETTINGS, API KEYS & ORDERS */}
          {activeTab === 'keys' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSavePlans}
                className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-white/10">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                      تنظیمات اشتراک، تعرفه پلن‌ها و محدودیت‌های نسخه رایگان
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      تعرفه‌های نمایش‌داده‌شده در صفحه اشتراک، سقف استفاده رایگان و ارسال خودکار ایمیل فاکتور از این بخش کنترل می‌شوند.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={savingPlans}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingPlans ? 'در حال ذخیره...' : 'ذخیره تنظیمات اشتراک'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block text-neutral-500 dark:text-neutral-400 mb-1.5">
                      تعرفه ماهانه نکسورا پرو (تومان)
                    </label>
                    <input
                      type="number"
                      value={planDraft.proMonthlyToman}
                      onChange={(e) =>
                        setPlanDraft((p) => ({ ...p, proMonthlyToman: Number(e.target.value) || 0 }))
                      }
                      className="w-full px-3 py-2 font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-500 dark:text-neutral-400 mb-1.5">
                      پرو سالانه · معادل ماهانه (تومان)
                    </label>
                    <input
                      type="number"
                      value={planDraft.proAnnualMonthlyToman}
                      onChange={(e) =>
                        setPlanDraft((p) => ({
                          ...p,
                          proAnnualMonthlyToman: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-3 py-2 font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-500 dark:text-neutral-400 mb-1.5">
                      سقف نمادهای دیده‌بان رایگان
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={planDraft.freeWatchlistLimit}
                      onChange={(e) =>
                        setPlanDraft((p) => ({
                          ...p,
                          freeWatchlistLimit: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full px-3 py-2 font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-500 dark:text-neutral-400 mb-1.5">
                      تعرفه ماهانه میز تجاری (تومان)
                    </label>
                    <input
                      type="number"
                      value={planDraft.businessMonthlyToman}
                      onChange={(e) =>
                        setPlanDraft((p) => ({
                          ...p,
                          businessMonthlyToman: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-3 py-2 font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-500 dark:text-neutral-400 mb-1.5">
                      میز تجاری سالانه · معادل ماهانه (تومان)
                    </label>
                    <input
                      type="number"
                      value={planDraft.businessAnnualMonthlyToman}
                      onChange={(e) =>
                        setPlanDraft((p) => ({
                          ...p,
                          businessAnnualMonthlyToman: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-3 py-2 font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-500 dark:text-neutral-400 mb-1.5">
                      سقف هشدار قیمتی رایگان
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={planDraft.freeAlertsLimit}
                      onChange={(e) =>
                        setPlanDraft((p) => ({
                          ...p,
                          freeAlertsLimit: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full px-3 py-2 font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-500 dark:text-neutral-400 mb-1.5">
                      آیدی تلگرام دریافت سفارش‌های خرید (بدون @)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={planDraft.ownerTelegramHandle ?? 'Named_kian'}
                      onChange={(e) =>
                        setPlanDraft((p) => ({
                          ...p,
                          ownerTelegramHandle: e.target.value.replace(/^@+/, ''),
                        }))
                      }
                      placeholder="Named_kian"
                      className="w-full px-3 py-2 font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white text-left"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planDraft.sendInvoiceEmail}
                    onChange={(e) =>
                      setPlanDraft((p) => ({ ...p, sendInvoiceEmail: e.target.checked }))
                    }
                    className="rounded border-neutral-300 dark:border-white/20 accent-[#D4A853]"
                  />
                  <span>ارسال خودکار ایمیل تایید و فاکتور رسمی (از طریق Resend) هنگام فعال‌سازی اشتراک</span>
                </label>
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    کلیدهای API صادرشده برای مشتریان B2B
                  </h3>
                  <div className="divide-y divide-neutral-200 dark:divide-white/10">
                    {data?.apiKeys.map((k) => (
                      <div key={k.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-bold text-neutral-950 dark:text-white">
                            {k.businessName}
                          </div>
                          <div className="font-mono-num text-[11px] text-neutral-500 mt-0.5">
                            {k.key} · {k.rateLimitPerMin} req/min
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleApiKey(k)}
                          className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                            k.active
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/15 text-rose-500'
                          }`}
                        >
                          {k.active ? 'فعال' : 'مسدود'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    سفارش‌ها و اشتراک‌های ثبت‌شده
                  </h3>
                  {data?.orders.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-4">هنوز سفارشی ثبت نشده است.</p>
                  ) : (
                    <div className="divide-y divide-neutral-200 dark:divide-white/10">
                      {data?.orders.map((ord) => {
                        const isPending = ord.status === 'pending';
                        const isActivated = ord.status === 'activated';
                        return (
                          <div
                            key={ord.invoiceId}
                            className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 font-bold text-neutral-950 dark:text-white">
                                <span>{ord.planName}</span>
                                {ord.amountToman ? (
                                  <span className="font-mono-num text-neutral-500 font-normal">
                                    ({formatToman(ord.amountToman)} ت)
                                  </span>
                                ) : null}
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    isActivated
                                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                      : isPending
                                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                        : 'bg-rose-500/15 text-rose-500'
                                  }`}
                                >
                                  {isActivated
                                    ? 'فعال'
                                    : isPending
                                      ? 'در انتظار تایید تلگرام'
                                      : 'لغو شده'}
                                </span>
                              </div>
                              <div className="text-neutral-500 mt-0.5">
                                {ord.contact} · {ord.billingCycle === 'annual' ? 'سالانه' : 'ماهانه'} ·{' '}
                                <span className="font-mono-num text-[#9A742B] dark:text-[#D4A853]">
                                  {ord.invoiceId}
                                </span>
                                {ord.invoiceEmailSent ? ' · ایمیل شد' : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isActivated && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleOrderStatus(ord, 'activated')}
                                  className="px-2.5 py-1 rounded-md font-semibold bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] cursor-pointer"
                                >
                                  تایید و فعال‌سازی
                                </button>
                              )}
                              {ord.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleOrderStatus(ord, 'cancelled')}
                                  className="px-2.5 py-1 rounded-md font-medium bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                                >
                                  لغو
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Sponsored Partners + Store Rate Pages + Branded Bot Requests Management */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 1. Sponsored Partners («حمایت‌شده») */}
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                      جایگاه‌های تبلیغ و معرفی حمایت‌شده
                    </h3>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      تمام موارد این فهرست با برچسب شفاف «حمایت‌شده» نمایش داده می‌شوند.
                    </p>
                  </div>

                  <form onSubmit={handleAddSponsor} className="space-y-2.5 text-xs">
                    <input
                      type="text"
                      required
                      value={spTitle}
                      onChange={(e) => setSpTitle(e.target.value)}
                      placeholder="نام برند / فروشگاه همکار"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={spCategory}
                      onChange={(e) => setSpCategory(e.target.value)}
                      placeholder="دسته‌بندی (مثلاً طلافروشی معتبر)"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                    <input
                      type="text"
                      required
                      value={spDesc}
                      onChange={(e) => setSpDesc(e.target.value)}
                      placeholder="معرفی کوتاه خدمات همکار"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                    />
                    <input
                      type="url"
                      dir="ltr"
                      required
                      value={spUrl}
                      onChange={(e) => setSpUrl(e.target.value)}
                      placeholder="https://example.ir"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white text-left"
                    />
                    <button
                      type="submit"
                      className="w-full py-2 font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] cursor-pointer"
                    >
                      افزودن همکار حمایت‌شده
                    </button>
                  </form>

                  <div className="divide-y divide-neutral-200 dark:divide-white/10">
                    {(data?.sponsors ?? []).length === 0 ? (
                      <p className="text-[11px] text-neutral-500 py-2">هنوز جایگاه حمایت‌شده‌ای ثبت نشده است.</p>
                    ) : (
                      data?.sponsors?.map((sp) => (
                        <div key={sp.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold text-neutral-950 dark:text-white truncate">
                              {sp.title}
                            </div>
                            <div className="text-[11px] text-neutral-500 truncate">{sp.category}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleSponsor(sp)}
                              className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                                sp.active
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-neutral-500/15 text-neutral-500'
                              }`}
                            >
                              {sp.active ? 'فعال' : 'مخفی'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSponsor(sp.id)}
                              aria-label="حذف"
                              className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 2. Dedicated Store Rate Pages */}
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    صفحات قیمت اختصاصی فروشگاه‌ها
                  </h3>
                  {(data?.storefronts ?? []).length === 0 ? (
                    <p className="text-xs text-neutral-500 py-4">هنوز صفحه اختصاصی فروشگاهی ساخته نشده است.</p>
                  ) : (
                    <div className="divide-y divide-neutral-200 dark:divide-white/10">
                      {data?.storefronts?.map((st) => (
                        <div key={st.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <a
                              href={`/?store=${encodeURIComponent(st.slug)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-neutral-950 dark:text-white hover:text-[#D4A853] block truncate"
                            >
                              {st.shopName}
                            </a>
                            <div className="text-[11px] text-neutral-500 truncate">
                              /{st.slug} · {st.phone || `@${st.telegramHandle}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleStorefront(st)}
                              className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                                st.active
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/15 text-rose-500'
                              }`}
                            >
                              {st.active ? 'فعال' : 'غیرفعال'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStorefront(st.id)}
                              aria-label="حذف"
                              className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. White-Label Telegram Bot Requests */}
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    درخواست‌های ربات تلگرام با برند مشتری
                  </h3>
                  {(data?.botRequests ?? []).length === 0 ? (
                    <p className="text-xs text-neutral-500 py-4">هنوز درخواستی ثبت نشده است.</p>
                  ) : (
                    <div className="divide-y divide-neutral-200 dark:divide-white/10">
                      {data?.botRequests?.map((reqItem) => (
                        <div key={reqItem.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold text-neutral-950 dark:text-white truncate">
                              {reqItem.botBrandTitle}
                            </div>
                            <div className="text-[11px] text-neutral-500 truncate">
                              {reqItem.businessName} · {reqItem.contact} · {reqItem.dailyDigestHour}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleBotRequest(reqItem)}
                            className={`px-2 py-1 rounded text-[11px] shrink-0 cursor-pointer ${
                              reqItem.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {reqItem.status === 'active' ? 'راه‌اندازی شده' : 'در انتظار بررسی'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: SITE-WIDE CMS MANAGER */}
          {activeTab === 'cms' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[#D4A853]/35 bg-[#D4A853]/5 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    مدیریت یکپارچه تمام متن‌ها و تیترهای سایت (CMS)
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    می‌توانید همین‌جا تمام متون سایت را یکجا ویرایش کنید یا با زدن دکمه «ویرایش مستقیم روی صفحات»، حالت طراحی زنده را روشن کرده و مستقیماً روی هر متن داخل صفحات کلیک کنید.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditMode(true);
                      onOpenVisualCms?.();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>شروع ویرایش مستقیم روی صفحات سایت</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingCms}
                    onClick={handleSaveAllCms}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{savingCms ? 'در حال ذخیره...' : 'ذخیره و انتشار تغییرات'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingCms || Object.keys(cmsOverrides).length === 0}
                    onClick={async () => {
                      setSavingCms(true);
                      await resetAllCms();
                      setSavingCms(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-neutral-300 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>بازگشت همه به پیش‌فرض</span>
                  </button>
                </div>
              </div>

              {/* Search & Section Filter */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-4 h-4 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={cmsSearch}
                    onChange={(e) => setCmsSearch(e.target.value)}
                    placeholder="جستجو در عنوان یا متن بخش‌ها..."
                    className="w-full pr-9 pl-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white"
                  />
                </div>

                <select
                  value={cmsSectionFilter}
                  onChange={(e) => setCmsSectionFilter(e.target.value as 'all' | CmsSectionId)}
                  className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white"
                >
                  <option value="all">همه بخش‌های سایت ({CMS_FIELDS.length})</option>
                  {(Object.keys(CMS_SECTION_LABELS) as CmsSectionId[]).map((sec) => (
                    <option key={sec} value={sec}>
                      {CMS_SECTION_LABELS[sec]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Fields List */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredCmsFields.map((field) => {
                  const val = cmsDrafts[field.key] ?? field.defaultValue;
                  const isOverridden = cmsOverrides[field.key] !== undefined;
                  const isDirty = val.trim() !== (cmsOverrides[field.key] ?? field.defaultValue).trim();

                  return (
                    <div
                      key={field.key}
                      className={`rounded-xl border p-4 space-y-2.5 bg-white dark:bg-[#10141A] ${
                        isOverridden || isDirty
                          ? 'border-[#D4A853]/50'
                          : 'border-neutral-200 dark:border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-medium text-[#9A742B] dark:text-[#D4A853]">
                            {CMS_SECTION_LABELS[field.section]}
                          </span>
                          <div className="text-xs font-bold text-neutral-950 dark:text-white mt-0.5">
                            {field.label}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isOverridden && (
                            <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853]">
                              ویرایش‌شده
                            </span>
                          )}
                          {isOverridden && (
                            <button
                              type="button"
                              title="بازگردانی این فیلد به پیش‌فرض"
                              onClick={async () => {
                                await saveCmsUpdates({ [field.key]: null });
                              }}
                              className="p-1 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {field.multiline ? (
                        <textarea
                          rows={3}
                          value={val}
                          onChange={(e) =>
                            setCmsDrafts((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-950 dark:text-white leading-relaxed"
                        />
                      ) : (
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setCmsDrafts((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-950 dark:text-white"
                        />
                      )}

                      <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                        <span className="font-mono-num truncate">{field.key}</span>
                        {isDirty && (
                          <button
                            type="button"
                            onClick={async () => {
                              const cleaned = val.trim();
                              await saveCmsUpdates({
                                [field.key]: !cleaned || cleaned === field.defaultValue ? null : cleaned,
                              });
                            }}
                            className="px-2.5 py-1 rounded bg-[#D4A853] text-[#090B0E] font-semibold cursor-pointer shrink-0"
                          >
                            ذخیره همین مورد
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function symbolValueFallback(val: string) {
  return val;
}
