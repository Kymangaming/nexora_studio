import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Lock, LogIn, Moon, ShieldAlert, Sun } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { FooterNewsletter } from './components/FooterNewsletter.tsx';
import { HeroTerminal } from './components/HeroTerminal.tsx';
import { InteractiveMarketChart } from './components/InteractiveMarketChart.tsx';
import { MarketAiAnalyst } from './components/MarketAiAnalyst.tsx';
import { MarketsTable } from './components/MarketsTable.tsx';
import { SponsoredShowcase } from './components/SponsoredShowcase.tsx';
import { StoreRatePageView } from './components/StoreRatePageView.tsx';
import { TopBar } from './components/TopBar.tsx';
import { WidgetEmbedView } from './components/WidgetEmbedView.tsx';
import {
  activateCloudOrder,
  createCloudAlert,
  createCloudHolding,
  deleteCloudAlert,
  deleteCloudHolding,
  ensureUserWorkspace,
  loadUserAlerts,
  loadUserHoldings,
  markCloudAlertTriggered,
  saveUserTelegramChatId,
  saveUserWatchlist,
} from './lib/cloudWorkspace.ts';
import { CmsProvider, EditableText } from './lib/cmsContext.tsx';
import { adminFetch, auth, googleProvider } from './lib/firebase.ts';
import type {
  CheckoutOrder,
  MarketAsset,
  MarketCategory,
  MarketsResponse,
  PageView,
  PortfolioHolding,
  PriceAlert,
  SponsoredPartner,
  SubscriptionPlansConfig,
  SubscriptionTier,
} from './types/market.ts';
import { formatToman } from './utils/formatters.ts';

const ArbitrageAndPortfolio = lazy(() =>
  import('./components/ArbitrageAndPortfolio.tsx').then((m) => ({
    default: m.ArbitrageAndPortfolio,
  }))
);
const WatchlistAndAlerts = lazy(() =>
  import('./components/WatchlistAndAlerts.tsx').then((m) => ({ default: m.WatchlistAndAlerts }))
);
const AcademyPage = lazy(() =>
  import('./components/AcademyPage.tsx').then((m) => ({ default: m.AcademyPage }))
);
const MonetizationHub = lazy(() =>
  import('./components/MonetizationHub.tsx').then((m) => ({ default: m.MonetizationHub }))
);
const DeveloperApiPortal = lazy(() =>
  import('./components/DeveloperApiPortal.tsx').then((m) => ({ default: m.DeveloperApiPortal }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard.tsx').then((m) => ({ default: m.AdminDashboard }))
);
const CheckoutModal = lazy(() =>
  import('./components/CheckoutModal.tsx').then((m) => ({ default: m.CheckoutModal }))
);

const VALID_PAGES: PageView[] = ['terminal', 'analytics', 'academy', 'monetization', 'admin'];

const PAGE_SEO: Record<PageView, { title: string; description: string }> = {
  terminal: {
    title: 'NEXORA | پایانه نرخ لحظه‌ای طلا، سکه، ارز و کریپتو',
    description:
      'رصد لحظه‌ای نرخ دلار، طلای ۱۸ عیار، سکه امامی و رمزارزها از مراجع TGJU و والکس همراه با حباب‌سنج سکه، تحلیلگر هوشمند و وب‌سرویس API.',
  },
  analytics: {
    title: 'NEXORA | آربیتراژ حباب سکه، پورتفوی و هشدار تلگرام',
    description:
      'محاسبه حباب ذاتی سکه امامی، اسپرد تتر به دلار، ارزش‌گذاری پورتفوی دارایی‌ها و ثبت هشدار قیمتی با ارسال فوری در تلگرام.',
  },
  academy: {
    title: 'NEXORA | آکادمی تحلیل و شبیه‌ساز حباب و تورم',
    description:
      'یادگیری تخصصی تحلیل بازارهای مالی، محاسبه حباب طلا و سکه و شبیه‌سازی حفظ ارزش دارایی در برابر تورم.',
  },
  monetization: {
    title: 'NEXORA | پلن‌های اشتراک و وب‌سرویس API نرخ بازار',
    description:
      'اشتراک‌های تحلیلی نکسورا پرو و میز تجاری به همراه کلید اختصاصی وب‌سرویس REST API و ویجت‌های قابل نصب.',
  },
  admin: {
    title: 'NEXORA | پنل مدیریت مالک سامانه',
    description: 'پنل اختصاصی مدیریت نمادها، پلن‌های اشتراک، ربات تلگرام و خبرنامه هفتگی.',
  },
};

const DEFAULT_WATCHLIST = ['usd-irr', 'gold-18k', 'btc-usd', 'usdt-irr'];
const DEFAULT_HOLDINGS: PortfolioHolding[] = [
  { id: 'h-1', assetId: 'coin-emami', amount: 1, avgBuyPrice: 238000000 },
  { id: 'h-2', assetId: 'usdt-irr', amount: 500, avgBuyPrice: 282000 },
];

function parsePageFromHash(): PageView {
  try {
    const hashRaw = window.location.hash.replace(/^#\/?/, '').trim() as PageView;
    if (VALID_PAGES.includes(hashRaw)) return hashRaw;
    const queryRaw = new URLSearchParams(window.location.search).get('page')?.trim() as PageView;
    return VALID_PAGES.includes(queryRaw) ? queryRaw : 'terminal';
  } catch {
    return 'terminal';
  }
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function dispatchTelegramAlert(alert: PriceAlert, liveAsset: MarketAsset, chatId: string) {
  fetch('/api/alerts/dispatch-telegram', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nameFa: alert.nameFa,
      symbol: alert.symbol,
      condition: alert.condition,
      targetPrice: alert.targetPrice,
      currentPrice: liveAsset.price,
      unit: liveAsset.unit,
      telegramChatId: chatId.trim(),
    }),
  }).catch(() => {
    // Non-blocking background dispatch
  });
}

function PageLoader() {
  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-12 space-y-6">
      <div className="h-8 w-64 rounded-lg bg-neutral-200/70 dark:bg-white/5 animate-pulse" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-64 rounded-xl bg-neutral-200/70 dark:bg-white/5 animate-pulse" />
        <div className="h-64 rounded-xl bg-neutral-200/70 dark:bg-white/5 animate-pulse" />
      </div>
    </div>
  );
}

const DEFAULT_PLANS_CONFIG: SubscriptionPlansConfig = {
  proMonthlyToman: 290000,
  proAnnualMonthlyToman: 210000,
  businessMonthlyToman: 990000,
  businessAnnualMonthlyToman: 690000,
  freeWatchlistLimit: 5,
  freeAlertsLimit: 2,
  sendInvoiceEmail: true,
  ownerTelegramHandle: 'Named_kian',
};

function readInitialPlanTier(): SubscriptionTier {
  const stored = readStorage<string | null>('nexora_plan_tier', null);
  if (stored === 'pro' || stored === 'business' || stored === 'free') return stored;
  return readStorage<boolean>('nexora_pro', false) ? 'pro' : 'free';
}

const VALID_WIDGET_MARKETS: MarketCategory[] = ['gold', 'fx', 'crypto', 'tse', 'commodities'];

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const storeParam = params.get('store')?.trim();
  if (storeParam) {
    return <StoreRatePageView slug={storeParam} />;
  }

  const widgetParam = params.get('widget') as MarketCategory | null;
  if (widgetParam && VALID_WIDGET_MARKETS.includes(widgetParam)) {
    return (
      <WidgetEmbedView
        market={widgetParam}
        whiteLabel={params.get('whitelabel') === '1'}
        brandName={params.get('brand') ?? undefined}
        accentColor={params.get('color') ?? undefined}
        logoUrl={params.get('logo') ?? undefined}
      />
    );
  }
  return <NexoraMainApp />;
}

function NexoraMainApp() {
  const [activePage, setActivePage] = useState<PageView>(parsePageFromHash);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    readStorage<'dark' | 'light'>('nexora_theme', 'dark')
  );
  const [planTier, setPlanTier] = useState<SubscriptionTier>(readInitialPlanTier);
  const [activeOrder, setActiveOrder] = useState<CheckoutOrder | null>(() =>
    readStorage<CheckoutOrder | null>('nexora_active_order', null)
  );
  const [plansConfig, setPlansConfig] = useState<SubscriptionPlansConfig>(DEFAULT_PLANS_CONFIG);
  const isPro = planTier !== 'free';

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(false);

  const [marketsData, setMarketsData] = useState<MarketsResponse | null>(null);
  const [sponsors, setSponsors] = useState<SponsoredPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedAssetId, setSelectedAssetId] = useState<string>('coin-emami');
  const [watchlistIds, setWatchlistIds] = useState<string[]>(() =>
    readStorage<string[]>('nexora_watchlist', DEFAULT_WATCHLIST)
  );
  const [alerts, setAlerts] = useState<PriceAlert[]>(() =>
    readStorage<PriceAlert[]>('nexora_alerts', [])
  );
  const [holdings, setHoldings] = useState<PortfolioHolding[]>(() =>
    readStorage<PortfolioHolding[]>('nexora_portfolio_v2', DEFAULT_HOLDINGS)
  );
  const [telegramChatId, setTelegramChatId] = useState<string>(() =>
    readStorage<string>('nexora_tg_chat_id', '')
  );

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [checkoutState, setCheckoutState] = useState<{
    isOpen: boolean;
    mode: 'checkout' | 'manage';
    planName: string;
    planTierTarget?: 'pro' | 'business' | 'creator';
    amountToman?: number;
    priceLabel: string;
    billing: 'monthly' | 'annual';
  }>({
    isOpen: false,
    mode: 'checkout',
    planName: 'نکسورا پرو',
    planTierTarget: 'pro',
    amountToman: DEFAULT_PLANS_CONFIG.proAnnualMonthlyToman * 12,
    priceLabel: `${formatToman(DEFAULT_PLANS_CONFIG.proAnnualMonthlyToman)} تومان`,
    billing: 'annual',
  });

  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const telegramChatIdRef = useRef(telegramChatId);
  telegramChatIdRef.current = telegramChatId;

  const navigateTo = useCallback((page: PageView) => {
    setActivePage(page);
    const targetHash = `#/${page}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
  }, []);

  useEffect(() => {
    const seo = PAGE_SEO[activePage] ?? PAGE_SEO.terminal;
    document.title = seo.title;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    const canonicalUrl =
      activePage === 'terminal'
        ? `${window.location.origin}/`
        : `${window.location.origin}/?page=${activePage}`;

    setMeta('meta[name="description"]', seo.description);
    setMeta('meta[property="og:title"]', seo.title);
    setMeta('meta[property="og:description"]', seo.description);
    setMeta('meta[property="og:url"]', canonicalUrl);
    setMeta('meta[name="twitter:title"]', seo.title);
    setMeta('meta[name="twitter:description"]', seo.description);
    setMeta('meta[name="robots"]', activePage === 'admin' ? 'noindex, nofollow' : 'index, follow');

    const canonicalLink = document.querySelector('link[rel="canonical"]');
    if (canonicalLink) {
      canonicalLink.setAttribute('href', canonicalUrl);
    }
  }, [activePage]);

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      // Preserve in-page anchor links like #markets without overriding the page
      if (hash === '#markets' || hash === '#top' || hash === '#watchlist') return;
      setActivePage(parsePageFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const fetchPlans = useCallback(async () => {
    try {
      const res = await fetch('/api/plans');
      if (!res.ok) return;
      const json = (await res.json()) as { plans?: SubscriptionPlansConfig };
      if (json.plans) {
        setPlansConfig(json.plans);
      }
    } catch {
      // Fallback to defaults
    }
  }, []);

  useEffect(() => {
    fetchPlans();
    fetch('/api/sponsors')
      .then((r) => (r.ok ? r.json() : { sponsors: [] }))
      .then((json: { sponsors?: SponsoredPartner[] }) => {
        if (Array.isArray(json.sponsors)) setSponsors(json.sponsors);
      })
      .catch(() => {});
  }, [fetchPlans]);

  // Subscribe to Firebase Auth & hydrate user's cloud workspace + server-verified admin status
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user) {
        setIsAdmin(false);
        setAdminChecking(false);
        setPlanTier(readInitialPlanTier());
        setActiveOrder(readStorage<CheckoutOrder | null>('nexora_active_order', null));
        setWatchlistIds(readStorage<string[]>('nexora_watchlist', DEFAULT_WATCHLIST));
        setAlerts(readStorage<PriceAlert[]>('nexora_alerts', []));
        setHoldings(readStorage<PortfolioHolding[]>('nexora_portfolio_v2', DEFAULT_HOLDINGS));
        setTelegramChatId(readStorage<string>('nexora_tg_chat_id', ''));
        return;
      }

      setAdminChecking(true);
      try {
        const localWatch = readStorage<string[]>('nexora_watchlist', DEFAULT_WATCHLIST);
        const [profile, cloudAlerts, cloudHoldings, adminCheckRes] = await Promise.all([
          ensureUserWorkspace(user, localWatch),
          loadUserAlerts(user.uid),
          loadUserHoldings(user.uid),
          adminFetch('/api/auth/admin-check')
            .then((r) => (r.ok ? (r.json() as Promise<{ isAdmin?: boolean }>) : { isAdmin: false }))
            .catch(() => ({ isAdmin: false })),
        ]);
        const resolvedTier: SubscriptionTier =
          profile.plan === 'business'
            ? 'business'
            : profile.plan === 'pro' || profile.isPro
              ? 'pro'
              : 'free';
        setIsAdmin(Boolean(adminCheckRes.isAdmin));
        setPlanTier(resolvedTier);
        setWatchlistIds(profile.watchlistIds);
        setTelegramChatId(profile.telegramChatId);
        setAlerts(cloudAlerts);
        setHoldings(cloudHoldings);
      } catch {
        setIsAdmin(false);
        showToast('دریافت اطلاعات ابری حساب با خطا مواجه شد.');
      } finally {
        setAdminChecking(false);
      }
    });
    return () => unsub();
  }, [showToast]);

  async function handleSignIn() {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('ورود با حساب گوگل انجام شد؛ داده‌های شما همگام‌سازی می‌شوند.');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user') {
        showToast('ورود با حساب گوگل ناموفق بود. لطفاً دوباره تلاش کنید.');
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    setAuthLoading(true);
    try {
      await signOut(auth);
      showToast('از حساب کاربری خارج شدید.');
    } catch {
      showToast('خطا در خروج از حساب کاربری.');
    } finally {
      setAuthLoading(false);
    }
  }

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('nexora_theme', JSON.stringify(theme));
  }, [theme]);

  // Persist guest preferences locally when signed out
  useEffect(() => {
    if (!currentUser) {
      localStorage.setItem('nexora_watchlist', JSON.stringify(watchlistIds));
    }
  }, [watchlistIds, currentUser]);

  useEffect(() => {
    if (!currentUser) {
      localStorage.setItem('nexora_alerts', JSON.stringify(alerts));
    }
  }, [alerts, currentUser]);

  useEffect(() => {
    if (!currentUser) {
      localStorage.setItem('nexora_portfolio_v2', JSON.stringify(holdings));
    }
  }, [holdings, currentUser]);

  useEffect(() => {
    if (!currentUser) {
      localStorage.setItem('nexora_plan_tier', JSON.stringify(planTier));
      localStorage.setItem('nexora_pro', JSON.stringify(planTier !== 'free'));
    }
  }, [planTier, currentUser]);

  useEffect(() => {
    localStorage.setItem('nexora_active_order', JSON.stringify(activeOrder));
  }, [activeOrder]);

  useEffect(() => {
    if (!currentUser) {
      localStorage.setItem('nexora_tg_chat_id', JSON.stringify(telegramChatId));
    }
  }, [telegramChatId, currentUser]);

  const fetchMarkets = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/markets${force ? '?refresh=1' : ''}`);
        if (!res.ok) throw new Error('Market API error');
        const json = (await res.json()) as MarketsResponse;
        setMarketsData(json);

        const newlyTriggered: { alert: PriceAlert; live: MarketAsset }[] = [];
        for (const al of alertsRef.current) {
          if (al.triggered) continue;
          const live = json.assets.find((a) => a.id === al.assetId);
          if (!live) continue;
          const hit =
            (al.condition === 'above' && live.price >= al.targetPrice) ||
            (al.condition === 'below' && live.price <= al.targetPrice);
          if (hit) {
            newlyTriggered.push({ alert: al, live });
          }
        }

        if (newlyTriggered.length > 0) {
          const hitIds = new Set(newlyTriggered.map((x) => x.alert.id));
          setAlerts((prev) =>
            prev.map((al) => (hitIds.has(al.id) ? { ...al, triggered: true } : al))
          );

          showToast(`هشدار قیمتی فعال شد: ${newlyTriggered[0].alert.nameFa} به نرخ هدف رسید.`);
          const uid = currentUserRef.current?.uid;
          const tgChat = telegramChatIdRef.current;

          for (const item of newlyTriggered) {
            if (uid) {
              markCloudAlertTriggered(uid, item.alert.id).catch(() => {});
            }
            if (item.alert.channel === 'telegram') {
              dispatchTelegramAlert(item.alert, item.live, tgChat);
            }
          }
        }
      } catch {
        setError('ارتباط با سرور قیمت برقرار نشد. لطفاً دوباره تلاش کنید.');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchMarkets(false);
    const interval = window.setInterval(() => {
      if (!document.hidden) {
        fetchMarkets(false);
      }
    }, 45_000);
    const onVisible = () => {
      if (!document.hidden) {
        fetchMarkets(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchMarkets]);

  const assets = marketsData?.assets ?? [];
  const selectedAsset =
    assets.find((a) => a.id === selectedAssetId) ?? assets[0] ?? null;

  function handleSelectAsset(assetId: string) {
    setSelectedAssetId(assetId);
    if (activePage !== 'terminal') {
      navigateTo('terminal');
    }
    window.setTimeout(() => {
      document.getElementById('markets')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  function handleToggleWatch(assetId: string) {
    const exists = watchlistIds.includes(assetId);
    if (!exists && !isPro && watchlistIds.length >= plansConfig.freeWatchlistLimit) {
      showToast(
        `سقف ${plansConfig.freeWatchlistLimit} نماد در نسخه رایگان تکمیل است؛ نسخه پرو را فعال کنید.`
      );
      openProCheckout();
      return;
    }

    const nextIds = exists
      ? watchlistIds.filter((id) => id !== assetId)
      : [...watchlistIds, assetId];
    setWatchlistIds(nextIds);
    showToast(exists ? 'نماد از دیدهبان حذف شد.' : 'نماد به دیدهبان اضافه شد.');

    if (currentUser) {
      saveUserWatchlist(currentUser.uid, nextIds).catch(() => {
        showToast('خطا در همگام‌سازی ابری دیدهبان.');
      });
    }
  }

  function handleAddAlert(alertInput: Omit<PriceAlert, 'id' | 'createdAt' | 'triggered'>) {
    const live = assets.find((a) => a.id === alertInput.assetId);
    const immediateHit = live
      ? (alertInput.condition === 'above' && live.price >= alertInput.targetPrice) ||
        (alertInput.condition === 'below' && live.price <= alertInput.targetPrice)
      : false;

    const newAlert: PriceAlert = {
      ...alertInput,
      id: `al-${Date.now()}`,
      createdAt: new Date().toISOString(),
      triggered: immediateHit,
    };
    setAlerts((prev) => [newAlert, ...prev]);
    showToast(`هشدار قیمتی برای ${alertInput.nameFa} با موفقیت ثبت شد.`);

    if (currentUser) {
      createCloudAlert(currentUser.uid, newAlert).catch(() => {
        showToast('خطا در ذخیره ابری هشدار.');
      });
    }
    if (immediateHit && live && newAlert.channel === 'telegram') {
      dispatchTelegramAlert(newAlert, live, telegramChatId);
    }
  }

  function handleRemoveAlert(id: string) {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    if (currentUser) {
      deleteCloudAlert(currentUser.uid, id).catch(() => {});
    }
  }

  function handleSaveTelegramChatId(chatId: string) {
    setTelegramChatId(chatId);
    showToast(
      chatId
        ? 'شناسه تلگرام شما برای دریافت هشدارهای قیمتی ذخیره شد.'
        : 'شناسه تلگرام شخصی پاک شد.'
    );
    if (currentUser) {
      saveUserTelegramChatId(currentUser.uid, chatId).catch(() => {
        showToast('خطا در ذخیره ابری شناسه تلگرام.');
      });
    }
  }

  function handleAddHolding(holding: Omit<PortfolioHolding, 'id'>) {
    const newHolding: PortfolioHolding = { ...holding, id: `h-${Date.now()}` };
    setHoldings((prev) => [...prev, newHolding]);
    showToast('دارایی جدید به فهرست محاسبه ارزش اضافه شد.');
    if (currentUser) {
      createCloudHolding(currentUser.uid, newHolding).catch(() => {
        showToast('خطا در ذخیره ابری دارایی.');
      });
    }
  }

  function handleRemoveHolding(id: string) {
    setHoldings((prev) => prev.filter((h) => h.id !== id));
    if (currentUser) {
      deleteCloudHolding(currentUser.uid, id).catch(() => {});
    }
  }

  async function handleOrderActivated(order: CheckoutOrder) {
    setActiveOrder(order);
    if (order.status !== 'activated') {
      showToast(
        `سفارش ${order.invoiceId} ثبت شد؛ برای پرداخت و فعال‌سازی پیام آماده را به @${
          order.ownerTelegramHandle || plansConfig.ownerTelegramHandle || 'Named_kian'
        } بفرستید.`
      );
      return;
    }

    const nextTier: SubscriptionTier =
      order.tier === 'business'
        ? 'business'
        : order.tier === 'pro'
          ? 'pro'
          : planTier === 'business'
            ? 'business'
            : 'pro';
    setPlanTier(nextTier);

    if (!currentUser) return;
    try {
      await activateCloudOrder(
        currentUser.uid,
        order.invoiceId,
        order.planName,
        order.billingCycle
      );
    } catch {
      showToast('اشتراک فعال شد اما ثبت ابری سفارش با تاخیر مواجه شد.');
    }
  }

  const checkOrderStatus = useCallback(
    async (invoiceId: string): Promise<CheckoutOrder | null> => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(invoiceId)}`);
        if (!res.ok) return null;
        const latest = (await res.json()) as CheckoutOrder;
        setActiveOrder(latest);
        if (latest.status === 'activated') {
          const nextTier: SubscriptionTier =
            latest.tier === 'business' ? 'business' : 'pro';
          setPlanTier(nextTier);
          showToast(`اشتراک «${latest.planName}» تایید و فعال شد.`);
          if (currentUserRef.current) {
            activateCloudOrder(
              currentUserRef.current.uid,
              latest.invoiceId,
              latest.planName,
              latest.billingCycle
            ).catch(() => {});
          }
        } else if (latest.status === 'cancelled') {
          setActiveOrder(null);
          showToast(`سفارش ${latest.invoiceId} لغو شده است.`);
        }
        return latest;
      } catch {
        return null;
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'pending') return;
    checkOrderStatus(activeOrder.invoiceId);
  }, [activeOrder?.invoiceId, activeOrder?.status, checkOrderStatus]);

  async function handleCancelSubscription() {
    try {
      await fetch('/api/subscriptions/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId: activeOrder?.invoiceId }),
      });
    } catch {
      // Keep client downgrade responsive even if offline
    }
    setPlanTier('free');
    setActiveOrder(null);
    showToast('اشتراک لغو شد و حساب شما به پلن رایگان بازگشت.');
  }

  function handlePartnerClick(asset: MarketAsset) {
    showToast(
      `منبع نرخ ${asset.nameFa}: ${asset.sourceLabel} (نکسورا صرفاً مرجع نمایش نرخ و تحلیل است)`
    );
  }

  function openProCheckout() {
    if (planTier !== 'free') {
      openManageSubscription();
      return;
    }
    const monthly = plansConfig.proAnnualMonthlyToman;
    setCheckoutState({
      isOpen: true,
      mode: 'checkout',
      planName: 'نکسورا پرو',
      planTierTarget: 'pro',
      amountToman: monthly * 12,
      priceLabel: `${formatToman(monthly)} تومان`,
      billing: 'annual',
    });
  }

  function openBusinessCheckout() {
    const monthly = plansConfig.businessAnnualMonthlyToman;
    setCheckoutState({
      isOpen: true,
      mode: 'checkout',
      planName: 'میز تجاری (Business Desk)',
      planTierTarget: 'business',
      amountToman: monthly * 12,
      priceLabel: `${formatToman(monthly)} تومان`,
      billing: 'annual',
    });
  }

  function openManageSubscription() {
    setCheckoutState({
      isOpen: true,
      mode: 'manage',
      planName: planTier === 'business' ? 'میز تجاری (Business Desk)' : 'نکسورا پرو',
      planTierTarget: planTier === 'business' ? 'business' : 'pro',
      priceLabel: `${formatToman(plansConfig.proAnnualMonthlyToman)} تومان`,
      billing: activeOrder?.billingCycle ?? 'annual',
    });
  }

  const onsAsset = assets.find((a) => a.id === 'xau-usd');

  return (
    <CmsProvider isAdmin={isAdmin} onNotify={showToast}>
      <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111418] dark:bg-[#090B0E] dark:text-[#F3F4F6]">
      <TopBar
        activePage={activePage}
        planTier={planTier}
        isAdmin={isAdmin}
        userEmail={currentUser?.email ?? null}
        userName={currentUser?.displayName ?? null}
        authLoading={authLoading}
        onNavigate={navigateTo}
        onUpgradeClick={openProCheckout}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1">
        <ErrorBoundary>
          {activePage === 'terminal' && (
            <>
              <HeroTerminal
                theme={theme}
                summary={marketsData?.summary ?? null}
                assets={assets}
                isAdmin={isAdmin}
                onSelectAsset={handleSelectAsset}
                onNavigate={navigateTo}
              />

              <section
                id="markets"
                className="py-12 lg:py-16 border-b border-neutral-200 dark:border-white/10"
              >
                <div className="max-w-[1400px] mx-auto px-4 sm:px-6 space-y-8">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <EditableText
                        id="markets.eyebrow"
                        as="p"
                        className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-2"
                        fallback="نمای زنده بازارها (اطلاعاتی و تحلیلی)"
                      />
                      <EditableText
                        id="markets.title"
                        as="h2"
                        className="text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white tracking-tight"
                        fallback="تابلو نرخ پنج بازار و نمودار تحلیلی"
                      />
                    </div>
                    <EditableText
                      id="markets.note"
                      as="p"
                      className="text-xs text-neutral-500 dark:text-neutral-400"
                      fallback="اتصال مستقیم به TGJU، والکس، نوبیتکس، CoinGecko و COMEX · بدون انجام معامله"
                    />
                  </div>

                  <MarketAiAnalyst hasMarketData={assets.length > 0} />

                  <InteractiveMarketChart
                    asset={selectedAsset}
                    isWatched={selectedAsset ? watchlistIds.includes(selectedAsset.id) : false}
                    onToggleWatch={handleToggleWatch}
                    onOpenAlertModal={() => {
                      navigateTo('analytics');
                      window.setTimeout(() => {
                        document.getElementById('watchlist')?.scrollIntoView({ behavior: 'smooth' });
                      }, 80);
                    }}
                    onPartnerClick={handlePartnerClick}
                  />

                  <MarketsTable
                    assets={assets}
                    loading={loading}
                    error={error}
                    selectedAssetId={selectedAsset?.id ?? null}
                    watchlistIds={watchlistIds}
                    theme={theme}
                    lastSync={marketsData?.lastSync ?? null}
                    upstreamStatus={marketsData?.upstreamStatus ?? null}
                    onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                    onRefresh={() => fetchMarkets(true)}
                    onSelectAsset={(id) => setSelectedAssetId(id)}
                    onToggleWatch={handleToggleWatch}
                  />

                  <SponsoredShowcase sponsors={sponsors} />
                </div>
              </section>
            </>
          )}

          {activePage === 'analytics' && (
            <Suspense fallback={<PageLoader />}>
              <ArbitrageAndPortfolio
                assets={assets}
                summary={marketsData?.summary ?? null}
                holdings={holdings}
                isPro={isPro}
                onAddHolding={handleAddHolding}
                onRemoveHolding={handleRemoveHolding}
                onRequirePro={openProCheckout}
              />

              <WatchlistAndAlerts
                assets={assets}
                watchlistIds={watchlistIds}
                alerts={alerts}
                isPro={isPro}
                freeWatchlistLimit={plansConfig.freeWatchlistLimit}
                freeAlertsLimit={plansConfig.freeAlertsLimit}
                telegramChatId={telegramChatId}
                isAuthenticated={Boolean(currentUser)}
                userEmail={currentUser?.email ?? null}
                onSelectAsset={handleSelectAsset}
                onToggleWatch={handleToggleWatch}
                onAddAlert={handleAddAlert}
                onRemoveAlert={handleRemoveAlert}
                onSaveTelegramChatId={handleSaveTelegramChatId}
                onSignInRequest={handleSignIn}
                onRequirePro={openProCheckout}
              />
            </Suspense>
          )}

          {activePage === 'academy' && (
            <Suspense fallback={<PageLoader />}>
              <AcademyPage
                summary={marketsData?.summary ?? null}
                assets={assets}
                onsPriceUsd={onsAsset?.price ?? 3680}
              />
            </Suspense>
          )}

          {activePage === 'monetization' && (
            <Suspense fallback={<PageLoader />}>
              <MonetizationHub
                assets={assets}
                sponsors={sponsors}
                planTier={planTier}
                plansConfig={plansConfig}
                onSelectPlan={(planName, priceLabel, billing, tierTarget, amountToman) =>
                  setCheckoutState({
                    isOpen: true,
                    mode: 'checkout',
                    planName,
                    planTierTarget: tierTarget,
                    amountToman,
                    priceLabel,
                    billing,
                  })
                }
                onManageSubscription={openManageSubscription}
              />
              <DeveloperApiPortal />
            </Suspense>
          )}

          {activePage === 'admin' &&
            (adminChecking ? (
              <PageLoader />
            ) : !currentUser ? (
              <section className="max-w-lg mx-auto px-4 py-20">
                <div className="rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-7 text-center space-y-4">
                  <div className="w-11 h-11 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/10 flex items-center justify-center mx-auto">
                    <Lock className="w-5 h-5 text-[#D4A853]" />
                  </div>
                  <h1 className="text-lg font-bold text-neutral-950 dark:text-white">
                    ورود به پنل مدیریت پایانه NEXORA
                  </h1>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    این بخش فقط برای مالک سامانه در دسترس است. برای بررسی هویت و باز شدن دسترسی مدیریت، با حساب گوگل مدیر وارد شوید.
                  </p>
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={authLoading}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{authLoading ? 'در حال ورود...' : 'ورود با حساب گوگل مدیر'}</span>
                  </button>
                </div>
              </section>
            ) : !isAdmin ? (
              <section className="max-w-lg mx-auto px-4 py-20">
                <div className="rounded-2xl border border-rose-500/25 bg-white dark:bg-[#10141A] p-7 text-center space-y-4">
                  <div className="w-11 h-11 rounded-xl border border-rose-500/30 bg-rose-500/10 flex items-center justify-center mx-auto">
                    <ShieldAlert className="w-5 h-5 text-rose-500" />
                  </div>
                  <h1 className="text-lg font-bold text-neutral-950 dark:text-white">
                    دسترسی محدود به مالک سامانه
                  </h1>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    حساب فعلی ({currentUser.email}) مجوز مدیریت ندارد. پنل مدیریت و تنظیمات سرور منحصراً برای ایمیل مالک قفل شده است.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo('terminal')}
                    className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    بازگشت به پایانه بازار
                  </button>
                </div>
              </section>
            ) : (
              <Suspense fallback={<PageLoader />}>
                <AdminDashboard
                  onMarketsMutated={() => fetchMarkets(false)}
                  onPlansMutated={fetchPlans}
                  onOpenVisualCms={() => navigateTo('terminal')}
                />
              </Suspense>
            ))}
        </ErrorBoundary>
      </main>

      {/* Quiet Editorial Footer with Weekly Newsletter Signup */}
      <footer className="border-t border-neutral-200 dark:border-white/10 py-8 bg-white dark:bg-[#090B0E]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          <FooterNewsletter
            defaultEmail={currentUser?.email ?? null}
            onNotify={showToast}
          />
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500 dark:text-neutral-400">
            <div className="flex flex-wrap items-center gap-3">
              <EditableText
                id="brand.name"
                className="font-bold text-sm text-neutral-950 dark:text-white"
                fallback="NEXORA"
              />
              <span aria-hidden="true">·</span>
              <EditableText id="footer.tagline" fallback="پلتفرم مرجع نرخ و تحلیل مالی ۱۴۰۵" />
              <span aria-hidden="true">·</span>
              <EditableText
                id="footer.disclaimer"
                fallback="نکسورا صرفاً نمایشگر نرخ‌های معتبر است و هیچ‌گونه خرید و فروشی انجام نمی‌دهد."
              />
            </div>
          <div className="flex flex-wrap items-center gap-5 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigateTo('terminal');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              پایانه بازار
            </button>
            <button
              type="button"
              onClick={() => {
                navigateTo('analytics');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              تحلیل و حباب
            </button>
            <button
              type="button"
              onClick={() => {
                navigateTo('academy');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              آکادمی آموزش
            </button>
            <button
              type="button"
              onClick={() => {
                navigateTo('monetization');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              وب‌سرویس API
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  navigateTo('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                پنل مدیریت
              </button>
            )}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'تغییر به حالت روز' : 'تغییر به حالت شب'}
              className="inline-flex items-center gap-1 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'روز' : 'شب'}</span>
            </button>
          </div>
          </div>
        </div>
      </footer>

      {checkoutState.isOpen && (
        <Suspense fallback={null}>
          <CheckoutModal
            isOpen={checkoutState.isOpen}
            mode={checkoutState.mode}
            planName={checkoutState.planName}
            planTierTarget={checkoutState.planTierTarget}
            amountToman={checkoutState.amountToman}
            priceLabel={checkoutState.priceLabel}
            billing={checkoutState.billing}
            currentTier={planTier}
            activeOrder={activeOrder}
            plansConfig={plansConfig}
            defaultContact={currentUser?.email ?? ''}
            onClose={() => setCheckoutState((prev) => ({ ...prev, isOpen: false }))}
            onSuccessActivate={handleOrderActivated}
            onCheckOrderStatus={checkOrderStatus}
            onDiscardPendingOrder={() => setActiveOrder(null)}
            onCancelSubscription={handleCancelSubscription}
            onSwitchToBusinessUpgrade={openBusinessCheckout}
          />
        </Suspense>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 max-w-sm px-4 py-3 rounded-lg border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#181F29] text-neutral-950 dark:text-white text-xs font-medium shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
    </CmsProvider>
  );
}
