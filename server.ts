import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import express from 'express';
import nodemailer from 'nodemailer';
import type {
  AcademyArticle,
  AdminAssetConfig,
  BotServiceRequest,
  CheckoutOrder,
  HistoryPoint,
  IssuedApiKey,
  MarketAsset,
  MarketsResponse,
  MarketSummary,
  NewsletterAutomationConfig,
  NewsletterDispatchLog,
  NewsletterReportMetrics,
  NewsletterStatusResponse,
  NewsletterSubscriberSummary,
  NewsletterWeeklyReportPreview,
  SponsoredPartner,
  StorefrontRatePage,
  SubscriptionPlansConfig,
  TelegramAutomationConfig,
  TelegramDispatchLog,
  TelegramStatusResponse,
  TimeRange,
  UpstreamFeedHealth,
} from './src/types/market.ts';

const PORT = Number(process.env.PORT) || 3000;
const CACHE_TTL_MS = 45_000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');
function readFirebaseProjectId(): string {
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId) return parsed.projectId;
  } catch {
    // Fallback below
  }
  return 'mindful-hash-15zxv';
}
const FIREBASE_PROJECT_ID = readFirebaseProjectId();
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'kianroodaki@gmail.com').trim().toLowerCase();

let googleCertsCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (googleCertsCache && googleCertsCache.expiresAt > Date.now()) {
    return googleCertsCache.certs;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
      { signal: controller.signal }
    );
    if (!res.ok) throw new Error(`Cert fetch failed: ${res.status}`);
    const certs = (await res.json()) as Record<string, string>;
    const cc = res.headers.get('cache-control') || '';
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const maxAgeMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;
    googleCertsCache = { certs, expiresAt: Date.now() + maxAgeMs };
    return certs;
  } finally {
    clearTimeout(timer);
  }
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGoogleSecureTokenCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
      return null;
    }
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

async function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    res.status(401).json({ error: 'احراز هویت با حساب مدیر الزامی است.' });
    return;
  }
  const verified = await verifyFirebaseIdToken(match[1].trim());
  if (!verified) {
    res.status(401).json({ error: 'نشست کاربری نامعتبر یا منقضی شده است.' });
    return;
  }
  if (!verified.emailVerified || verified.email !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'دسترسی به پنل مدیریت فقط برای مالک سامانه مجاز است.' });
    return;
  }
  next();
}

interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  active: boolean;
  unsubscribeToken: string;
  subscribedAt: string;
  lastReportSentAt: string | null;
  welcomeStatus: 'sent' | 'preview_only' | 'failed';
}

interface StoreSchema {
  assetConfigs: Record<string, AdminAssetConfig>;
  customAssets: MarketAsset[];
  academyArticles: AcademyArticle[];
  apiKeys: IssuedApiKey[];
  orders: CheckoutOrder[];
  telegramDispatches: TelegramDispatchLog[];
  telegramAutomation: TelegramAutomationConfig;
  newsletterSubscribers: NewsletterSubscriberRecord[];
  newsletterDispatches: NewsletterDispatchLog[];
  newsletterAutomation: NewsletterAutomationConfig;
  subscriptionConfig: SubscriptionPlansConfig;
  storefronts: StorefrontRatePage[];
  sponsors: SponsoredPartner[];
  botRequests: BotServiceRequest[];
  cmsContent: Record<string, string>;
}

const DEFAULT_SUBSCRIPTION_CONFIG: SubscriptionPlansConfig = {
  proMonthlyToman: 290000,
  proAnnualMonthlyToman: 210000,
  businessMonthlyToman: 990000,
  businessAnnualMonthlyToman: 690000,
  freeWatchlistLimit: 5,
  freeAlertsLimit: 2,
  sendInvoiceEmail: true,
  ownerTelegramHandle: 'Named_kian',
};

const DEFAULT_TELEGRAM_AUTOMATION: TelegramAutomationConfig = {
  autoBroadcastEnabled: false,
  intervalMinutes: 60,
  targetChatId: '',
  includeSiteCta: true,
  lastAutoBroadcastAt: null,
};

const DEFAULT_NEWSLETTER_AUTOMATION: NewsletterAutomationConfig = {
  weeklyAutoEnabled: true,
  dayOfWeek: 5, // Friday weekly market wrap (Tehran time)
  hourTehran: 9,
  lastWeeklyBroadcastAt: null,
};

const DEFAULT_ACADEMY_ARTICLES: AcademyArticle[] = [
  {
    id: 'ac-1',
    title: 'فرمول محاسبه حباب سکه امامی و زمان طلایی خرید و فروش',
    category: 'طلا و سکه',
    level: 'مقدماتی',
    readMinutes: 6,
    summary:
      'چگونه ارزش ذاتی سکه را از روی انس جهانی و دلار آزاد محاسبه کنیم و از خرید در سقف حباب جلوگیری کنیم؟',
    sections: [
      {
        heading: '۱. وزن و عیار استاندارد سکه امامی',
        body: 'سکه تمام بهار آزادی طرح جدید (امامی) دارای وزن ۸.۱۳۳ گرم با عیار ۹۰۰ در هزار (۲۱.۶ عیار) است. بنابراین مقدار طلای خالص ۲۴ عیار موجود در هر قطعه سکه دقیقاً ۷.۳۱۹۷ گرم است.',
      },
      {
        heading: '۲. فرمول ارزش ذاتی سکه',
        body: 'برای محاسبه ارزش ذاتی کافی است قیمت انس جهانی طلا را بر ۳۱.۱۰۳۵ تقسیم کنید تا قیمت یک گرم طلای ۲۴ عیار به دلار به دست آید، سپس در نرخ دلار آزاد و عدد ۷.۳۱۹۷ ضرب کرده و هزینه ضرب را اضافه کنید.',
      },
      {
        heading: '۳. تحلیل درصد حباب در تصمیم‌گیری',
        body: 'در شرایط عادی بازار ایران، حباب سکه امامی بین ۸ تا ۱۴ درصد نوسان دارد. زمانی که حباب به بالای ۲۰ درصد می‌رسد ریسک اصلاح قیمت بیشتر از طلای آب‌شده است و خرید طلای ۱۸ عیار یا آب‌شده منطقی‌تر خواهد بود.',
      },
    ],
    keyTakeaway:
      'هر زمان حباب سکه امامی از میانگین تاریخی ۱۴٪ فراتر رفت، تبدیل بخشی از سکه به طلای ۱۸ عیار بدون حباب ریسک سبد را کاهش می‌دهد.',
    publishedAt: '۱۴۰۵/۰۹/۲۰',
  },
  {
    id: 'ac-2',
    title: 'آربیتراژ تتر و دلار آزاد؛ چرا گاهی تتر از دلار گران‌تر می‌شود؟',
    category: 'ارز و رمزارز',
    level: 'متوسط',
    readMinutes: 5,
    summary:
      'بررسی شکاف قیمتی USDT و دلار کاغذی در صرافی‌های ایرانی و نحوه استفاده از آن برای انتقال کم‌هزینه سرمایه.',
    sections: [
      {
        heading: '۱. ماهیت دو بازار متفاوت',
        body: 'تتر (USDT) در بازار رمزارزها به‌صورت ۲۴ ساعته و ۷ روز هفته معامله می‌شود، در حالی که بازار ارز کاغذی محدود به ساعات اداری است. در تعطیلات آخر هفته یا شوک‌های خبری، تتر سریع‌تر از دلار کاغذی واکنش نشان می‌دهد.',
      },
      {
        heading: '۲. محدوده متعادل شکاف (Spread)',
        body: 'اختلاف قیمت تتر نسبت به دلار آزاد به‌طور معمول بین ۰.۵ تا ۲ درصد است. اگر این شکاف منفی شود یا به صفر برسد، خرید تتر برای پوشش ریسک ارزی نسبت به اسکناس کاغذی مزیت نقدشوندگی بیشتری دارد.',
      },
    ],
    keyTakeaway:
      'رصد هم‌زمان نرخ تتر در والکس/نوبیتکس و دلار آزاد در TGJU بهترین شاخص پیش‌نگر جهت حرکت کوتاه‌مدت بازار ارز است.',
    publishedAt: '۱۴۰۵/۰۹/۱۸',
  },
  {
    id: 'ac-3',
    title: 'رابطه انس جهانی، مس لندن و شاخص کل بورس ایران',
    category: 'بورس و کامودیتی',
    level: 'تخصصی',
    readMinutes: 7,
    summary:
      'بیش از ۶۰ درصد ارزش بازار بورس تهران را شرکت‌های کامودیتی‌محور تشکیل می‌دهند؛ نرخ‌های جهانی چگونه بر فولاد و فملی اثر می‌گذارند؟',
    sections: [
      {
        heading: '۱. اهرم دوگانه قیمت جهانی و نرخ تسعیر ارز',
        body: 'درآمد شرکت‌هایی مانند ملی مس (فملی)، فولاد مبارکه و پالایشگاه‌ها مستقیماً حاصل ضرب قیمت جهانی محصول (مس LME، اسلب، کرک اسپرد نفت) در نرخ دلار توافقی/نیما است.',
      },
      {
        heading: '۲. همبستگی مس و سهم فملی',
        body: 'رشد پایدار قیمت جهانی مس در بورس فلزات لندن یا کامکس، معمولاً با تأخیر ۱ تا ۲ هفته‌ای خود را در تقاضای سهام گروه فلزات اساسی بورس تهران نشان می‌دهد.',
      },
    ],
    keyTakeaway:
      'قبل از خرید سهام دلاری بورس تهران، هم‌زمان نمودار نفت برنت، مس جهانی و دلار را در داشبورد تحلیل بررسی کنید.',
    publishedAt: '۱۴۰۵/۰۹/۱۴',
  },
  {
    id: 'ac-4',
    title: 'راهنمای اتصال سایت طلافروشی و ربات تلگرام به API نکسورا',
    category: 'توسعه و کسب‌وکار',
    level: 'مقدماتی',
    readMinutes: 4,
    summary:
      'چگونه در کمتر از ۵ دقیقه قیمت لحظه‌ای طلای ۱۸ عیار، سکه و ارز را در فروشگاه آنلاین یا ربات تلگرام نمایش دهید.',
    sections: [
      {
        heading: '۱. دریافت کلید API اختصاصی',
        body: 'از بخش «کسب درآمد و API» نام فروشگاه یا دامنه خود را وارد کرده و کلید اختصاصی با پیشوند nx_live دریافت کنید.',
      },
      {
        heading: '۲. فراخوانی استاندارد JSON',
        body: 'با ارسال درخواست GET به مسیر /api/v1/ticker?market=gold و قرار دادن کلید در هدر x-api-key، نرخ دقیق طلا، مثقال، سکه و ارزش ذاتی بدون حباب را دریافت می‌کنید.',
      },
    ],
    keyTakeaway:
      'استفاده از کش ۴۵ ثانیه‌ای در سمت کلاینت باعث می‌شود در پلن پایه نیز بیش از هزار بازدید هم‌زمان را پشتیبانی کنید.',
    publishedAt: '۱۴۰۵/۰۹/۱۰',
  },
];

function ensureStore(): StoreSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreSchema = {
      assetConfigs: {},
      customAssets: [],
      academyArticles: DEFAULT_ACADEMY_ARTICLES,
      apiKeys: [
        {
          id: 'key-seed-1',
          key: 'nx_live_zarnegar_8a91c4f022',
          businessName: 'گالری طلای زرنگار',
          tier: 'growth',
          rateLimitPerMin: 600,
          active: true,
          createdAt: new Date(Date.now() - 86_400_000 * 3).toISOString(),
        },
        {
          id: 'key-seed-2',
          key: 'nx_live_sarafipars_3b17e904d1',
          businessName: 'صرافی پارس دیجیتال',
          tier: 'enterprise',
          rateLimitPerMin: 5000,
          active: true,
          createdAt: new Date(Date.now() - 86_400_000).toISOString(),
        },
      ],
      orders: [
        {
          invoiceId: 'NX-482910',
          planName: 'میز تجاری (Business)',
          tier: 'business',
          billingCycle: 'annual',
          amountToman: 8280000,
          contact: 'info@zarnegar.ir',
          status: 'activated',
          activatedAt: new Date(Date.now() - 86_400_000 * 2).toISOString(),
        },
      ],
      telegramDispatches: [],
      telegramAutomation: { ...DEFAULT_TELEGRAM_AUTOMATION },
      newsletterSubscribers: [],
      newsletterDispatches: [],
      newsletterAutomation: { ...DEFAULT_NEWSLETTER_AUTOMATION },
      subscriptionConfig: { ...DEFAULT_SUBSCRIPTION_CONFIG },
      storefronts: [],
      sponsors: [],
      botRequests: [],
      cmsContent: {},
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    return {
      assetConfigs: parsed.assetConfigs ?? {},
      customAssets: parsed.customAssets ?? [],
      academyArticles:
        parsed.academyArticles && parsed.academyArticles.length > 0
          ? parsed.academyArticles
          : DEFAULT_ACADEMY_ARTICLES,
      apiKeys: parsed.apiKeys ?? [],
      orders: parsed.orders ?? [],
      telegramDispatches: parsed.telegramDispatches ?? [],
      telegramAutomation: {
        ...DEFAULT_TELEGRAM_AUTOMATION,
        ...(parsed.telegramAutomation ?? {}),
      },
      newsletterSubscribers: parsed.newsletterSubscribers ?? [],
      newsletterDispatches: parsed.newsletterDispatches ?? [],
      newsletterAutomation: {
        ...DEFAULT_NEWSLETTER_AUTOMATION,
        ...(parsed.newsletterAutomation ?? {}),
      },
      subscriptionConfig: {
        ...DEFAULT_SUBSCRIPTION_CONFIG,
        ...(parsed.subscriptionConfig ?? {}),
      },
      storefronts: parsed.storefronts ?? [],
      sponsors: parsed.sponsors ?? [],
      botRequests: parsed.botRequests ?? [],
      cmsContent: parsed.cmsContent ?? {},
    };
  } catch {
    return {
      assetConfigs: {},
      customAssets: [],
      academyArticles: DEFAULT_ACADEMY_ARTICLES,
      apiKeys: [],
      orders: [],
      telegramDispatches: [],
      telegramAutomation: { ...DEFAULT_TELEGRAM_AUTOMATION },
      newsletterSubscribers: [],
      newsletterDispatches: [],
      newsletterAutomation: { ...DEFAULT_NEWSLETTER_AUTOMATION },
      subscriptionConfig: { ...DEFAULT_SUBSCRIPTION_CONFIG },
      storefronts: [],
      sponsors: [],
      botRequests: [],
      cmsContent: {},
    };
  }
}

function saveStore(store: StoreSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

interface CachedState {
  expiresAt: number;
  baseAssets: MarketAsset[];
  feeds: UpstreamFeedHealth[];
  upstreamStatus: 'live' | 'cached_fallback';
  lastSync: string;
}

let marketCache: CachedState | null = null;

function parseNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function buildSparkline(basePrice: number, changePct: number, points = 24, seed = 1): number[] {
  const safeBase = basePrice > 0 ? basePrice : 1;
  const startPrice = safeBase / (1 + changePct / 100);
  const result: number[] = [];
  for (let i = 0; i < points; i++) {
    const progress = i / (points - 1);
    const wave =
      Math.sin((i + seed * 3) * 0.72) * 0.006 +
      Math.cos((i + seed * 5) * 1.35) * 0.003;
    const interpolated = startPrice + (safeBase - startPrice) * progress;
    const val = i === points - 1 ? safeBase : interpolated * (1 + wave);
    result.push(Number(val.toFixed(safeBase > 1000 ? 0 : safeBase > 10 ? 2 : 4)));
  }
  return result;
}

async function fetchJsonWithTiming(url: string, ms = 5000): Promise<{ ok: boolean; data: unknown; latencyMs: number }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; NEXORA/2.0)',
      },
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) return { ok: false, data: null, latencyMs };
    const data = await res.json();
    return { ok: true, data, latencyMs };
  } catch {
    return { ok: false, data: null, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

interface TgjuEntry {
  p?: string;
  h?: string;
  l?: string;
  dp?: number | string;
  dt?: string;
  ts?: string;
}

function tgjuChange(entry: TgjuEntry | undefined, priceToman: number, highToman: number, lowToman: number): number {
  const dp = parseNum(entry?.dp);
  if (dp !== null && dp !== 0) {
    return entry?.dt === 'low' ? -Math.abs(dp) : Math.abs(dp);
  }
  if (highToman > lowToman && priceToman > 0) {
    const mid = (highToman + lowToman) / 2;
    return Number((((priceToman - mid) / mid) * 100).toFixed(2));
  }
  return 0;
}

async function fetchLiveUpstreamData(): Promise<CachedState> {
  const nowIso = new Date().toISOString();

  // Fetch TGJU, Wallex, Nobitex, CoinGecko, ExchangeRate, and Yahoo Futures in parallel
  const [tgjuRes, wallexRes, nobitexRes, cgRes, erRes, yGold, ySilver, yBrent, yCopper] =
    await Promise.all([
      fetchJsonWithTiming('https://call5.tgju.org/ajax.json', 5500),
      fetchJsonWithTiming('https://api.wallex.ir/v1/markets', 5000),
      fetchJsonWithTiming(
        'https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt,btc,eth,sol,bnb&dstCurrency=rls',
        5000
      ),
      fetchJsonWithTiming(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,the-open-network,binancecoin,pax-gold&vs_currencies=usd&include_24hr_change=true',
        5000
      ),
      fetchJsonWithTiming('https://open.er-api.com/v6/latest/USD', 4500),
      fetchJsonWithTiming('https://query1.finance.yahoo.com/v8/finance/chart/GC=F?interval=1d&range=2d', 4500),
      fetchJsonWithTiming('https://query1.finance.yahoo.com/v8/finance/chart/SI=F?interval=1d&range=2d', 4500),
      fetchJsonWithTiming('https://query1.finance.yahoo.com/v8/finance/chart/BZ=F?interval=1d&range=2d', 4500),
      fetchJsonWithTiming('https://query1.finance.yahoo.com/v8/finance/chart/HG=F?interval=1d&range=2d', 4500),
    ]);

  const feeds: UpstreamFeedHealth[] = [
    {
      id: 'tgju',
      name: 'شبکه نرخ طلا، سکه و ارز تهران (TGJU)',
      status: tgjuRes.ok ? 'online' : 'degraded',
      latencyMs: tgjuRes.latencyMs,
      lastChecked: nowIso,
      note: 'دلار آزاد، یورو، درهم، طلا ۱۸ عیار، سکه و شاخص بورس',
    },
    {
      id: 'wallex',
      name: 'بازار رمزارز تومانی والکس (Wallex)',
      status: wallexRes.ok ? 'online' : 'degraded',
      latencyMs: wallexRes.latencyMs,
      lastChecked: nowIso,
      note: 'نرخ لحظه‌ای تتر/تومان و بازارهای ریالی رمزارز',
    },
    {
      id: 'nobitex',
      name: 'صرافی نوبیتکس (Nobitex Market Stats)',
      status: nobitexRes.ok ? 'online' : 'degraded',
      latencyMs: nobitexRes.latencyMs,
      lastChecked: nowIso,
      note: 'تطبیق عمق بازار تتر/ریال و اعتبارسنجی اسپرد',
    },
    {
      id: 'coingecko',
      name: 'شاخص جهانی رمزارزها (CoinGecko)',
      status: cgRes.ok ? 'online' : 'degraded',
      latencyMs: cgRes.latencyMs,
      lastChecked: nowIso,
      note: 'نرخ اسپات دلاری بیت‌کوین، اتریوم، سولانا و تون‌کوین',
    },
    {
      id: 'yahoo',
      name: 'قراردادهای آتی کالاهای جهانی (COMEX / NYMEX)',
      status: yGold.ok || yBrent.ok ? 'online' : 'degraded',
      latencyMs: yGold.latencyMs,
      lastChecked: nowIso,
      note: 'انس طلا، نقره، نفت برنت و مس جهانی',
    },
  ];

  // Parse TGJU (Rials -> Toman by / 10)
  const tgjuCurrent = ((tgjuRes.data as { current?: Record<string, TgjuEntry> } | null)?.current) || {};
  const readTgjuToman = (key: string, fallbackToman: number) => {
    const entry = tgjuCurrent[key];
    const pRial = parseNum(entry?.p);
    const hRial = parseNum(entry?.h);
    const lRial = parseNum(entry?.l);
    const price = pRial ? Math.round(pRial / 10) : fallbackToman;
    const high = hRial ? Math.round(hRial / 10) : Math.round(price * 1.01);
    const low = lRial ? Math.round(lRial / 10) : Math.round(price * 0.99);
    const change = tgjuChange(entry, price, high, low);
    return { price, high, low, change, live: Boolean(pRial) };
  };

  const readTgjuDirect = (key: string, fallback: number) => {
    const entry = tgjuCurrent[key];
    const p = parseNum(entry?.p) ?? fallback;
    const h = parseNum(entry?.h) ?? Number((p * 1.008).toFixed(2));
    const l = parseNum(entry?.l) ?? Number((p * 0.992).toFixed(2));
    const change = tgjuChange(entry, p, h, l);
    return { price: p, high: h, low: l, change, live: Boolean(parseNum(entry?.p)) };
  };

  // Parse Wallex & Nobitex for USDT/Toman
  const wallexSymbols =
    (wallexRes.data as { result?: { symbols?: Record<string, { stats?: Record<string, unknown> }> } } | null)
      ?.result?.symbols || {};
  const nobitexStats =
    (nobitexRes.data as { stats?: Record<string, Record<string, unknown>> } | null)?.stats || {};

  const wallexUsdt = parseNum(wallexSymbols.USDTTMN?.stats?.lastPrice);
  const wallexUsdtCh = parseNum(wallexSymbols.USDTTMN?.stats?.['24h_ch']);
  const wallexUsdtHigh = parseNum(wallexSymbols.USDTTMN?.stats?.['24h_highPrice']);
  const wallexUsdtLow = parseNum(wallexSymbols.USDTTMN?.stats?.['24h_lowPrice']);

  const nobitexUsdtRial = parseNum(nobitexStats['usdt-rls']?.latest);
  const nobitexUsdtToman = nobitexUsdtRial ? Math.round(nobitexUsdtRial / 10) : null;
  const nobitexUsdtCh = parseNum(nobitexStats['usdt-rls']?.dayChange);

  // Live FX & Gold from TGJU
  const usd = readTgjuToman('price_dollar_rl', 285200);
  const eur = readTgjuToman('price_eur', 308210);
  const aed = readTgjuToman('price_aed', 78087);
  const gbp = readTgjuToman('price_gbp', 368430);
  const tryFx = readTgjuToman('price_try', 5580);

  // Derive USDT price (average of Wallex & Nobitex when available)
  const usdtPrice =
    wallexUsdt && nobitexUsdtToman
      ? Math.round((wallexUsdt + nobitexUsdtToman) / 2)
      : wallexUsdt
        ? Math.round(wallexUsdt)
        : nobitexUsdtToman ?? Math.round(usd.price * 1.015);
  const usdtChange = wallexUsdtCh ?? nobitexUsdtCh ?? -1.23;
  const usdtHigh = wallexUsdtHigh ? Math.round(wallexUsdtHigh) : Math.round(usdtPrice * 1.012);
  const usdtLow = wallexUsdtLow ? Math.round(wallexUsdtLow) : Math.round(usdtPrice * 0.99);

  // Live Gold & Coins from TGJU
  const gold18k = readTgjuToman('geram18', 24624600);
  const mesghal = readTgjuToman('mesghal', 106674000);
  const emami = readTgjuToman('sekee', 248685000);
  const emamiReal = readTgjuToman('sekee_real', 240326500);
  const nim = readTgjuToman('nim', 132360000);
  const rob = readTgjuToman('rob', 69180000);

  // Live TSE Index from TGJU
  const tseIndex = readTgjuDirect('bourse', 8354035.8);

  // Parse CoinGecko
  const cg = (cgRes.data as Record<string, { usd?: number; usd_24h_change?: number }> | null) || {};
  const btcPrice = cg.bitcoin?.usd ?? 46392;
  const btcCh = Number((cg.bitcoin?.usd_24h_change ?? -3.26).toFixed(2));
  const ethPrice = cg.ethereum?.usd ?? 1423.87;
  const ethCh = Number((cg.ethereum?.usd_24h_change ?? -3.72).toFixed(2));
  const solPrice = cg.solana?.usd ?? 56.41;
  const solCh = Number((cg.solana?.usd_24h_change ?? -2.65).toFixed(2));
  const tonPrice = cg['the-open-network']?.usd ?? 0.751;
  const tonCh = Number((cg['the-open-network']?.usd_24h_change ?? -1.8).toFixed(2));
  const bnbPrice = cg.binancecoin?.usd ?? 580;
  const bnbCh = Number((cg.binancecoin?.usd_24h_change ?? -1.4).toFixed(2));

  // Parse Yahoo Commodities with TGJU fallback
  const readYahoo = (res: { ok: boolean; data: unknown }, fallbackPrice: number, multiplier = 1) => {
    const meta = (
      res.data as {
        chart?: {
          result?: {
            meta?: {
              regularMarketPrice?: number;
              chartPreviousClose?: number;
              regularMarketDayHigh?: number;
              regularMarketDayLow?: number;
            };
          }[];
        };
      } | null
    )?.chart?.result?.[0]?.meta;
    if (!meta?.regularMarketPrice) {
      return null;
    }
    const price = Number((meta.regularMarketPrice * multiplier).toFixed(2));
    const prev = meta.chartPreviousClose ? meta.chartPreviousClose * multiplier : price;
    const change = prev > 0 ? Number((((price - prev) / prev) * 100).toFixed(2)) : 0;
    const high = meta.regularMarketDayHigh
      ? Number((meta.regularMarketDayHigh * multiplier).toFixed(2))
      : Number((price * 1.01).toFixed(2));
    const low = meta.regularMarketDayLow
      ? Number((meta.regularMarketDayLow * multiplier).toFixed(2))
      : Number((price * 0.99).toFixed(2));
    return { price, change, high, low };
  };

  const onsYahoo = readYahoo(yGold, 3681.4);
  const onsTgju = readTgjuDirect('ons', 3664.13);
  const ons = onsYahoo ?? {
    price: onsTgju.price,
    change: onsTgju.change,
    high: onsTgju.high,
    low: onsTgju.low,
  };

  const silverYahoo = readYahoo(ySilver, 41.92);
  const silverTgju = readTgjuDirect('silver', 41.97);
  const silver = silverYahoo ?? {
    price: silverTgju.price,
    change: silverTgju.change,
    high: silverTgju.high,
    low: silverTgju.low,
  };

  const brentYahoo = readYahoo(yBrent, 84.77);
  const brentTgju = readTgjuDirect('oil_brent', 84.77);
  const brent = brentYahoo ?? {
    price: brentTgju.price,
    change: brentTgju.change,
    high: brentTgju.high,
    low: brentTgju.low,
  };

  // Copper HG=F is USD per lb -> multiply by 2204.62 for metric ton
  const copperYahoo = readYahoo(yCopper, 11693, 2204.62);
  const copper = copperYahoo ?? { price: 11693, change: -2.97, high: 11850, low: 11520 };

  // ExchangeRate fallback verification
  const erRates = (erRes.data as { rates?: Record<string, number> } | null)?.rates;
  const liveCrossNote = erRates?.EUR ? 'TGJU + ExchangeRate' : 'TGJU Live';

  // Intrinsic calculation for Gold & Coins
  const gram24kToman = (ons.price * usd.price) / 31.1034768;
  const gold18kIntrinsic = Math.round(gram24kToman * 0.75);
  const emamiIntrinsic = emamiReal.live ? emamiReal.price : Math.round(gram24kToman * 7.3197);

  const anyLive = tgjuRes.ok || wallexRes.ok || cgRes.ok || yGold.ok;

  const baseAssets: MarketAsset[] = [
    // 1. ارزهای خارجی (FX)
    {
      id: 'usd-irr',
      symbol: 'USD / IRR',
      nameFa: 'دلار آمریکا (آزاد)',
      market: 'fx',
      price: usd.price,
      unit: 'تومان',
      change24h: usd.change,
      high24h: usd.high,
      low24h: usd.low,
      volumeLabel: 'نقدی تهران',
      sourceLabel: usd.live ? 'TGJU Live' : 'مرجع بازار ارز',
      feedType: usd.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(usd.price, usd.change, 24, 1),
      partnerActionLabel: 'مقایسه صرافی‌ها',
    },
    {
      id: 'eur-irr',
      symbol: 'EUR / IRR',
      nameFa: 'یورو اروپا',
      market: 'fx',
      price: eur.price,
      unit: 'تومان',
      change24h: eur.change,
      high24h: eur.high,
      low24h: eur.low,
      volumeLabel: 'بازار آزاد',
      sourceLabel: eur.live ? liveCrossNote : 'مرجع بازار ارز',
      feedType: eur.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(eur.price, eur.change, 24, 2),
      partnerActionLabel: 'حواله بانکی',
    },
    {
      id: 'aed-irr',
      symbol: 'AED / IRR',
      nameFa: 'درهم امارات',
      market: 'fx',
      price: aed.price,
      unit: 'تومان',
      change24h: aed.change,
      high24h: aed.high,
      low24h: aed.low,
      volumeLabel: 'حواله دبی',
      sourceLabel: aed.live ? 'TGJU Live' : 'مرجع حواله',
      feedType: aed.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(aed.price, aed.change, 24, 3),
      partnerActionLabel: 'نرخ حواله درهم',
    },
    {
      id: 'gbp-irr',
      symbol: 'GBP / IRR',
      nameFa: 'پوند بریتانیا',
      market: 'fx',
      price: gbp.price,
      unit: 'تومان',
      change24h: gbp.change,
      high24h: gbp.high,
      low24h: gbp.low,
      volumeLabel: 'بازار آزاد',
      sourceLabel: gbp.live ? 'TGJU Live' : 'مرجع بازار ارز',
      feedType: gbp.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(gbp.price, gbp.change, 24, 4),
      partnerActionLabel: 'استعلام صرافی',
    },
    {
      id: 'try-irr',
      symbol: 'TRY / IRR',
      nameFa: 'لیر ترکیه',
      market: 'fx',
      price: tryFx.price,
      unit: 'تومان',
      change24h: tryFx.change,
      high24h: tryFx.high,
      low24h: tryFx.low,
      volumeLabel: 'حواله استانبول',
      sourceLabel: tryFx.live ? 'TGJU Live' : 'مرجع بازار ارز',
      feedType: tryFx.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(tryFx.price, tryFx.change, 24, 5),
      partnerActionLabel: 'تبدیل فوری',
    },

    // 2. طلا و سکه (Gold & Coins)
    {
      id: 'gold-18k',
      symbol: 'GOLD 18K',
      nameFa: 'گرم طلای ۱۸ عیار',
      market: 'gold',
      price: gold18k.price,
      unit: 'تومان',
      change24h: gold18k.change,
      high24h: gold18k.high,
      low24h: gold18k.low,
      volumeLabel: 'بازار تهران',
      sourceLabel: gold18k.live ? 'TGJU Live (اتحادیه)' : 'مرجع بازار طلا',
      feedType: gold18k.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(gold18k.price, gold18k.change, 24, 6),
      intrinsicValue: gold18kIntrinsic,
      partnerActionLabel: 'تحلیل مرجع نرخ',
    },
    {
      id: 'gold-mesghal',
      symbol: 'MESGHAL',
      nameFa: 'مثقال طلای آب‌شده',
      market: 'gold',
      price: mesghal.price,
      unit: 'تومان',
      change24h: mesghal.change,
      high24h: mesghal.high,
      low24h: mesghal.low,
      volumeLabel: 'معاملات عمده',
      sourceLabel: mesghal.live ? 'TGJU Live' : 'مرجع آب‌شده',
      feedType: mesghal.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(mesghal.price, mesghal.change, 24, 7),
      intrinsicValue: Math.round(gold18kIntrinsic * 4.3318),
      partnerActionLabel: 'تحلیل ارزش ذاتی',
    },
    {
      id: 'coin-emami',
      symbol: 'EMAMI',
      nameFa: 'سکه امامی (طرح جدید)',
      market: 'gold',
      price: emami.price,
      unit: 'تومان',
      change24h: emami.change,
      high24h: emami.high,
      low24h: emami.low,
      volumeLabel: 'بازار سکه',
      sourceLabel: emami.live ? 'TGJU Live' : 'مرجع سکه تهران',
      feedType: emami.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(emami.price, emami.change, 24, 8),
      intrinsicValue: emamiIntrinsic,
      partnerActionLabel: 'تحلیل حباب سکه',
    },
    {
      id: 'coin-half',
      symbol: 'HALF COIN',
      nameFa: 'نیم سکه بهار آزادی',
      market: 'gold',
      price: nim.price,
      unit: 'تومان',
      change24h: nim.change,
      high24h: nim.high,
      low24h: nim.low,
      volumeLabel: 'بازار سکه',
      sourceLabel: nim.live ? 'TGJU Live' : 'مرجع سکه تهران',
      feedType: nim.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(nim.price, nim.change, 24, 9),
      intrinsicValue: Math.round(emamiIntrinsic * 0.5),
      partnerActionLabel: 'تحلیل حباب',
    },
    {
      id: 'coin-quarter',
      symbol: 'QUARTER COIN',
      nameFa: 'ربع سکه بهار آزادی',
      market: 'gold',
      price: rob.price,
      unit: 'تومان',
      change24h: rob.change,
      high24h: rob.high,
      low24h: rob.low,
      volumeLabel: 'بازار سکه',
      sourceLabel: rob.live ? 'TGJU Live' : 'مرجع سکه تهران',
      feedType: rob.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(rob.price, rob.change, 24, 10),
      intrinsicValue: Math.round(emamiIntrinsic * 0.25),
      partnerActionLabel: 'تحلیل حباب',
    },

    // 3. رمزارزها (Crypto)
    {
      id: 'usdt-irr',
      symbol: 'USDT / IRR',
      nameFa: 'تتر (دلار دیجیتال)',
      market: 'crypto',
      price: usdtPrice,
      unit: 'تومان',
      change24h: Number(usdtChange.toFixed(2)),
      high24h: usdtHigh,
      low24h: usdtLow,
      volumeLabel: 'صرافی‌های ریالی',
      sourceLabel: wallexUsdt || nobitexUsdtToman ? 'Wallex + Nobitex Live' : 'مرجع تتر',
      feedType: wallexUsdt || nobitexUsdtToman ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(usdtPrice, usdtChange, 24, 13),
      intrinsicValue: usd.price,
      partnerActionLabel: 'مقایسه اسپرد تتر',
    },
    {
      id: 'btc-usd',
      symbol: 'BTC / USDT',
      nameFa: 'بیت‌کوین',
      market: 'crypto',
      price: btcPrice,
      unit: 'دلار',
      change24h: btcCh,
      high24h: Number((btcPrice * 1.024).toFixed(0)),
      low24h: Number((btcPrice * 0.976).toFixed(0)),
      volumeLabel: 'اسپات جهانی',
      sourceLabel: cg.bitcoin?.usd ? 'CoinGecko Live' : 'مرجع رمزارز',
      feedType: cg.bitcoin?.usd ? 'live_global' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(btcPrice, btcCh, 24, 11),
      partnerActionLabel: 'گزارش نرخ جهانی',
    },
    {
      id: 'eth-usd',
      symbol: 'ETH / USDT',
      nameFa: 'اتریوم',
      market: 'crypto',
      price: ethPrice,
      unit: 'دلار',
      change24h: ethCh,
      high24h: Number((ethPrice * 1.028).toFixed(2)),
      low24h: Number((ethPrice * 0.972).toFixed(2)),
      volumeLabel: 'اسپات جهانی',
      sourceLabel: cg.ethereum?.usd ? 'CoinGecko Live' : 'مرجع رمزارز',
      feedType: cg.ethereum?.usd ? 'live_global' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(ethPrice, ethCh, 24, 12),
      partnerActionLabel: 'بررسی منبع نرخ',
    },
    {
      id: 'sol-usd',
      symbol: 'SOL / USDT',
      nameFa: 'سولانا',
      market: 'crypto',
      price: solPrice,
      unit: 'دلار',
      change24h: solCh,
      high24h: Number((solPrice * 1.032).toFixed(2)),
      low24h: Number((solPrice * 0.968).toFixed(2)),
      volumeLabel: 'اسپات جهانی',
      sourceLabel: cg.solana?.usd ? 'CoinGecko Live' : 'مرجع رمزارز',
      feedType: cg.solana?.usd ? 'live_global' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(solPrice, solCh, 24, 14),
      partnerActionLabel: 'بررسی منبع نرخ',
    },
    {
      id: 'ton-usd',
      symbol: 'TON / USDT',
      nameFa: 'تون‌کوین',
      market: 'crypto',
      price: tonPrice,
      unit: 'دلار',
      change24h: tonCh,
      high24h: Number((tonPrice * 1.025).toFixed(3)),
      low24h: Number((tonPrice * 0.975).toFixed(3)),
      volumeLabel: 'اسپات جهانی',
      sourceLabel: cg['the-open-network']?.usd ? 'CoinGecko Live' : 'مرجع رمزارز',
      feedType: cg['the-open-network']?.usd ? 'live_global' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(tonPrice, tonCh, 24, 15),
      partnerActionLabel: 'بررسی منبع نرخ',
    },
    {
      id: 'bnb-usd',
      symbol: 'BNB / USDT',
      nameFa: 'بایننس کوین',
      market: 'crypto',
      price: bnbPrice,
      unit: 'دلار',
      change24h: bnbCh,
      high24h: Number((bnbPrice * 1.02).toFixed(1)),
      low24h: Number((bnbPrice * 0.98).toFixed(1)),
      volumeLabel: 'اسپات جهانی',
      sourceLabel: cg.binancecoin?.usd ? 'CoinGecko Live' : 'مرجع رمزارز',
      feedType: cg.binancecoin?.usd ? 'live_global' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(bnbPrice, bnbCh, 24, 16),
      partnerActionLabel: 'بررسی منبع نرخ',
    },

    // 4. بورس ایران (TSE)
    {
      id: 'tse-index',
      symbol: 'TEDPIX',
      nameFa: 'شاخص کل بورس تهران',
      market: 'tse',
      price: Math.round(tseIndex.price),
      unit: 'واحد',
      change24h: tseIndex.change,
      high24h: Math.round(tseIndex.high),
      low24h: Math.round(tseIndex.low),
      volumeLabel: 'تابلو بورس تهران',
      sourceLabel: tseIndex.live ? 'TGJU / TSE Feed' : 'مرجع بورس تهران',
      feedType: tseIndex.live ? 'live_iran' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(tseIndex.price, tseIndex.change, 24, 17),
      partnerActionLabel: 'گزارش سبد سهام',
    },
    {
      id: 'tse-foolad',
      symbol: 'فولاد',
      nameFa: 'فولاد مبارکه اصفهان',
      market: 'tse',
      price: 1185,
      unit: 'تومان',
      change24h: 1.45,
      high24h: 1210,
      low24h: 1162,
      volumeLabel: 'فلزات اساسی',
      sourceLabel: 'تابلو بورس تهران',
      feedType: 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(1185, 1.45, 24, 18),
      partnerActionLabel: 'تابلوی مرجع سهم',
    },
    {
      id: 'tse-femeli',
      symbol: 'فملی',
      nameFa: 'ملی صنایع مس ایران',
      market: 'tse',
      price: 1940,
      unit: 'تومان',
      change24h: 1.12,
      high24h: 1975,
      low24h: 1905,
      volumeLabel: 'فلزات اساسی',
      sourceLabel: 'تابلو بورس تهران',
      feedType: 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(1940, 1.12, 24, 19),
      partnerActionLabel: 'تابلوی مرجع سهم',
    },
    {
      id: 'tse-shapna',
      symbol: 'شپنا',
      nameFa: 'پالایش نفت اصفهان',
      market: 'tse',
      price: 1420,
      unit: 'تومان',
      change24h: -0.42,
      high24h: 1445,
      low24h: 1405,
      volumeLabel: 'فرآورده‌های نفتی',
      sourceLabel: 'تابلو بورس تهران',
      feedType: 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(1420, -0.42, 24, 20),
      partnerActionLabel: 'تابلوی مرجع سهم',
    },

    // 5. کالاهای جهانی (Commodities)
    {
      id: 'xau-usd',
      symbol: 'XAU / USD',
      nameFa: 'انس جهانی طلا',
      market: 'commodities',
      price: ons.price,
      unit: 'دلار',
      change24h: ons.change,
      high24h: ons.high,
      low24h: ons.low,
      volumeLabel: 'COMEX / اسپات',
      sourceLabel: onsYahoo ? 'Yahoo Finance Live' : 'TGJU Global Spot',
      feedType: 'live_global',
      updatedAt: nowIso,
      sparkline: buildSparkline(ons.price, ons.change, 24, 21),
      partnerActionLabel: 'رصد حباب داخلی',
    },
    {
      id: 'brent-usd',
      symbol: 'BRENT',
      nameFa: 'نفت خام برنت',
      market: 'commodities',
      price: brent.price,
      unit: 'دلار',
      change24h: brent.change,
      high24h: brent.high,
      low24h: brent.low,
      volumeLabel: 'NYMEX Futures',
      sourceLabel: brentYahoo ? 'Yahoo Finance Live' : 'TGJU Energy',
      feedType: 'live_global',
      updatedAt: nowIso,
      sparkline: buildSparkline(brent.price, brent.change, 24, 22),
      partnerActionLabel: 'تحلیل انرژی',
    },
    {
      id: 'xag-usd',
      symbol: 'XAG / USD',
      nameFa: 'انس نقره جهانی',
      market: 'commodities',
      price: silver.price,
      unit: 'دلار',
      change24h: silver.change,
      high24h: silver.high,
      low24h: silver.low,
      volumeLabel: 'COMEX / اسپات',
      sourceLabel: silverYahoo ? 'Yahoo Finance Live' : 'TGJU Metals',
      feedType: 'live_global',
      updatedAt: nowIso,
      sparkline: buildSparkline(silver.price, silver.change, 24, 23),
      partnerActionLabel: 'رصد اسپات نقره',
    },
    {
      id: 'copper-usd',
      symbol: 'COPPER',
      nameFa: 'مس جهانی (تن متریک)',
      market: 'commodities',
      price: Math.round(copper.price),
      unit: 'دلار',
      change24h: copper.change,
      high24h: Math.round(copper.high),
      low24h: Math.round(copper.low),
      volumeLabel: 'COMEX / LME Eq',
      sourceLabel: copperYahoo ? 'Yahoo Finance Live' : 'مرجع فلزات',
      feedType: copperYahoo ? 'live_global' : 'market_reference',
      updatedAt: nowIso,
      sparkline: buildSparkline(copper.price, copper.change, 24, 24),
      partnerActionLabel: 'ارتباط با سهم فملی',
    },
  ];

  return {
    expiresAt: Date.now() + CACHE_TTL_MS,
    baseAssets,
    feeds,
    upstreamStatus: anyLive ? 'live' : 'cached_fallback',
    lastSync: nowIso,
  };
}

async function getUpstreamCached(force = false): Promise<CachedState> {
  if (!force && marketCache && marketCache.expiresAt > Date.now()) {
    return marketCache;
  }
  const fresh = await fetchLiveUpstreamData();
  marketCache = fresh;
  return fresh;
}

function mergeAdminWithLive(cache: CachedState, includeDisabled = false): MarketsResponse {
  const store = ensureStore();
  const mergedAll: MarketAsset[] = [];

  for (const base of cache.baseAssets) {
    const cfg = store.assetConfigs[base.id];
    const enabled = cfg ? cfg.enabled : true;
    const overridePrice = cfg?.overridePrice ?? null;
    const price = overridePrice !== null && overridePrice > 0 ? overridePrice : base.price;

    const item: MarketAsset = {
      ...base,
      nameFa: cfg?.nameFa || base.nameFa,
      symbol: cfg?.symbol || base.symbol,
      market: cfg?.market || base.market,
      unit: cfg?.unit || base.unit,
      partnerActionLabel: cfg?.partnerActionLabel || base.partnerActionLabel,
      price,
      overridePrice,
      enabled,
      isCustom: false,
      sourceLabel: overridePrice !== null ? 'تنظیم دستی مدیر' : cfg?.sourceLabel || base.sourceLabel,
      feedType: overridePrice !== null ? 'manual_override' : base.feedType,
    };

    if (includeDisabled || enabled) {
      mergedAll.push(item);
    }
  }

  for (const custom of store.customAssets) {
    const cfg = store.assetConfigs[custom.id];
    const enabled = cfg ? cfg.enabled : custom.enabled !== false;
    const price =
      cfg?.overridePrice !== null && cfg?.overridePrice !== undefined && cfg.overridePrice > 0
        ? cfg.overridePrice
        : custom.price;

    const item: MarketAsset = {
      ...custom,
      nameFa: cfg?.nameFa || custom.nameFa,
      symbol: cfg?.symbol || custom.symbol,
      market: cfg?.market || custom.market,
      unit: cfg?.unit || custom.unit,
      partnerActionLabel: cfg?.partnerActionLabel || custom.partnerActionLabel,
      price,
      overridePrice: cfg?.overridePrice ?? null,
      enabled,
      isCustom: true,
      updatedAt: cache.lastSync,
      sparkline: buildSparkline(price, custom.change24h, 24, 7),
    };

    if (includeDisabled || enabled) {
      mergedAll.push(item);
    }
  }

  const usd = mergedAll.find((a) => a.id === 'usd-irr') ?? cache.baseAssets[0];
  const usdt = mergedAll.find((a) => a.id === 'usdt-irr');
  const gold18k = mergedAll.find((a) => a.id === 'gold-18k');
  const emami = mergedAll.find((a) => a.id === 'coin-emami');

  const usdToman = usd?.price ?? 285200;
  const usdtToman = usdt?.price ?? 290150;
  const gold18kToman = gold18k?.price ?? 24624600;
  const emamiCoinToman = emami?.price ?? 248685000;
  const emamiIntrinsic = emami?.intrinsicValue ?? 240326500;

  const emamiBubblePercent = Number(
    (((emamiCoinToman - emamiIntrinsic) / emamiIntrinsic) * 100).toFixed(2)
  );
  const usdtUsdSpreadPercent = Number((((usdtToman - usdToman) / usdToman) * 100).toFixed(2));

  const summary: MarketSummary = {
    totalAssets: mergedAll.length,
    liveCount: mergedAll.filter((a) => a.feedType === 'live_global' || a.feedType === 'live_iran').length,
    advancingCount: mergedAll.filter((a) => a.change24h > 0).length,
    decliningCount: mergedAll.filter((a) => a.change24h < 0).length,
    usdToman,
    usdtToman,
    gold18kToman,
    emamiCoinToman,
    emamiBubblePercent,
    usdtUsdSpreadPercent,
  };

  return {
    assets: mergedAll,
    allAssetsCount: cache.baseAssets.length + store.customAssets.length,
    summary,
    lastSync: cache.lastSync,
    upstreamStatus: cache.upstreamStatus,
    feeds: cache.feeds,
  };
}

function generateHistorySeries(asset: MarketAsset, range: TimeRange): HistoryPoint[] {
  const configs: Record<TimeRange, { count: number; volScale: number; labels: string[] }> = {
    '1D': {
      count: 24,
      volScale: 0.014,
      labels: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`),
    },
    '1W': {
      count: 28,
      volScale: 0.036,
      labels: ['ش', '۱ش', '۲ش', '۳ش', '۴ش', '۵ش', 'ج'].flatMap((d) => [
        `${d} صبح`,
        `${d} ظهر`,
        `${d} عصر`,
        `${d} شب`,
      ]),
    },
    '1M': {
      count: 30,
      volScale: 0.075,
      labels: Array.from({ length: 30 }, (_, i) => `روز ${i + 1}`),
    },
    '1Y': {
      count: 12,
      volScale: 0.24,
      labels: [
        'فروردین',
        'اردیبهشت',
        'خرداد',
        'تیر',
        'مرداد',
        'شهریور',
        'مهر',
        'آبان',
        'آذر',
        'دی',
        'بهمن',
        'اسفند',
      ],
    },
  };

  const cfg = configs[range];
  const seed = asset.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const driftBias = asset.change24h >= 0 ? 1 : -1;
  const startFactor = 1 - driftBias * cfg.volScale * 0.55;
  const startPrice = asset.price * startFactor;

  const points: HistoryPoint[] = [];
  for (let i = 0; i < cfg.count; i++) {
    const progress = i / (cfg.count - 1);
    const wave =
      Math.sin((i + seed) * 0.65) * cfg.volScale * 0.45 +
      Math.cos((i * 1.4 + seed) * 0.5) * cfg.volScale * 0.25;
    const interpolated = startPrice + (asset.price - startPrice) * progress;
    const raw = i === cfg.count - 1 ? asset.price : interpolated * (1 + wave);
    const rounded =
      asset.price > 1000
        ? Math.round(raw)
        : asset.price > 20
          ? Number(raw.toFixed(2))
          : Number(raw.toFixed(4));
    points.push({
      label: cfg.labels[i] ?? `${i + 1}`,
      price: rounded,
      volume: Math.round(45 + Math.abs(Math.sin(i + seed)) * 120),
    });
  }

  return points;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '256kb' }));
  ensureStore();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'nexora-terminal', timestamp: new Date().toISOString() });
  });

  app.get('/api/auth/admin-check', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      res.json({ isAdmin: false });
      return;
    }
    const verified = await verifyFirebaseIdToken(match[1].trim());
    res.json({
      isAdmin: Boolean(verified && verified.emailVerified && verified.email === ADMIN_EMAIL),
    });
  });

  app.use('/api/admin', requireAdmin);

  app.get('/api/markets', async (req, res) => {
    try {
      const force = req.query.refresh === '1';
      const cache = await getUpstreamCached(force);
      res.json(mergeAdminWithLive(cache, false));
    } catch {
      res.status(500).json({ error: 'خطا در دریافت اطلاعات بازار' });
    }
  });

  app.post('/api/markets/sync', requireAdmin, async (_req, res) => {
    try {
      const cache = await getUpstreamCached(true);
      res.json(mergeAdminWithLive(cache, true));
    } catch {
      res.status(500).json({ error: 'همگام‌سازی مجدد انجام نشد' });
    }
  });

  app.get('/api/markets/:id/history', async (req, res) => {
    try {
      const rangeParam = (String(req.query.range || '1D').toUpperCase() as TimeRange) || '1D';
      const validRanges: TimeRange[] = ['1D', '1W', '1M', '1Y'];
      const range = validRanges.includes(rangeParam) ? rangeParam : '1D';
      const cache = await getUpstreamCached(false);
      const snapshot = mergeAdminWithLive(cache, true);
      const asset = snapshot.assets.find((item) => item.id === req.params.id);
      if (!asset) {
        res.status(404).json({ error: 'نماد مورد نظر یافت نشد' });
        return;
      }
      res.json({ assetId: asset.id, range, points: generateHistorySeries(asset, range) });
    } catch {
      res.status(500).json({ error: 'خطا در دریافت تاریخچه نمودار' });
    }
  });

  // Public Subscription Tariff & Limits Config
  app.get('/api/plans', (_req, res) => {
    const store = ensureStore();
    res.json({ plans: store.subscriptionConfig });
  });

  // B2B Paid API Endpoint with Real Key Validation & Rate Limiting
  const apiKeyRateWindow = new Map<string, { windowStart: number; count: number }>();
  app.get('/api/v1/ticker', async (req, res) => {
    const rawKey = String(req.header('x-api-key') || req.query.apiKey || '').trim();
    const isDemoKey =
      !rawKey || rawKey === 'nx_demo_public_key' || rawKey === 'nx_demo_public';

    const store = ensureStore();
    const matchedKey = isDemoKey ? null : store.apiKeys.find((k) => k.key === rawKey);

    if (!isDemoKey && !matchedKey) {
      res.status(401).json({ error: 'کلید API معتبر نیست. از بخش وب‌سرویس یک کلید دریافت کنید.' });
      return;
    }
    if (matchedKey && !matchedKey.active) {
      res.status(403).json({ error: 'این کلید API توسط مدیریت غیرفعال یا مسدود شده است.' });
      return;
    }

    const limitPerMin = matchedKey ? matchedKey.rateLimitPerMin : 15;
    const rateBucketKey = matchedKey ? matchedKey.id : `demo:${req.ip || 'ip'}`;
    const now = Date.now();
    const bucket = apiKeyRateWindow.get(rateBucketKey);
    if (!bucket || now - bucket.windowStart >= 60_000) {
      apiKeyRateWindow.set(rateBucketKey, { windowStart: now, count: 1 });
      res.setHeader('X-RateLimit-Limit', String(limitPerMin));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limitPerMin - 1)));
    } else {
      bucket.count += 1;
      res.setHeader('X-RateLimit-Limit', String(limitPerMin));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limitPerMin - bucket.count)));
      if (bucket.count > limitPerMin) {
        res.status(429).json({
          error: 'سقف درخواست مجاز در دقیقه تکمیل شده است. لطفاً کمی بعد تلاش کنید یا پلن خود را ارتقا دهید.',
        });
        return;
      }
    }

    const marketFilter = req.query.market ? String(req.query.market) : null;
    const cache = await getUpstreamCached(false);
    const snapshot = mergeAdminWithLive(cache, false);
    const filtered = marketFilter
      ? snapshot.assets.filter((a) => a.market === marketFilter)
      : snapshot.assets;

    res.json({
      provider: 'NEXORA Data Engine',
      tier: matchedKey ? matchedKey.tier : 'demo',
      apiKeyPrefix: (matchedKey ? matchedKey.key : 'nx_demo_public').slice(0, 14),
      timestamp: snapshot.lastSync,
      count: filtered.length,
      data: filtered.map((a) => ({
        id: a.id,
        symbol: a.symbol,
        market: a.market,
        price: a.price,
        unit: a.unit,
        change24h: a.change24h,
        source: a.sourceLabel,
        intrinsicValue: a.intrinsicValue ?? null,
      })),
    });
  });

  app.post('/api/keys', (req, res) => {
    const businessName = String(req.body?.businessName || '').trim().slice(0, 120);
    const tierRaw = String(req.body?.tier || 'starter');
    if (!businessName || businessName.length < 2) {
      res.status(400).json({ error: 'لطفاً نام کسب‌وکار یا سایت را وارد کنید.' });
      return;
    }

    const tier =
      tierRaw === 'enterprise' || tierRaw === 'growth' ? tierRaw : ('starter' as const);
    const rateLimitMap = { starter: 60, growth: 600, enterprise: 5000 };

    const newKey: IssuedApiKey = {
      id: `key-${Date.now()}`,
      key: `nx_live_${crypto.randomBytes(12).toString('hex')}`,
      businessName,
      tier,
      rateLimitPerMin: rateLimitMap[tier],
      active: true,
      createdAt: new Date().toISOString(),
    };

    const store = ensureStore();
    store.apiKeys.unshift(newKey);
    saveStore(store);

    res.json(newKey);
  });

  app.post('/api/checkout', async (req, res) => {
    const planName = String(req.body?.planName || '').trim().slice(0, 100);
    const billingCycle = req.body?.billingCycle === 'annual' ? 'annual' : 'monthly';
    const contact = String(req.body?.contact || '').trim().slice(0, 254);

    if (!planName || contact.length < 3) {
      res.status(400).json({ error: 'لطفاً شماره تماس، ایمیل یا آیدی تلگرام معتبر خود را وارد کنید.' });
      return;
    }

    const store = ensureStore();
    const cfg = store.subscriptionConfig;
    const ownerTelegramHandle =
      String(cfg.ownerTelegramHandle || 'Named_kian')
        .trim()
        .replace(/^@+/, '')
        .replace(/[^a-zA-Z0-9_]/g, '') || 'Named_kian';

    const reqTier = String(req.body?.tier || '');
    const tier: 'pro' | 'business' | 'creator' =
      reqTier === 'business' || planName.includes('تجاری') || planName.includes('Business')
        ? 'business'
        : reqTier === 'creator' || planName.includes('میز تحلیل')
          ? 'creator'
          : 'pro';

    let amountToman = 0;
    if (tier === 'business') {
      const monthlyRate =
        billingCycle === 'annual' ? cfg.businessAnnualMonthlyToman : cfg.businessMonthlyToman;
      amountToman = billingCycle === 'annual' ? monthlyRate * 12 : monthlyRate;
    } else if (tier === 'pro') {
      const monthlyRate =
        billingCycle === 'annual' ? cfg.proAnnualMonthlyToman : cfg.proMonthlyToman;
      amountToman = billingCycle === 'annual' ? monthlyRate * 12 : monthlyRate;
    } else {
      const rawCreator = Number(req.body?.amountToman || 0);
      amountToman = Number.isFinite(rawCreator) && rawCreator > 0 ? Math.round(rawCreator) : 0;
    }

    const invoiceId = `NX-${crypto.randomInt(100000, 999999)}`;
    const cycleLabel = billingCycle === 'annual' ? 'سالانه (۱۲ ماهه)' : 'ماهانه';
    const fmtAmount =
      amountToman > 0 ? `${amountToman.toLocaleString('fa-IR')} تومان` : 'توافقی';
    const telegramMessage = [
      'سلام، درخواست خرید و فعال‌سازی اشتراک NEXORA دارم:',
      `• اشتراک درخواستی: ${planName}`,
      `• دوره: ${cycleLabel}`,
      `• مبلغ قابل پرداخت: ${fmtAmount}`,
      `• کد پیگیری سفارش: ${invoiceId}`,
      `• مشخصات خریدار: ${contact}`,
    ].join('\n');

    const order: CheckoutOrder = {
      invoiceId,
      planName,
      tier,
      billingCycle,
      amountToman,
      contact,
      status: 'pending',
      activatedAt: new Date().toISOString(),
      invoiceEmailSent: false,
      ownerTelegramHandle,
      telegramMessage,
    };

    const validEmail = normalizeNewsletterEmail(contact);
    if (cfg.sendInvoiceEmail && validEmail) {
      const base = getPublicSiteUrl(req).replace(/\/+$/, '');
      const subject = `ثبت سفارش اشتراک ${invoiceId} · NEXORA`;
      const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;background:#090B0E;font-family:Tahoma,Arial,sans-serif;color:#F3F4F6;direction:rtl;text-align:right;"><div style="max-width:560px;margin:0 auto;background:#10141A;border:1px solid #262C36;border-radius:14px;padding:26px;"><div style="color:#D4A853;font-size:12px;font-weight:bold;">NEXORA SUBSCRIPTION</div><h1 style="font-size:18px;color:#fff;margin:8px 0 14px;">سفارش شما ثبت شد (در انتظار هماهنگی تلگرام)</h1><table width="100%" cellpadding="8" style="border-collapse:collapse;font-size:13px;"><tr style="border-bottom:1px solid #1F2630;"><td style="color:#9CA3AF;">کد پیگیری</td><td style="text-align:left;font-weight:bold;">${escapeHtml(invoiceId)}</td></tr><tr style="border-bottom:1px solid #1F2630;"><td style="color:#9CA3AF;">طرح انتخابی</td><td style="text-align:left;font-weight:bold;color:#D4A853;">${escapeHtml(planName)}</td></tr><tr style="border-bottom:1px solid #1F2630;"><td style="color:#9CA3AF;">دوره</td><td style="text-align:left;">${cycleLabel}</td></tr><tr><td style="color:#9CA3AF;">مبلغ قابل پرداخت</td><td style="text-align:left;font-weight:bold;">${escapeHtml(fmtAmount)}</td></tr></table><p style="font-size:12px;color:#9CA3AF;margin-top:14px;">برای تکمیل پرداخت و فعال‌سازی آنی، پیام سفارش خود را در تلگرام به شناسه <strong style="color:#D4A853;">@${escapeHtml(ownerTelegramHandle)}</strong> ارسال کنید.</p><div style="margin-top:18px;text-align:center;"><a href="https://t.me/${encodeURIComponent(ownerTelegramHandle)}?text=${encodeURIComponent(telegramMessage)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#D4A853;color:#090B0E;text-decoration:none;font-size:13px;font-weight:bold;">ارسال پیام در تلگرام به @${escapeHtml(ownerTelegramHandle)}</a><div style="margin-top:10px;"><a href="${escapeHtml(base)}/#/monetization" style="color:#9CA3AF;font-size:11px;text-decoration:none;">مشاهده وضعیت سفارش در NEXORA</a></div></div></div></body></html>`;
      const text = `${telegramMessage}\n\nتلگرام جهت پرداخت و فعال‌سازی: https://t.me/${ownerTelegramHandle}`;

      const emailResult = await sendNewsletterEmail(validEmail, subject, html, text);
      order.invoiceEmailSent = emailResult.status === 'sent';
    }

    store.orders.unshift(order);
    saveStore(store);

    res.json(order);
  });

  app.get('/api/orders/:invoiceId', (req, res) => {
    const invoiceId = String(req.params.invoiceId || '').trim();
    const store = ensureStore();
    const order = store.orders.find((o) => o.invoiceId === invoiceId);
    if (!order) {
      res.status(404).json({ error: 'سفارشی با این کد پیگیری یافت نشد.' });
      return;
    }
    const ownerTelegramHandle =
      String(store.subscriptionConfig.ownerTelegramHandle || 'Named_kian')
        .trim()
        .replace(/^@+/, '') || 'Named_kian';
    res.json({
      invoiceId: order.invoiceId,
      planName: order.planName,
      tier: order.tier,
      billingCycle: order.billingCycle,
      amountToman: order.amountToman,
      status: order.status,
      activatedAt: order.activatedAt,
      ownerTelegramHandle: order.ownerTelegramHandle || ownerTelegramHandle,
      telegramMessage: order.telegramMessage,
    });
  });

  app.post('/api/subscriptions/cancel', (req, res) => {
    const invoiceId = String(req.body?.invoiceId || '').trim();
    const store = ensureStore();
    if (invoiceId) {
      const target = store.orders.find((o) => o.invoiceId === invoiceId);
      if (target) {
        target.status = 'cancelled';
        saveStore(store);
      }
    }
    res.json({ ok: true });
  });

  // Academy Endpoints
  app.get('/api/academy', (_req, res) => {
    const store = ensureStore();
    res.json({ articles: store.academyArticles });
  });

  app.post('/api/academy', requireAdmin, (req, res) => {
    const title = String(req.body?.title || '').trim();
    const category = String(req.body?.category || 'تحلیل بازار').trim();
    const levelRaw = String(req.body?.level || 'مقدماتی');
    const level =
      levelRaw === 'تخصصی' || levelRaw === 'متوسط' ? levelRaw : ('مقدماتی' as const);
    const summary = String(req.body?.summary || '').trim();
    const body = String(req.body?.body || '').trim();

    if (!title || !summary) {
      res.status(400).json({ error: 'عنوان و خلاصه مقاله الزامی است.' });
      return;
    }

    const article: AcademyArticle = {
      id: `ac-${Date.now()}`,
      title,
      category,
      level,
      readMinutes: Math.max(2, Math.ceil((body.length + summary.length) / 300)),
      summary,
      sections: [
        {
          heading: 'نکات کلیدی و تحلیل کاربردی',
          body: body || summary,
        },
      ],
      keyTakeaway: summary,
      publishedAt: new Intl.DateTimeFormat('fa-IR').format(new Date()),
    };

    const store = ensureStore();
    store.academyArticles.unshift(article);
    saveStore(store);
    res.json({ article });
  });

  app.delete('/api/academy/:id', requireAdmin, (req, res) => {
    const store = ensureStore();
    store.academyArticles = store.academyArticles.filter((a) => a.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // Admin Management Endpoints
  app.get('/api/admin/overview', async (_req, res) => {
    try {
      const cache = await getUpstreamCached(false);
      const snapshot = mergeAdminWithLive(cache, true);
      const store = ensureStore();
      res.json({
        assets: snapshot.assets,
        feeds: snapshot.feeds,
        lastSync: snapshot.lastSync,
        upstreamStatus: snapshot.upstreamStatus,
        apiKeys: store.apiKeys,
        orders: store.orders,
        academyArticles: store.academyArticles,
        subscriptionConfig: store.subscriptionConfig,
        storefronts: store.storefronts,
        sponsors: store.sponsors,
        botRequests: store.botRequests,
      });
    } catch {
      res.status(500).json({ error: 'خطا در دریافت داده‌های پنل مدیریت' });
    }
  });

  app.post('/api/admin/assets', (req, res) => {
    const symbol = String(req.body?.symbol || '').trim();
    const nameFa = String(req.body?.nameFa || '').trim();
    const marketRaw = String(req.body?.market || 'fx');
    const unitRaw = String(req.body?.unit || 'تومان');
    const price = Number(req.body?.price);
    const change24h = Number(req.body?.change24h || 0);
    const sourceLabel = String(req.body?.sourceLabel || 'تعریف‌شده توسط مدیر').trim();
    const partnerActionLabel = String(req.body?.partnerActionLabel || 'مشاهده جزئیات').trim();

    if (!symbol || !nameFa || !Number.isFinite(price) || price <= 0) {
      res.status(400).json({ error: 'کد نماد، نام فارسی و قیمت معتبر الزامی است.' });
      return;
    }

    const validMarkets = ['fx', 'gold', 'crypto', 'tse', 'commodities'] as const;
    const market = validMarkets.includes(marketRaw as (typeof validMarkets)[number])
      ? (marketRaw as (typeof validMarkets)[number])
      : 'fx';
    const unit =
      unitRaw === 'دلار' || unitRaw === 'واحد' ? (unitRaw as 'دلار' | 'واحد') : 'تومان';

    const newAsset: MarketAsset = {
      id: `custom-${Date.now()}`,
      symbol,
      nameFa,
      market,
      price,
      unit,
      change24h: Number.isFinite(change24h) ? change24h : 0,
      high24h: Math.round(price * 1.01),
      low24h: Math.round(price * 0.99),
      volumeLabel: 'نماد سفارشی',
      sourceLabel,
      feedType: 'manual_override',
      updatedAt: new Date().toISOString(),
      sparkline: buildSparkline(price, change24h || 0, 24, 9),
      partnerActionLabel,
      enabled: true,
      isCustom: true,
    };

    const store = ensureStore();
    store.customAssets.unshift(newAsset);
    saveStore(store);

    res.json({ asset: newAsset });
  });

  app.patch('/api/admin/assets/:id', (req, res) => {
    const id = req.params.id;
    const store = ensureStore();

    const customIdx = store.customAssets.findIndex((a) => a.id === id);
    const existingCfg = store.assetConfigs[id];

    const overridePrice =
      req.body?.overridePrice === null || req.body?.overridePrice === ''
        ? null
        : req.body?.overridePrice !== undefined
          ? Number(req.body.overridePrice)
          : existingCfg?.overridePrice ?? null;

    if (overridePrice !== null && (!Number.isFinite(overridePrice) || overridePrice <= 0)) {
      res.status(400).json({ error: 'قیمت دستی باید عدد مثبت معتبر باشد.' });
      return;
    }

    const updatedCfg: AdminAssetConfig = {
      id,
      symbol: req.body?.symbol !== undefined ? String(req.body.symbol) : existingCfg?.symbol ?? '',
      nameFa: req.body?.nameFa !== undefined ? String(req.body.nameFa) : existingCfg?.nameFa ?? '',
      market: req.body?.market ?? existingCfg?.market ?? 'fx',
      unit: req.body?.unit ?? existingCfg?.unit ?? 'تومان',
      enabled:
        typeof req.body?.enabled === 'boolean' ? req.body.enabled : existingCfg?.enabled ?? true,
      overridePrice,
      partnerActionLabel:
        req.body?.partnerActionLabel !== undefined
          ? String(req.body.partnerActionLabel)
          : existingCfg?.partnerActionLabel ?? '',
      sourceLabel:
        req.body?.sourceLabel !== undefined
          ? String(req.body.sourceLabel)
          : existingCfg?.sourceLabel,
      isCustom: customIdx >= 0,
    };

    store.assetConfigs[id] = updatedCfg;

    if (customIdx >= 0 && overridePrice !== null) {
      store.customAssets[customIdx].price = overridePrice;
    }

    saveStore(store);
    res.json({ ok: true, config: updatedCfg });
  });

  app.delete('/api/admin/assets/:id', (req, res) => {
    const id = req.params.id;
    const store = ensureStore();
    const before = store.customAssets.length;
    store.customAssets = store.customAssets.filter((a) => a.id !== id);
    delete store.assetConfigs[id];
    saveStore(store);
    if (store.customAssets.length === before) {
      res.status(400).json({
        error: 'نمادهای سیستمی را می‌توان غیرفعال کرد، اما فقط نمادهای اضافه‌شده قابل حذف هستند.',
      });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/keys/:id', (req, res) => {
    const store = ensureStore();
    const key = store.apiKeys.find((k) => k.id === req.params.id);
    if (!key) {
      res.status(404).json({ error: 'کلید یافت نشد' });
      return;
    }
    if (typeof req.body?.active === 'boolean') {
      key.active = req.body.active;
    }
    saveStore(store);
    res.json({ key });
  });

  app.patch('/api/admin/orders/:invoiceId', (req, res) => {
    const store = ensureStore();
    const order = store.orders.find((o) => o.invoiceId === req.params.invoiceId);
    if (!order) {
      res.status(404).json({ error: 'سفارش یافت نشد' });
      return;
    }
    const rawStatus = String(req.body?.status || '');
    const nextStatus: CheckoutOrder['status'] =
      rawStatus === 'cancelled'
        ? 'cancelled'
        : rawStatus === 'pending'
          ? 'pending'
          : 'activated';
    order.status = nextStatus;
    if (nextStatus === 'activated') {
      order.activatedAt = new Date().toISOString();
    }
    saveStore(store);
    res.json({ order });
  });

  app.patch('/api/admin/plans', (req, res) => {
    const store = ensureStore();
    const curr = store.subscriptionConfig;
    const validNum = (raw: unknown, min: number, max: number, fallback: number) => {
      const n = Number(raw);
      return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : fallback;
    };
    const rawHandle =
      typeof req.body?.ownerTelegramHandle === 'string'
        ? req.body.ownerTelegramHandle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '')
        : '';

    store.subscriptionConfig = {
      proMonthlyToman: validNum(req.body?.proMonthlyToman, 10000, 50000000, curr.proMonthlyToman),
      proAnnualMonthlyToman: validNum(
        req.body?.proAnnualMonthlyToman,
        10000,
        50000000,
        curr.proAnnualMonthlyToman
      ),
      businessMonthlyToman: validNum(
        req.body?.businessMonthlyToman,
        10000,
        100000000,
        curr.businessMonthlyToman
      ),
      businessAnnualMonthlyToman: validNum(
        req.body?.businessAnnualMonthlyToman,
        10000,
        100000000,
        curr.businessAnnualMonthlyToman
      ),
      freeWatchlistLimit: validNum(req.body?.freeWatchlistLimit, 1, 30, curr.freeWatchlistLimit),
      freeAlertsLimit: validNum(req.body?.freeAlertsLimit, 1, 20, curr.freeAlertsLimit),
      sendInvoiceEmail:
        typeof req.body?.sendInvoiceEmail === 'boolean'
          ? req.body.sendInvoiceEmail
          : curr.sendInvoiceEmail,
      ownerTelegramHandle: rawHandle || curr.ownerTelegramHandle || 'Named_kian',
    };
    saveStore(store);
    res.json({ ok: true, subscriptionConfig: store.subscriptionConfig });
  });

  // Helpers for Storefront Rate Pages, Sponsors, and White-Label Bot Requests
  function sanitizeHttpUrl(raw: unknown): string {
    const s = String(raw || '').trim();
    if (!s) return '';
    try {
      const parsed = new URL(s);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 300);
      }
      return '';
    } catch {
      return '';
    }
  }

  function sanitizeHexColor(raw: unknown): string {
    const s = String(raw || '').trim();
    return /^#[0-9A-Fa-f]{6}$/.test(s) ? s : '#D4A853';
  }

  function buildStoreSlug(rawSlug: unknown, shopName: string): string {
    const candidate = String(rawSlug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (candidate.length >= 3) return candidate.slice(0, 42);
    const asciiFromName = shopName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (asciiFromName.length >= 3) {
      return `${asciiFromName.slice(0, 24)}-${crypto.randomInt(100, 999)}`;
    }
    return `shop-${crypto.randomInt(1000, 9999)}`;
  }

  // 1. Dedicated Store Rate Pages (صفحه قیمت اختصاصی فروشگاه‌ها)
  app.get('/api/stores/:slug', async (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const store = ensureStore();
    const page = store.storefronts.find((s) => s.slug === slug && s.active);
    if (!page) {
      res.status(404).json({ error: 'صفحه قیمت فروشگاه یافت نشد یا غیرفعال است.' });
      return;
    }
    try {
      const cache = await getUpstreamCached(false);
      const snapshot = mergeAdminWithLive(cache, false);
      const wanted = new Set(page.assetIds);
      const selectedAssets = snapshot.assets.filter((a) => wanted.has(a.id));
      res.json({
        store: page,
        assets: selectedAssets.length > 0 ? selectedAssets : snapshot.assets.slice(0, 6),
        lastSync: snapshot.lastSync,
        upstreamStatus: snapshot.upstreamStatus,
      });
    } catch {
      res.status(500).json({ error: 'خطا در دریافت نرخ‌های صفحه فروشگاه' });
    }
  });

  app.post('/api/stores', (req, res) => {
    const shopName = String(req.body?.shopName || '').trim().slice(0, 80);
    const shopTagline = String(req.body?.shopTagline || '').trim().slice(0, 120);
    const cityOrAddress = String(req.body?.cityOrAddress || '').trim().slice(0, 140);
    const phone = String(req.body?.phone || '').trim().slice(0, 40);
    const telegramHandle = String(req.body?.telegramHandle || '')
      .trim()
      .replace(/^@+/, '')
      .slice(0, 50);
    const brandColor = sanitizeHexColor(req.body?.brandColor);
    const logoUrl = sanitizeHttpUrl(req.body?.logoUrl);
    const rawIds = Array.isArray(req.body?.assetIds) ? req.body.assetIds : [];
    const assetIds = rawIds
      .map((id: unknown) => String(id).trim())
      .filter(Boolean)
      .slice(0, 12);

    if (shopName.length < 2 || (!phone && !telegramHandle)) {
      res.status(400).json({
        error: 'نام فروشگاه و حداقل یک راه ارتباطی (تلفن یا شناسه تلگرام) الزامی است.',
      });
      return;
    }

    const store = ensureStore();
    let slug = buildStoreSlug(req.body?.slug, shopName);
    if (store.storefronts.some((s) => s.slug === slug)) {
      slug = `${slug}-${crypto.randomInt(100, 999)}`;
    }

    const created: StorefrontRatePage = {
      id: `st-${Date.now()}`,
      slug,
      shopName,
      shopTagline: shopTagline || 'تابلوی نرخ لحظه‌ای معتبر',
      cityOrAddress,
      phone,
      telegramHandle,
      brandColor,
      logoUrl,
      assetIds: assetIds.length > 0 ? assetIds : ['gold-18k', 'coin-emami', 'coin-half', 'usd-irr', 'usdt-irr'],
      active: true,
      createdAt: new Date().toISOString(),
    };

    store.storefronts.unshift(created);
    saveStore(store);

    const shareUrl = `${getPublicSiteUrl(req).replace(/\/+$/, '')}/?store=${encodeURIComponent(slug)}`;
    res.json({ store: created, shareUrl });
  });

  app.patch('/api/admin/stores/:id', (req, res) => {
    const store = ensureStore();
    const target = store.storefronts.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'صفحه فروشگاه یافت نشد' });
      return;
    }
    if (typeof req.body?.active === 'boolean') {
      target.active = req.body.active;
    }
    saveStore(store);
    res.json({ store: target });
  });

  app.delete('/api/admin/stores/:id', (req, res) => {
    const store = ensureStore();
    const before = store.storefronts.length;
    store.storefronts = store.storefronts.filter((s) => s.id !== req.params.id);
    if (store.storefronts.length === before) {
      res.status(404).json({ error: 'صفحه فروشگاه یافت نشد' });
      return;
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // 2. Sponsored Partner Showcase (تبلیغ و معرفی حمایت‌شده)
  app.get('/api/sponsors', (_req, res) => {
    const store = ensureStore();
    res.json({ sponsors: store.sponsors.filter((sp) => sp.active) });
  });

  app.post('/api/admin/sponsors', (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 80);
    const category = String(req.body?.category || 'طلافروشی / صرافی همکار').trim().slice(0, 50);
    const description = String(req.body?.description || '').trim().slice(0, 180);
    const targetUrl = sanitizeHttpUrl(req.body?.targetUrl);

    if (!title || !description || !targetUrl) {
      res.status(400).json({ error: 'عنوان، توضیح کوتاه و لینک معتبر (https) برای معرفی همکار الزامی است.' });
      return;
    }

    const store = ensureStore();
    const partner: SponsoredPartner = {
      id: `sp-${Date.now()}`,
      title,
      badgeLabel: 'حمایت‌شده',
      category,
      description,
      targetUrl,
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.sponsors.unshift(partner);
    saveStore(store);
    res.json({ sponsor: partner });
  });

  app.patch('/api/admin/sponsors/:id', (req, res) => {
    const store = ensureStore();
    const target = store.sponsors.find((sp) => sp.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'جایگاه حمایت‌شده یافت نشد' });
      return;
    }
    if (typeof req.body?.active === 'boolean') {
      target.active = req.body.active;
    }
    saveStore(store);
    res.json({ sponsor: target });
  });

  app.delete('/api/admin/sponsors/:id', (req, res) => {
    const store = ensureStore();
    store.sponsors = store.sponsors.filter((sp) => sp.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // 3. Branded Telegram Bot Setup Service Requests
  app.post('/api/services/bot-request', (req, res) => {
    const businessName = String(req.body?.businessName || '').trim().slice(0, 80);
    const botBrandTitle = String(req.body?.botBrandTitle || '').trim().slice(0, 80);
    const focusRaw = String(req.body?.marketFocus || 'all');
    const marketFocus: 'gold' | 'fx' | 'all' =
      focusRaw === 'gold' || focusRaw === 'fx' ? focusRaw : 'all';
    const dailyDigestHour = String(req.body?.dailyDigestHour || '۱۰:۰۰').trim().slice(0, 20);
    const contact = String(req.body?.contact || '').trim().slice(0, 120);

    if (businessName.length < 2 || botBrandTitle.length < 2 || contact.length < 4) {
      res.status(400).json({ error: 'نام کسب‌وکار، عنوان برند ربات و راه تماس معتبر الزامی است.' });
      return;
    }

    const store = ensureStore();
    const reqItem: BotServiceRequest = {
      id: `botreq-${Date.now()}`,
      businessName,
      botBrandTitle,
      marketFocus,
      dailyDigestHour,
      contact,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.botRequests.unshift(reqItem);
    saveStore(store);
    res.json({ request: reqItem });
  });

  app.patch('/api/admin/bot-requests/:id', (req, res) => {
    const store = ensureStore();
    const target = store.botRequests.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'درخواست ربات یافت نشد' });
      return;
    }
    target.status = req.body?.status === 'active' ? 'active' : 'pending';
    saveStore(store);
    res.json({ request: target });
  });

  app.delete('/api/admin/bot-requests/:id', (req, res) => {
    const store = ensureStore();
    store.botRequests = store.botRequests.filter((r) => r.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // 4. Site-Wide CMS Text Content Management
  app.get('/api/cms', (_req, res) => {
    const store = ensureStore();
    res.json({ content: store.cmsContent });
  });

  app.patch('/api/admin/cms', (req, res) => {
    const updates = req.body?.updates;
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      res.status(400).json({ error: 'ساختار تغییرات متنی معتبر نیست.' });
      return;
    }
    const store = ensureStore();
    const next = { ...store.cmsContent };
    for (const [rawKey, rawVal] of Object.entries(updates as Record<string, unknown>)) {
      const key = String(rawKey).trim().slice(0, 80);
      if (!/^[a-zA-Z0-9._-]+$/.test(key)) continue;
      if (rawVal === null || rawVal === '') {
        delete next[key];
      } else {
        next[key] = String(rawVal).trim().slice(0, 1200);
      }
    }
    store.cmsContent = next;
    saveStore(store);
    res.json({ ok: true, content: store.cmsContent });
  });

  app.delete('/api/admin/cms', (req, res) => {
    const key = typeof req.query.key === 'string' ? req.query.key.trim() : '';
    const store = ensureStore();
    if (key) {
      delete store.cmsContent[key];
    } else {
      store.cmsContent = {};
    }
    saveStore(store);
    res.json({ ok: true, content: store.cmsContent });
  });

  // Server-side Gemini AI Market Analyst (Gold & FX)
  const analystCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();

  app.post('/api/analyst/summary', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'کلید Gemini API در تنظیمات سرور پیکربندی نشده است.',
      });
      return;
    }

    const focusRaw = String(req.body?.focus || 'all');
    const focus = focusRaw === 'gold' || focusRaw === 'fx' ? focusRaw : 'all';
    const force = req.body?.force === true;

    const cached = analystCache.get(focus);
    if (!force && cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const cache = await getUpstreamCached(false);
      const snapshot = mergeAdminWithLive(cache, false);
      const relevantAssets = snapshot.assets.filter(
        (a) => a.market === 'gold' || a.market === 'fx' || a.id === 'usdt-irr' || a.id === 'xau-usd'
      );

      const marketDataText = relevantAssets
        .map(
          (a) =>
            `${a.nameFa} (${a.symbol}): قیمت ${a.price} ${a.unit} | تغییر ۲۴س: ${a.change24h}% | منبع: ${a.sourceLabel}${
              a.intrinsicValue ? ` | ارزش ذاتی: ${a.intrinsicValue}` : ''
            }`
        )
        .join('\n');

      const focusInstruction =
        focus === 'gold'
          ? 'تمرکز اصلی تحلیل بر روند طلای ۱۸ عیار، سکه امامی، میزان حباب سکه و انس جهانی طلا باشد.'
          : focus === 'fx'
            ? 'تمرکز اصلی تحلیل بر روند دلار آزاد، یورو، درهم، شکاف تتر با دلار و همبستگی نرخ‌های ارزی باشد.'
            : 'تحلیل جامع و متوازن از هر دو بازار طلا/سکه و ارز/تتر ارائه شود.';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `داده‌های زنده لحظه‌ای بازار طلا و ارز ایران و جهان در این لحظه (${snapshot.lastSync}):
شاخص‌های کلیدی خلاصه:
- دلار آزاد: ${snapshot.summary.usdToman} تومان
- تتر (USDT): ${snapshot.summary.usdtToman} تومان (اختلاف تتر با دلار: ${snapshot.summary.usdtUsdSpreadPercent}%)
- طلای ۱۸ عیار: ${snapshot.summary.gold18kToman} تومان
- سکه امامی: ${snapshot.summary.emamiCoinToman} تومان (درصد حباب واقعی سکه: ${snapshot.summary.emamiBubblePercent}%)

فهرست نمادها:
${marketDataText}

دستورالعمل تمرکز: ${focusInstruction}
لطفاً بر اساس دقیقاً همین اعداد زنده، خلاصه تحلیلی دقیق، حرفه‌ای و بی‌طرفانه به زبان فارسی بنویس.`;

      const attempts = [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
        { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
      ];

      let responseText = '';
      let lastErr: unknown;
      for (let i = 0; i < attempts.length; i++) {
        const { model, thinkingLevel } = attempts[i];
        try {
          const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel },
              systemInstruction:
                'تو تحلیل‌گر ارشد داده‌های مالی پایانه NEXORA هستی. خروجی باید کاملاً دقیق، مبتنی بر اعداد واقعی داده‌شده، به فارسی روان و حرفه‌ای باشد. نکسورا فقط نرخ‌ها را نمایش می‌دهد و خرید و فروش انجام نمی‌دهد؛ بنابراین هرگز سیگنال خرید/فروش قطعی صادر نکن و فقط روند، حباب و همبستگی‌ها را تحلیل کن.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  headline: {
                    type: Type.STRING,
                    description: 'یک تیتر کوتاه و حرفه‌ای از وضعیت فعلی بازار طلا و ارز (حداکثر ۱۲ کلمه)',
                  },
                  marketRegime: {
                    type: Type.STRING,
                    description: 'وضعیت کلی کوتاه مثل: نوسانی متعادل، فشار اصلاحی، یا رشد ملایم',
                  },
                  goldOutlook: {
                    type: Type.STRING,
                    description: 'تحلیل ۲ تا ۳ جمله‌ای وضعیت طلای ۱۸ عیار، سکه امامی، حباب واقعی و انس جهانی',
                  },
                  fxOutlook: {
                    type: Type.STRING,
                    description: 'تحلیل ۲ تا ۳ جمله‌ای وضعیت دلار آزاد، درهم، یورو و اختلاف تتر با دلار',
                  },
                  keyDrivers: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'دقیقاً ۳ نکته کلیدی کوتاه درباره محرک‌های فعلی بازار',
                  },
                  riskNote: {
                    type: Type.STRING,
                    description: 'یک جمله کوتاه یادداشت شفافیت و مدیریت ریسک (صرفاً تحلیلی)',
                  },
                },
                required: ['headline', 'marketRegime', 'goldOutlook', 'fxOutlook', 'keyDrivers', 'riskNote'],
              },
            },
          });
          responseText = (response.text ?? '{}').trim();
          lastErr = undefined;
          break;
        } catch (err) {
          lastErr = err;
          const status = (err as { status?: number })?.status;
          const retryable = status === 503 || status === 429 || status === 500;
          if (!retryable || i === attempts.length - 1) break;
          await new Promise((r) => setTimeout(r, 700));
        }
      }

      if (lastErr) {
        throw lastErr;
      }

      const parsed = JSON.parse(responseText || '{}') as Record<string, unknown>;
      const payload = {
        ...parsed,
        generatedAt: new Date().toISOString(),
        focus,
      };

      analystCache.set(focus, {
        expiresAt: Date.now() + 90_000,
        payload,
      });

      res.json(payload);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const message = err instanceof Error ? err.message : 'خطای نامشخص';
      console.error('Gemini analyst error:', message);
      if (status === 503 || status === 429) {
        res.status(status).json({
          error: 'سرور تحلیل هوشمند موقتاً پرترافیک است. لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
        });
        return;
      }
      res.status(502).json({
        error: 'تولید تحلیل هوشمند در این لحظه با خطا مواجه شد. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
      });
    }
  });

  // Telegram Bot Helpers & Endpoints (rate monitoring & signal alerts only)
  function getPublicSiteUrl(req?: express.Request): string {
    const appUrl = (process.env.APP_URL || '').trim();
    if (appUrl && appUrl !== 'MY_APP_URL') {
      return appUrl.replace(/\/+$/, '');
    }
    if (req) {
      const proto =
        (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
      const host = req.get('host') || `localhost:${PORT}`;
      return `${proto}://${host}`;
    }
    return `http://localhost:${PORT}`;
  }

  function resolveWebhookEndpoint(req: express.Request): string {
    return `${getPublicSiteUrl(req)}/api/telegram/webhook`;
  }

  async function callTelegramApi<T>(
    token: string,
    method: string,
    body?: Record<string, unknown>
  ): Promise<{ ok: boolean; result?: T; description?: string; latencyMs: number; statusCode: number }> {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: body ? 'POST' : 'GET',
        signal: controller.signal,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const latencyMs = Date.now() - started;
      const json = (await res.json()) as { ok?: boolean; result?: T; description?: string };
      return {
        ok: Boolean(res.ok && json.ok),
        result: json.result,
        description: json.description,
        latencyMs,
        statusCode: res.status,
      };
    } catch (err) {
      return {
        ok: false,
        description: err instanceof Error ? err.message : 'Telegram network error',
        latencyMs: Date.now() - started,
        statusCode: 502,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  function recordTelegramDispatch(entry: TelegramDispatchLog): void {
    const store = ensureStore();
    store.telegramDispatches = [entry, ...store.telegramDispatches].slice(0, 15);
    saveStore(store);
  }

  async function buildTelegramMarketBrief(
    includeSiteCta = true,
    siteBaseUrl?: string,
    segment: 'all' | 'gold' | 'usd' | 'crypto' = 'all'
  ): Promise<{ text: string; summaryLine: string }> {
    const cache = await getUpstreamCached(false);
    const snapshot = mergeAdminWithLive(cache, false);
    const s = snapshot.summary;
    const btc = snapshot.assets.find((a) => a.id === 'btc-usd');
    const eth = snapshot.assets.find((a) => a.id === 'eth-usd');
    const eur = snapshot.assets.find((a) => a.id === 'eur-irr');
    const aed = snapshot.assets.find((a) => a.id === 'aed-irr');
    const ons = snapshot.assets.find((a) => a.id === 'xau-usd');
    const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

    const now = new Date();
    const faTime = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
    }).format(now);
    const faDate = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      month: 'long',
      day: 'numeric',
    }).format(now);

    const spreadStr = `${s.usdtUsdSpreadPercent >= 0 ? '+' : ''}${s.usdtUsdSpreadPercent}%`;
    const bubbleStr = `${s.emamiBubblePercent >= 0 ? '+' : ''}${s.emamiBubblePercent}%`;

    const blocks: string[] = [
      `📊 <b>گزارش لحظه‌ای پایانه NEXORA</b>\n🕒 ${faTime}  ·  ${faDate}`,
      '━━━━━━━━━━━━━━━━━━',
    ];

    if (segment === 'all' || segment === 'usd') {
      blocks.push(`💵 <b>دلار آزاد تهران</b>\n<code>${fmt(s.usdToman)}</code> تومان`);
      blocks.push(
        `💠 <b>تتر (USDT)</b>\n<code>${fmt(s.usdtToman)}</code> تومان  (اسپرد: ${spreadStr})`
      );
      if (segment === 'usd' && eur) {
        blocks.push(`💶 <b>یورو آزاد</b>\n<code>${fmt(eur.price)}</code> تومان`);
      }
      if (segment === 'usd' && aed) {
        blocks.push(`🇦🇪 <b>درهم امارات</b>\n<code>${fmt(aed.price)}</code> تومان`);
      }
    }

    if (segment === 'all' || segment === 'gold') {
      blocks.push(`🟡 <b>طلای ۱۸ عیار (گرم)</b>\n<code>${fmt(s.gold18kToman)}</code> تومان`);
      blocks.push(
        `🪙 <b>سکه امامی</b>\n<code>${fmt(s.emamiCoinToman)}</code> تومان  (حباب واقعی: ${bubbleStr})`
      );
      if (ons) {
        blocks.push(`🌍 <b>انس جهانی طلا</b>\n<code>$${ons.price.toLocaleString('en-US')}</code>`);
      }
    }

    if (segment === 'all' || segment === 'crypto') {
      if (btc) {
        const btcSign = btc.change24h >= 0 ? '+' : '';
        blocks.push(
          `₿ <b>بیت‌کوین (BTC)</b>\n<code>$${btc.price.toLocaleString('en-US')}</code>  (${btcSign}${btc.change24h}%)`
        );
      }
      if (segment === 'crypto' && eth) {
        const ethSign = eth.change24h >= 0 ? '+' : '';
        blocks.push(
          `Ξ <b>اتریوم (ETH)</b>\n<code>$${eth.price.toLocaleString('en-US')}</code>  (${ethSign}${eth.change24h}%)`
        );
      }
    }

    blocks.push('━━━━━━━━━━━━━━━━━━');

    const base = (siteBaseUrl || getPublicSiteUrl()).replace(/\/+$/, '');
    if (includeSiteCta && !base.includes('localhost')) {
      blocks.push(
        `📈 <a href="${base}/#/terminal">نمودار و تحلیل هوشمند</a>  ·  🧮 <a href="${base}/#/analytics">محاسبه حباب سکه</a>`
      );
    }
    blocks.push('<i>نکسورا · مرجع پایش نرخ و تحلیل داده (بدون انجام معامله)</i>');

    return {
      text: blocks.join('\n\n'),
      summaryLine: `دلار ${fmt(s.usdToman)} ت · سکه ${fmt(s.emamiCoinToman)} ت (حباب ${s.emamiBubblePercent}%)`,
    };
  }

  // Scheduled Background Broadcaster (runs every 60s when enabled by Admin)
  let schedulerInFlight = false;
  setInterval(async () => {
    if (schedulerInFlight) return;
    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!token) return;

    const store = ensureStore();
    const auto = store.telegramAutomation;
    if (!auto.autoBroadcastEnabled) return;

    const targetChat = auto.targetChatId.trim() || (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
    if (!targetChat) return;

    const lastTs = auto.lastAutoBroadcastAt ? Date.parse(auto.lastAutoBroadcastAt) : 0;
    const intervalMs = Math.max(15, auto.intervalMinutes) * 60_000;
    if (lastTs > 0 && Date.now() - lastTs < intervalMs) return;

    schedulerInFlight = true;
    try {
      const brief = await buildTelegramMarketBrief(auto.includeSiteCta);
      const sendRes = await callTelegramApi(token, 'sendMessage', {
        chat_id: targetChat,
        text: brief.text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });

      const refreshedStore = ensureStore();
      refreshedStore.telegramAutomation.lastAutoBroadcastAt = new Date().toISOString();
      refreshedStore.telegramDispatches = [
        {
          id: `tg-sched-${Date.now()}`,
          targetChatId: targetChat,
          kind: 'scheduled_brief' as const,
          status: (sendRes.ok ? 'sent' : 'failed') as 'sent' | 'failed',
          summary: brief.summaryLine,
          sentAt: new Date().toISOString(),
          errorMessage: sendRes.ok ? undefined : sendRes.description || 'Telegram API error',
        },
        ...refreshedStore.telegramDispatches,
      ].slice(0, 15);
      saveStore(refreshedStore);
    } catch {
      // Ignore transient scheduler errors
    } finally {
      schedulerInFlight = false;
    }
  }, 60_000);

  app.get('/api/admin/telegram/status', async (req, res) => {
    const store = ensureStore();
    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const defaultChatConfigured = Boolean((process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim());
    const webhookEndpoint = resolveWebhookEndpoint(req);
    const checkedAt = new Date().toISOString();

    if (!token) {
      const payload: TelegramStatusResponse = {
        configured: false,
        defaultChatConfigured,
        webhookEndpoint,
        checkedAt,
        latencyMs: null,
        bot: null,
        webhook: null,
        error: null,
        recentDispatches: store.telegramDispatches,
        automation: store.telegramAutomation,
      };
      res.json(payload);
      return;
    }

    const [meRes, hookRes] = await Promise.all([
      callTelegramApi<{
        id: number;
        username?: string;
        first_name?: string;
        can_join_groups?: boolean;
        can_read_all_group_messages?: boolean;
      }>(token, 'getMe'),
      callTelegramApi<{
        url?: string;
        has_custom_certificate?: boolean;
        pending_update_count?: number;
        last_error_date?: number;
        last_error_message?: string;
        max_connections?: number;
      }>(token, 'getWebhookInfo'),
    ]);

    const payload: TelegramStatusResponse = {
      configured: true,
      defaultChatConfigured,
      webhookEndpoint,
      checkedAt,
      latencyMs: meRes.latencyMs,
      bot: meRes.ok && meRes.result
        ? {
            id: meRes.result.id,
            username: meRes.result.username || 'nexora_bot',
            firstName: meRes.result.first_name || 'NEXORA',
            canJoinGroups: Boolean(meRes.result.can_join_groups),
            canReadAllGroupMessages: Boolean(meRes.result.can_read_all_group_messages),
          }
        : null,
      webhook: hookRes.ok && hookRes.result
        ? {
            url: hookRes.result.url || '',
            hasCustomCertificate: Boolean(hookRes.result.has_custom_certificate),
            pendingUpdateCount: hookRes.result.pending_update_count ?? 0,
            lastErrorDate: hookRes.result.last_error_date ?? null,
            lastErrorMessage: hookRes.result.last_error_message ?? null,
            maxConnections: hookRes.result.max_connections ?? null,
          }
        : null,
      error: !meRes.ok
        ? `خطای اتصال به ربات تلگرام: ${meRes.description || 'توکن نامعتبر یا عدم دسترسی'}`
        : !hookRes.ok
          ? `خطا در بررسی وب‌هوک: ${hookRes.description || 'نامشخص'}`
          : null,
      recentDispatches: store.telegramDispatches,
      automation: store.telegramAutomation,
    };

    res.json(payload);
  });

  app.patch('/api/admin/telegram/automation', (req, res) => {
    const store = ensureStore();
    const current = store.telegramAutomation;
    const rawInterval = Number(req.body?.intervalMinutes ?? current.intervalMinutes);
    const intervalMinutes = [15, 30, 60, 180, 360].includes(rawInterval) ? rawInterval : 60;

    store.telegramAutomation = {
      autoBroadcastEnabled:
        typeof req.body?.autoBroadcastEnabled === 'boolean'
          ? req.body.autoBroadcastEnabled
          : current.autoBroadcastEnabled,
      intervalMinutes,
      targetChatId:
        req.body?.targetChatId !== undefined
          ? String(req.body.targetChatId).trim().slice(0, 64)
          : current.targetChatId,
      includeSiteCta:
        typeof req.body?.includeSiteCta === 'boolean'
          ? req.body.includeSiteCta
          : current.includeSiteCta,
      lastAutoBroadcastAt: current.lastAutoBroadcastAt,
    };
    saveStore(store);
    res.json({ ok: true, automation: store.telegramAutomation });
  });

  app.post('/api/admin/telegram/webhook', async (req, res) => {
    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!token) {
      res.status(503).json({
        error: 'توکن ربات تلگرام (TELEGRAM_BOT_TOKEN) در تنظیمات Secrets سرور ثبت نشده است.',
      });
      return;
    }

    const webhookEndpoint = resolveWebhookEndpoint(req);
    const secretToken = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    const hookBody: Record<string, unknown> = {
      url: webhookEndpoint,
      allowed_updates: ['message'],
    };
    if (secretToken) {
      hookBody.secret_token = secretToken;
    }

    const result = await callTelegramApi<boolean>(token, 'setWebhook', hookBody);
    if (!result.ok) {
      res.status(result.statusCode >= 400 ? result.statusCode : 502).json({
        error: `ثبت وب‌هوک ناموفق بود: ${result.description || 'خطای تلگرام'}`,
      });
      return;
    }

    res.json({ ok: true, webhookEndpoint, latencyMs: result.latencyMs });
  });

  app.post('/api/admin/telegram/test', async (req, res) => {
    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!token) {
      res.status(503).json({
        error: 'توکن ربات تلگرام (TELEGRAM_BOT_TOKEN) در تنظیمات Secrets سرور ثبت نشده است.',
      });
      return;
    }

    const store = ensureStore();
    const rawChat = String(req.body?.chatId || '').trim();
    const targetChatId =
      rawChat ||
      store.telegramAutomation.targetChatId.trim() ||
      (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();

    if (!targetChatId) {
      res.status(400).json({
        error: 'لطفاً شناسه چت یا @کانال مقصد را وارد کنید یا TELEGRAM_ADMIN_CHAT_ID را در Secrets تنظیم کنید.',
      });
      return;
    }

    try {
      const brief = await buildTelegramMarketBrief(
        store.telegramAutomation.includeSiteCta,
        getPublicSiteUrl(req)
      );
      const sendRes = await callTelegramApi<{ message_id: number }>(token, 'sendMessage', {
        chat_id: targetChatId,
        text: brief.text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });

      const entry: TelegramDispatchLog = {
        id: `tg-${Date.now()}`,
        targetChatId,
        kind: 'test_brief',
        status: sendRes.ok ? 'sent' : 'failed',
        summary: brief.summaryLine,
        sentAt: new Date().toISOString(),
        errorMessage: sendRes.ok ? undefined : sendRes.description || 'Telegram API error',
      };
      recordTelegramDispatch(entry);

      if (!sendRes.ok) {
        res.status(502).json({
          error: `ارسال پیام آزمایشی ناموفق بود: ${sendRes.description || 'خطای تلگرام'}`,
          dispatch: entry,
        });
        return;
      }

      res.json({
        ok: true,
        latencyMs: sendRes.latencyMs,
        messageId: sendRes.result?.message_id,
        dispatch: entry,
      });
    } catch {
      res.status(500).json({ error: 'خطا در آماده‌سازی داده زنده برای ارسال آزمایشی تلگرام.' });
    }
  });

  // Real User Price-Alert Dispatch to Telegram (with 60s server deduplication cooldown)
  const alertCooldownMap = new Map<string, number>();
  app.post('/api/alerts/dispatch-telegram', async (req, res) => {
    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!token) {
      res.status(503).json({
        error: 'سرویس ربات تلگرام روی سرور فعال نیست.',
      });
      return;
    }

    const assetName = String(req.body?.nameFa || '').trim().slice(0, 80);
    const assetSymbol = String(req.body?.symbol || '').trim().slice(0, 32);
    const condition = req.body?.condition === 'below' ? 'کاهش به زیر' : 'صعود به بالای';
    const targetPrice = Number(req.body?.targetPrice || 0);
    const currentPrice = Number(req.body?.currentPrice || 0);
    const unit = String(req.body?.unit || 'تومان').trim().slice(0, 20);
    const rawChat = String(req.body?.telegramChatId || '').trim().slice(0, 64);
    const targetChatId = rawChat || (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();

    if (!targetChatId || !assetName || !Number.isFinite(targetPrice) || targetPrice <= 0) {
      res.status(400).json({ error: 'اطلاعات هشدار یا شناسه تلگرام ناقص است.' });
      return;
    }

    const dedupeKey = `${targetChatId}:${assetSymbol}:${Math.round(targetPrice)}`;
    const lastSent = alertCooldownMap.get(dedupeKey) ?? 0;
    if (Date.now() - lastSent < 60_000) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
    alertCooldownMap.set(dedupeKey, Date.now());

    const fmt = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toString());
    const siteBase = getPublicSiteUrl(req);
    const lines = [
      `🔔 <b>هشدار قیمتی نکسورا فعال شد</b>`,
      '',
      `📌 <b>${assetName}</b> (${assetSymbol})`,
      `شرط ثبت‌شده: ${condition} <code>${fmt(targetPrice)}</code> ${unit}`,
      `نرخ فعلی بازار: <code>${fmt(currentPrice)}</code> ${unit}`,
      '',
      !siteBase.includes('localhost')
        ? `📊 <a href="${siteBase}/#/terminal">مشاهده نمودار زنده در NEXORA</a>`
        : '',
      '<i>مرجع پایش نرخ و تحلیل داده · بدون انجام معامله</i>',
    ].filter((l, idx) => l !== '' || idx === 1 || idx === 5);

    const sendRes = await callTelegramApi<{ message_id: number }>(token, 'sendMessage', {
      chat_id: targetChatId,
      text: lines.join('\n'),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    });

    recordTelegramDispatch({
      id: `tg-al-${Date.now()}`,
      targetChatId,
      kind: 'user_alert',
      status: sendRes.ok ? 'sent' : 'failed',
      summary: `هشدار ${assetName} (${fmt(currentPrice)})`,
      sentAt: new Date().toISOString(),
      errorMessage: sendRes.ok ? undefined : sendRes.description,
    });

    if (!sendRes.ok) {
      res.status(502).json({
        error: sendRes.description || 'ارسال پیام هشدار به تلگرام ناموفق بود.',
      });
      return;
    }

    res.json({ ok: true, messageId: sendRes.result?.message_id });
  });

  app.post('/api/telegram/webhook', async (req, res) => {
    const secret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    if (secret) {
      const incomingSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
      if (incomingSecret !== secret) {
        res.status(401).json({ error: 'Unauthorized webhook secret' });
        return;
      }
    }

    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const msg = req.body?.message;
    const chatId = msg?.chat?.id;
    const text = String(msg?.text || '').trim();

    if (token && chatId && text) {
      const cmd = text.split(/\s+/)[0].toLowerCase().split('@')[0];
      const siteBase = getPublicSiteUrl(req);
      try {
        if (cmd === '/id') {
          await callTelegramApi(token, 'sendMessage', {
            chat_id: chatId,
            text: `🆔 <b>شناسه تلگرام شما برای دریافت هشدار قیمتی:</b>\n\n<code>${chatId}</code>\n\nاین عدد را در بخش <b>تحلیل و پورتفو ← هشدارهای قیمتی</b> سایت نکسورا ثبت کنید.`,
            parse_mode: 'HTML',
          });
        } else if (cmd === '/start' || cmd === '/help') {
          const brief = await buildTelegramMarketBrief(true, siteBase, 'all');
          const intro =
            `👋 <b>به ربات رسمی پایانه مالی NEXORA خوش آمدید</b>\n\n` +
            `دستورات سریع:\n` +
            `• /price — گزارش کامل بازارها\n` +
            `• /gold — نرخ طلای ۱۸ عیار، سکه و حباب\n` +
            `• /usd — نرخ دلار، یورو، درهم و تتر\n` +
            `• /crypto — نرخ رمزارزهای شاخص\n` +
            `• /id — دریافت شناسه شما برای هشدار قیمتی\n\n` +
            `━━━━━━━━━━━━━━━━━━\n\n`;
          const sendRes = await callTelegramApi(token, 'sendMessage', {
            chat_id: chatId,
            text: intro + brief.text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          });
          recordTelegramDispatch({
            id: `tg-wh-${Date.now()}`,
            targetChatId: String(chatId),
            kind: 'webhook_reply',
            status: sendRes.ok ? 'sent' : 'failed',
            summary: `${cmd}: ${brief.summaryLine}`,
            sentAt: new Date().toISOString(),
            errorMessage: sendRes.ok ? undefined : sendRes.description,
          });
        } else if (cmd === '/price' || cmd === '/rates' || cmd === '/bubble' || cmd === '/gold' || cmd === '/usd' || cmd === '/crypto') {
          const segment =
            cmd === '/gold' || cmd === '/bubble'
              ? 'gold'
              : cmd === '/usd'
                ? 'usd'
                : cmd === '/crypto'
                  ? 'crypto'
                  : 'all';
          const brief = await buildTelegramMarketBrief(true, siteBase, segment);
          const sendRes = await callTelegramApi(token, 'sendMessage', {
            chat_id: chatId,
            text: brief.text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          });
          recordTelegramDispatch({
            id: `tg-wh-${Date.now()}`,
            targetChatId: String(chatId),
            kind: 'webhook_reply',
            status: sendRes.ok ? 'sent' : 'failed',
            summary: `${cmd}: ${brief.summaryLine}`,
            sentAt: new Date().toISOString(),
            errorMessage: sendRes.ok ? undefined : sendRes.description,
          });
        }
      } catch {
        // Acknowledge Telegram update promptly
      }
    }

    res.json({ ok: true });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // EMAIL NEWSLETTER & WEEKLY GOLD BUBBLE / FX REPORT ENGINE
  // ───────────────────────────────────────────────────────────────────────────
  function normalizeNewsletterEmail(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    if (/[\r\n]/.test(raw)) return null;
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned || cleaned.length > 254) return null;
    const emailRegex = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
    return emailRegex.test(cleaned) ? cleaned : null;
  }

  function maskEmail(email: string): string {
    const parts = email.split('@');
    if (parts.length !== 2) return '***';
    const [local, domain] = parts;
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}***@${domain}`;
  }

  function escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getEmailProviderInfo(): { configured: boolean; providerLabel: string; fromAddress: string } {
    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    const smtpHost = (process.env.SMTP_HOST || '').trim();
    const smtpUser = (process.env.SMTP_USER || '').trim();
    const smtpPass = (process.env.SMTP_PASS || '').trim();
    const customFrom = (process.env.NEWSLETTER_FROM || '').trim();

    if (resendKey) {
      return {
        configured: true,
        providerLabel: 'Resend API',
        fromAddress: customFrom || 'NEXORA <onboarding@resend.dev>',
      };
    }
    if (smtpHost && smtpUser && smtpPass) {
      return {
        configured: true,
        providerLabel: `SMTP (${smtpHost})`,
        fromAddress: customFrom || `NEXORA <${smtpUser}>`,
      };
    }
    return {
      configured: false,
      providerLabel: 'پیش‌نمایش داخلی (در انتظار تنظیم SMTP یا RESEND_API_KEY)',
      fromAddress: customFrom || 'NEXORA <onboarding@resend.dev>',
    };
  }

  let cachedWeeklyAiNote: { expiresAt: number; text: string } | null = null;

  async function buildWeeklyGoldFxReport(siteBaseUrl?: string): Promise<{
    preview: NewsletterWeeklyReportPreview;
    renderEmailForSubscriber: (unsubscribeToken: string) => { html: string; text: string };
  }> {
    const cache = await getUpstreamCached(false);
    const snapshot = mergeAdminWithLive(cache, false);
    const s = snapshot.summary;
    const emami = snapshot.assets.find((a) => a.id === 'coin-emami');
    const ons = snapshot.assets.find((a) => a.id === 'xau-usd');
    const eur = snapshot.assets.find((a) => a.id === 'eur-irr');
    const aed = snapshot.assets.find((a) => a.id === 'aed-irr');

    const emamiIntrinsicToman =
      emami?.intrinsicValue && emami.intrinsicValue > 0
        ? Math.round(emami.intrinsicValue)
        : Math.round(s.emamiCoinToman / (1 + s.emamiBubblePercent / 100));

    const now = new Date();
    const reportDateFa = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(now);

    const metrics: NewsletterReportMetrics = {
      usdToman: Math.round(s.usdToman),
      usdtToman: Math.round(s.usdtToman),
      usdtSpreadPct: s.usdtUsdSpreadPercent,
      gold18kToman: Math.round(s.gold18kToman),
      emamiCoinToman: Math.round(s.emamiCoinToman),
      emamiIntrinsicToman,
      emamiBubblePct: s.emamiBubblePercent,
      onsUsd: ons ? Number(ons.price.toFixed(1)) : 0,
      eurToman: eur ? Math.round(eur.price) : 0,
      aedToman: aed ? Math.round(aed.price) : 0,
      reportDateFa,
      generatedAt: now.toISOString(),
    };

    const bubbleStatus =
      metrics.emamiBubblePct >= 18
        ? 'حباب سکه در محدوده داغ و پرریسک قرار دارد؛ طلای ۱۸ عیار بدون حباب حاشیه امن بالاتری نسبت به سکه دارد.'
        : metrics.emamiBubblePct >= 10
          ? 'حباب سکه در محدوده متعادل تاریخی نوسان می‌کند و تعادل نسبی بین تقاضای سکه و طلای آب‌شده برقرار است.'
          : 'حباب سکه در سطح فشرده و کم‌ریسک قرار گرفته که از منظر ارزندگی ذاتی نسبت به میانگین بلندمدت قابل توجه است.';

    const spreadStatus =
      metrics.usdtSpreadPct >= 2
        ? 'شکاف تتر نسبت به دلار آزاد مثبت و قابل توجه است (نشانه پیش‌خور شدن تقاضای ارزی در بازار رمزارز).'
        : metrics.usdtSpreadPct <= 0
          ? 'تتر بدون اسپرد یا پایین‌تر از دلار کاغذی معامله می‌شود که نشان‌دهنده آرامش کوتاه‌مدت در سمت تقاضای رمزارزی است.'
          : 'اسپرد تتر و دلار آزاد در بازه متعارف روزانه قرار دارد.';

    let analysisNote = `${bubbleStatus} ${spreadStatus}`;
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (geminiKey) {
      if (cachedWeeklyAiNote && cachedWeeklyAiNote.expiresAt > Date.now()) {
        analysisNote = cachedWeeklyAiNote.text;
      } else {
        try {
          const ai = new GoogleGenAI({ apiKey: geminiKey });
          const prompt = `به‌عنوان تحلیلگر ارشد داده‌های بازار در نکسورا، یک جمع‌بندی ۲ جمله‌ای فارسی و کاملاً حرفه‌ای (فقط تحلیلی، بدون هیچ توصیه خرید و فروش) درباره داده‌های هفتگی زیر بنویس:\nدلار آزاد: ${metrics.usdToman} تومان، تتر: ${metrics.usdtToman} تومان (اسپرد ${metrics.usdtSpreadPct}%)، طلای ۱۸ عیار: ${metrics.gold18kToman} تومان، سکه امامی: ${metrics.emamiCoinToman} تومان، حباب واقعی سکه: ${metrics.emamiBubblePct}%، انس جهانی: ${metrics.onsUsd} دلار.`;
          const aiRes = await Promise.race([
            ai.models.generateContent({
              model: 'gemini-3.5-flash-lite',
              contents: prompt,
              config: { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
            }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
          ]);
          const aiText = aiRes?.text?.trim();
          if (aiText && aiText.length > 20 && aiText.length < 700) {
            analysisNote = aiText;
            cachedWeeklyAiNote = { text: aiText, expiresAt: Date.now() + 30 * 60_000 };
          }
        } catch {
          // Keep deterministic live metrics note
        }
      }
    }

    const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
    const bubbleSign = metrics.emamiBubblePct >= 0 ? '+' : '';
    const spreadSign = metrics.usdtSpreadPct >= 0 ? '+' : '';

    const subject = `گزارش هفتگی حباب طلا و نرخ ارز نکسورا · ${reportDateFa}`;
    const headline = `نمای هفتگی حباب سکه (${bubbleSign}${metrics.emamiBubblePct}%) و تراز نرخ ارز`;
    const highlights = [
      `سکه امامی: ${fmt(metrics.emamiCoinToman)} تومان | ارزش ذاتی: ${fmt(metrics.emamiIntrinsicToman)} تومان (حباب ${bubbleSign}${metrics.emamiBubblePct}%)`,
      `طلای ۱۸ عیار: ${fmt(metrics.gold18kToman)} تومان | انس جهانی: $${metrics.onsUsd.toLocaleString('en-US')}`,
      `دلار آزاد: ${fmt(metrics.usdToman)} تومان | تتر: ${fmt(metrics.usdtToman)} تومان (اسپرد ${spreadSign}${metrics.usdtSpreadPct}%)`,
      `یورو آزاد: ${fmt(metrics.eurToman)} تومان | درهم امارات: ${fmt(metrics.aedToman)} تومان`,
    ];

    const preview: NewsletterWeeklyReportPreview = {
      subject,
      headline,
      highlights,
      analysisNote,
      metrics,
    };

    const base = (siteBaseUrl || getPublicSiteUrl()).replace(/\/+$/, '');

    const renderEmailForSubscriber = (unsubscribeToken: string) => {
      const unsubUrl = `${base}/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
      const terminalUrl = `${base}/#/terminal`;
      const analyticsUrl = `${base}/#/analytics`;

      const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background-color:#090B0E;font-family:Tahoma,Arial,sans-serif;color:#F3F4F6;direction:rtl;text-align:right;">
  <div style="max-width:620px;margin:0 auto;background-color:#10141A;border:1px solid #262C36;border-radius:14px;overflow:hidden;">
    <div style="padding:24px 28px;border-bottom:1px solid #262C36;background-color:#0D1117;">
      <div style="font-size:12px;color:#D4A853;font-weight:bold;letter-spacing:1px;">NEXORA WEEKLY BRIEF</div>
      <h1 style="margin:8px 0 4px;font-size:20px;color:#FFFFFF;">${escapeHtml(subject)}</h1>
      <p style="margin:0;font-size:13px;color:#9CA3AF;">گزارش خودکار پایش حباب سکه، طلای ۱۸ عیار و تراز نرخ ارز</p>
    </div>
    <div style="padding:24px 28px;">
      <table width="100%" cellpadding="10" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
        <tr style="border-bottom:1px solid #1F2630;">
          <td style="color:#9CA3AF;">دلار آزاد تهران</td>
          <td style="text-align:left;font-weight:bold;color:#FFFFFF;">${fmt(metrics.usdToman)} تومان</td>
        </tr>
        <tr style="border-bottom:1px solid #1F2630;">
          <td style="color:#9CA3AF;">تتر (USDT) و اسپرد دلاری</td>
          <td style="text-align:left;font-weight:bold;color:#FFFFFF;">${fmt(metrics.usdtToman)} تومان (${spreadSign}${metrics.usdtSpreadPct}%)</td>
        </tr>
        <tr style="border-bottom:1px solid #1F2630;">
          <td style="color:#9CA3AF;">طلای ۱۸ عیار (هر گرم)</td>
          <td style="text-align:left;font-weight:bold;color:#D4A853;">${fmt(metrics.gold18kToman)} تومان</td>
        </tr>
        <tr style="border-bottom:1px solid #1F2630;">
          <td style="color:#9CA3AF;">سکه امامی / ارزش ذاتی</td>
          <td style="text-align:left;font-weight:bold;color:#FFFFFF;">${fmt(metrics.emamiCoinToman)} / ${fmt(metrics.emamiIntrinsicToman)} تومان</td>
        </tr>
        <tr style="border-bottom:1px solid #1F2630;">
          <td style="color:#9CA3AF;">درصد حباب واقعی سکه امامی</td>
          <td style="text-align:left;font-weight:bold;color:${metrics.emamiBubblePct >= 16 ? '#F87171' : '#34D399'};">${bubbleSign}${metrics.emamiBubblePct}%</td>
        </tr>
        <tr style="border-bottom:1px solid #1F2630;">
          <td style="color:#9CA3AF;">انس جهانی طلا</td>
          <td style="text-align:left;font-weight:bold;color:#FFFFFF;">$${metrics.onsUsd.toLocaleString('en-US')}</td>
        </tr>
        <tr>
          <td style="color:#9CA3AF;">یورو آزاد / درهم امارات</td>
          <td style="text-align:left;font-weight:bold;color:#FFFFFF;">${fmt(metrics.eurToman)} / ${fmt(metrics.aedToman)} تومان</td>
        </tr>
      </table>

      <div style="margin-top:20px;padding:16px;border-radius:10px;background-color:#090B0E;border:1px solid #262C36;">
        <div style="font-size:12px;font-weight:bold;color:#D4A853;margin-bottom:6px;">جمع‌بندی تحلیلی حباب و ارز</div>
        <p style="margin:0;font-size:13px;line-height:1.8;color:#E5E7EB;">${escapeHtml(analysisNote)}</p>
      </div>

      <div style="margin-top:22px;text-align:center;">
        <a href="${escapeHtml(terminalUrl)}" style="display:inline-block;padding:10px 18px;margin:4px;border-radius:8px;background-color:#D4A853;color:#090B0E;text-decoration:none;font-size:13px;font-weight:bold;">مشاهده پایانه زنده</a>
        <a href="${escapeHtml(analyticsUrl)}" style="display:inline-block;padding:10px 18px;margin:4px;border-radius:8px;border:1px solid #374151;color:#F3F4F6;text-decoration:none;font-size:13px;">محاسبه‌گر حباب سکه</a>
      </div>
    </div>
    <div style="padding:16px 28px;border-top:1px solid #262C36;font-size:11px;color:#6B7280;line-height:1.7;">
      نکسورا صرفاً مرجع نمایش نرخ‌های معتبر و تحلیل مالی است و هیچ‌گونه خرید و فروشی انجام نمی‌دهد.<br>
      <a href="${escapeHtml(unsubUrl)}" style="color:#9CA3AF;">لغو اشتراک خبرنامه هفتگی</a>
    </div>
  </div>
</body>
</html>`;

      const text = [
        subject,
        '',
        ...highlights,
        '',
        `جمع‌بندی تحلیلی: ${analysisNote}`,
        '',
        `پایانه زنده: ${terminalUrl}`,
        `لغو اشتراک: ${unsubUrl}`,
      ].join('\n');

      return { html, text };
    };

    return { preview, renderEmailForSubscriber };
  }

  async function sendNewsletterEmail(
    toEmail: string,
    subject: string,
    html: string,
    text: string
  ): Promise<{ status: 'sent' | 'preview_only' | 'failed'; errorMessage?: string }> {
    const provider = getEmailProviderInfo();
    if (!provider.configured) {
      return { status: 'preview_only' };
    }

    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    if (resendKey) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: provider.fromAddress,
            to: [toEmail],
            subject,
            html,
            text,
          }),
        });
        if (!res.ok) {
          const errText = await res.text();
          return { status: 'failed', errorMessage: `Resend HTTP ${res.status}: ${errText.slice(0, 120)}` };
        }
        return { status: 'sent' };
      } catch (err) {
        return {
          status: 'failed',
          errorMessage: err instanceof Error ? err.message.slice(0, 120) : 'Resend network error',
        };
      }
    }

    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const transporter = nodemailer.createTransport({
        host: (process.env.SMTP_HOST || '').trim(),
        port: Number.isFinite(port) ? port : 587,
        secure: port === 465,
        auth: {
          user: (process.env.SMTP_USER || '').trim(),
          pass: (process.env.SMTP_PASS || '').trim(),
        },
        connectionTimeout: 7000,
        socketTimeout: 7000,
      });

      await transporter.sendMail({
        from: provider.fromAddress,
        to: toEmail,
        subject,
        html,
        text,
      });
      return { status: 'sent' };
    } catch (err) {
      return {
        status: 'failed',
        errorMessage: err instanceof Error ? err.message.slice(0, 140) : 'SMTP delivery failed',
      };
    }
  }

  function recordNewsletterDispatch(entry: NewsletterDispatchLog): void {
    const store = ensureStore();
    store.newsletterDispatches = [entry, ...store.newsletterDispatches].slice(0, 25);
    saveStore(store);
  }

  // Background Weekly Newsletter Scheduler (checks every 5 minutes)
  const WEEKDAY_INDEX: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  let newsletterSchedulerInFlight = false;
  setInterval(async () => {
    if (newsletterSchedulerInFlight) return;
    const store = ensureStore();
    const auto = store.newsletterAutomation;
    if (!auto.weeklyAutoEnabled) return;

    const activeSubs = store.newsletterSubscribers.filter((s) => s.active);
    if (activeSubs.length === 0) return;

    const lastSentTs = auto.lastWeeklyBroadcastAt ? Date.parse(auto.lastWeeklyBroadcastAt) : 0;
    if (lastSentTs > 0 && Date.now() - lastSentTs < 6 * 86_400_000) return;

    const nowParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tehran',
      weekday: 'short',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(new Date());
    const weekdayStr = nowParts.find((p) => p.type === 'weekday')?.value ?? '';
    const hourNum = Number(nowParts.find((p) => p.type === 'hour')?.value ?? -1);
    const currentDay = WEEKDAY_INDEX[weekdayStr] ?? -1;

    if (currentDay !== auto.dayOfWeek || hourNum < auto.hourTehran) return;

    newsletterSchedulerInFlight = true;
    try {
      const report = await buildWeeklyGoldFxReport();
      for (const sub of activeSubs) {
        const rendered = report.renderEmailForSubscriber(sub.unsubscribeToken);
        const result = await sendNewsletterEmail(
          sub.email,
          report.preview.subject,
          rendered.html,
          rendered.text
        );
        const nowIso = new Date().toISOString();
        const latestStore = ensureStore();
        const targetSub = latestStore.newsletterSubscribers.find((s) => s.id === sub.id);
        if (targetSub && result.status === 'sent') {
          targetSub.lastReportSentAt = nowIso;
        }
        latestStore.newsletterDispatches = [
          {
            id: `nl-wk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            targetMaskedEmail: maskEmail(sub.email),
            kind: 'weekly_digest' as const,
            status: result.status,
            subject: report.preview.subject,
            sentAt: nowIso,
            errorMessage: result.errorMessage,
          },
          ...latestStore.newsletterDispatches,
        ].slice(0, 25);
        latestStore.newsletterAutomation.lastWeeklyBroadcastAt = nowIso;
        saveStore(latestStore);
      }
    } catch {
      // Ignore transient scheduler errors
    } finally {
      newsletterSchedulerInFlight = false;
    }
  }, 5 * 60_000);

  const newsletterSubscribeCooldown = new Map<string, number>();

  app.post('/api/newsletter/subscribe', async (req, res) => {
    const email = normalizeNewsletterEmail(req.body?.email);
    if (!email) {
      res.status(400).json({ error: 'لطفاً یک نشانی ایمیل معتبر وارد کنید.' });
      return;
    }

    const cooldownKey = `${req.ip || 'ip'}:${email}`;
    const lastAttempt = newsletterSubscribeCooldown.get(cooldownKey) ?? 0;
    if (Date.now() - lastAttempt < 15_000) {
      res.status(429).json({ error: 'درخواست شما به‌تازگی ثبت شده است. چند لحظه صبر کنید.' });
      return;
    }
    newsletterSubscribeCooldown.set(cooldownKey, Date.now());

    const store = ensureStore();
    const existing = store.newsletterSubscribers.find((s) => s.email === email);
    const siteBase = getPublicSiteUrl(req);
    const report = await buildWeeklyGoldFxReport(siteBase);

    if (existing && existing.active) {
      res.json({
        ok: true,
        alreadySubscribed: true,
        deliveryMode: existing.welcomeStatus,
        providerConfigured: getEmailProviderInfo().configured,
        activeSubscriberCount: store.newsletterSubscribers.filter((s) => s.active).length,
        reportPreview: report.preview,
      });
      return;
    }

    const token = existing?.unsubscribeToken || crypto.randomBytes(24).toString('hex');
    const nowIso = new Date().toISOString();
    const rendered = report.renderEmailForSubscriber(token);
    const sendResult = await sendNewsletterEmail(
      email,
      report.preview.subject,
      rendered.html,
      rendered.text
    );

    const updatedStore = ensureStore();
    const reFound = updatedStore.newsletterSubscribers.find((s) => s.email === email);
    if (reFound) {
      reFound.active = true;
      reFound.unsubscribeToken = token;
      reFound.welcomeStatus = sendResult.status;
      if (sendResult.status === 'sent') {
        reFound.lastReportSentAt = nowIso;
      }
    } else {
      updatedStore.newsletterSubscribers.unshift({
        id: `sub-${Date.now()}`,
        email,
        active: true,
        unsubscribeToken: token,
        subscribedAt: nowIso,
        lastReportSentAt: sendResult.status === 'sent' ? nowIso : null,
        welcomeStatus: sendResult.status,
      });
    }
    saveStore(updatedStore);

    recordNewsletterDispatch({
      id: `nl-wel-${Date.now()}`,
      targetMaskedEmail: maskEmail(email),
      kind: 'welcome_report',
      status: sendResult.status,
      subject: report.preview.subject,
      sentAt: nowIso,
      errorMessage: sendResult.errorMessage,
    });

    res.json({
      ok: true,
      alreadySubscribed: false,
      deliveryMode: sendResult.status,
      providerConfigured: getEmailProviderInfo().configured,
      activeSubscriberCount: ensureStore().newsletterSubscribers.filter((s) => s.active).length,
      reportPreview: report.preview,
    });
  });

  app.get('/api/newsletter/unsubscribe', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!/^[a-f0-9]{32,64}$/.test(token)) {
      res.status(400).type('html').send(
        `<!doctype html><html lang="fa" dir="rtl"><body style="font-family:Tahoma,sans-serif;background:#090B0E;color:#F3F4F6;text-align:center;padding:60px;"><h2>لینک لغو اشتراک معتبر نیست.</h2></body></html>`
      );
      return;
    }

    const store = ensureStore();
    const target = store.newsletterSubscribers.find((s) => s.unsubscribeToken === token);
    if (target) {
      target.active = false;
      saveStore(store);
    }

    res.type('html').send(
      `<!doctype html><html lang="fa" dir="rtl"><body style="font-family:Tahoma,sans-serif;background:#090B0E;color:#F3F4F6;text-align:center;padding:60px;"><div style="max-width:460px;margin:0 auto;padding:28px;border:1px solid #262C36;border-radius:12px;background:#10141A;"><h2 style="color:#D4A853;margin-top:0;">لغو اشتراک خبرنامه NEXORA</h2><p style="font-size:14px;line-height:1.8;color:#D1D5DB;">ارسال گزارش هفتگی حباب طلا و نرخ ارز برای نشانی شما متوقف شد.</p><a href="/" style="display:inline-block;margin-top:12px;padding:10px 18px;border-radius:8px;background:#D4A853;color:#090B0E;text-decoration:none;font-size:13px;font-weight:bold;">بازگشت به پایانه نکسورا</a></div></body></html>`
    );
  });

  app.get('/api/newsletter/latest-report', async (req, res) => {
    try {
      const report = await buildWeeklyGoldFxReport(getPublicSiteUrl(req));
      res.json(report.preview);
    } catch {
      res.status(500).json({ error: 'خطا در آماده‌سازی گزارش هفتگی' });
    }
  });

  app.get('/api/admin/newsletter/status', async (req, res) => {
    const store = ensureStore();
    const provider = getEmailProviderInfo();
    const subscribers: NewsletterSubscriberSummary[] = store.newsletterSubscribers
      .slice(0, 50)
      .map((s) => ({
        id: s.id,
        maskedEmail: maskEmail(s.email),
        active: s.active,
        subscribedAt: s.subscribedAt,
        lastReportSentAt: s.lastReportSentAt,
        welcomeStatus: s.welcomeStatus,
      }));

    let latestReport: NewsletterWeeklyReportPreview | null = null;
    try {
      latestReport = (await buildWeeklyGoldFxReport(getPublicSiteUrl(req))).preview;
    } catch {
      latestReport = null;
    }

    const payload: NewsletterStatusResponse = {
      configured: provider.configured,
      providerLabel: provider.providerLabel,
      activeSubscriberCount: store.newsletterSubscribers.filter((s) => s.active).length,
      totalSubscriberCount: store.newsletterSubscribers.length,
      subscribers,
      recentDispatches: store.newsletterDispatches,
      automation: store.newsletterAutomation,
      latestReport,
    };
    res.json(payload);
  });

  app.patch('/api/admin/newsletter/automation', (req, res) => {
    const store = ensureStore();
    const current = store.newsletterAutomation;
    const rawDay = Number(req.body?.dayOfWeek ?? current.dayOfWeek);
    const rawHour = Number(req.body?.hourTehran ?? current.hourTehran);

    store.newsletterAutomation = {
      weeklyAutoEnabled:
        typeof req.body?.weeklyAutoEnabled === 'boolean'
          ? req.body.weeklyAutoEnabled
          : current.weeklyAutoEnabled,
      dayOfWeek: Number.isInteger(rawDay) && rawDay >= 0 && rawDay <= 6 ? rawDay : current.dayOfWeek,
      hourTehran:
        Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : current.hourTehran,
      lastWeeklyBroadcastAt: current.lastWeeklyBroadcastAt,
    };
    saveStore(store);
    res.json({ ok: true, automation: store.newsletterAutomation });
  });

  app.post('/api/admin/newsletter/send-now', async (req, res) => {
    const store = ensureStore();
    const testEmailRaw = req.body?.testEmail;
    const report = await buildWeeklyGoldFxReport(getPublicSiteUrl(req));
    const nowIso = new Date().toISOString();

    if (testEmailRaw !== undefined && String(testEmailRaw).trim() !== '') {
      const testEmail = normalizeNewsletterEmail(testEmailRaw);
      if (!testEmail) {
        res.status(400).json({ error: 'نشانی ایمیل آزمایشی معتبر نیست.' });
        return;
      }
      const rendered = report.renderEmailForSubscriber('preview_test_token');
      const result = await sendNewsletterEmail(
        testEmail,
        report.preview.subject,
        rendered.html,
        rendered.text
      );
      recordNewsletterDispatch({
        id: `nl-tst-${Date.now()}`,
        targetMaskedEmail: maskEmail(testEmail),
        kind: 'test_digest',
        status: result.status,
        subject: report.preview.subject,
        sentAt: nowIso,
        errorMessage: result.errorMessage,
      });
      res.json({
        ok: result.status !== 'failed',
        sentCount: result.status === 'sent' ? 1 : 0,
        deliveryMode: result.status,
        errorMessage: result.errorMessage,
      });
      return;
    }

    const activeSubs = store.newsletterSubscribers.filter((s) => s.active);
    if (activeSubs.length === 0) {
      res.status(400).json({ error: 'هنوز هیچ مشترک فعالی در خبرنامه ثبت نشده است.' });
      return;
    }

    let sentCount = 0;
    let previewCount = 0;
    let failedCount = 0;

    for (const sub of activeSubs) {
      const rendered = report.renderEmailForSubscriber(sub.unsubscribeToken);
      const result = await sendNewsletterEmail(
        sub.email,
        report.preview.subject,
        rendered.html,
        rendered.text
      );
      if (result.status === 'sent') sentCount += 1;
      else if (result.status === 'preview_only') previewCount += 1;
      else failedCount += 1;

      const freshStore = ensureStore();
      const targetSub = freshStore.newsletterSubscribers.find((s) => s.id === sub.id);
      if (targetSub && result.status === 'sent') {
        targetSub.lastReportSentAt = nowIso;
      }
      freshStore.newsletterDispatches = [
        {
          id: `nl-wk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          targetMaskedEmail: maskEmail(sub.email),
          kind: 'weekly_digest' as const,
          status: result.status,
          subject: report.preview.subject,
          sentAt: nowIso,
          errorMessage: result.errorMessage,
        },
        ...freshStore.newsletterDispatches,
      ].slice(0, 25);
      freshStore.newsletterAutomation.lastWeeklyBroadcastAt = nowIso;
      saveStore(freshStore);
    }

    res.json({
      ok: failedCount === 0,
      sentCount,
      previewCount,
      failedCount,
      totalTargeted: activeSubs.length,
      providerConfigured: getEmailProviderInfo().configured,
    });
  });

  // SEO endpoints for search engine crawlers
  function escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function injectAbsoluteSeoMeta(html: string, req: express.Request): string {
    const base = getPublicSiteUrl(req).replace(/\/+$/, '');
    const pageParam = typeof req.query.page === 'string' ? req.query.page.trim() : '';
    const isWidget = typeof req.query.widget === 'string' && req.query.widget.trim().length > 0;
    const validSubpages = new Set(['analytics', 'academy', 'monetization']);
    const canonicalUrl = validSubpages.has(pageParam) ? `${base}/?page=${pageParam}` : `${base}/`;
    const ogImageUrl = `${base}/og-cover.jpg`;

    let out = html
      .replace(
        /<link rel="canonical" href="[^"]*"\s*\/?>/i,
        `<link rel="canonical" href="${escapeXml(canonicalUrl)}" />`
      )
      .replace(
        /<meta property="og:url" content="[^"]*"\s*\/?>/i,
        `<meta property="og:url" content="${escapeXml(canonicalUrl)}" />`
      )
      .replace(
        /<meta property="og:image" content="[^"]*"\s*\/?>/i,
        `<meta property="og:image" content="${escapeXml(ogImageUrl)}" />`
      )
      .replace(
        /<meta name="twitter:image" content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:image" content="${escapeXml(ogImageUrl)}" />`
      );

    if (isWidget || pageParam === 'admin') {
      out = out.replace(
        /<meta name="robots" content="[^"]*"\s*\/?>/i,
        '<meta name="robots" content="noindex, nofollow" />'
      );
    }
    return out;
  }

  app.get('/robots.txt', (req, res) => {
    const base = getPublicSiteUrl(req).replace(/\/+$/, '');
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /*?widget=\nDisallow: /*?page=admin\nSitemap: ${base}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = getPublicSiteUrl(req).replace(/\/+$/, '');
    const entries = [
      { loc: `${base}/`, priority: '1.0', changefreq: 'hourly' },
      { loc: `${base}/?page=analytics`, priority: '0.9', changefreq: 'hourly' },
      { loc: `${base}/?page=academy`, priority: '0.8', changefreq: 'weekly' },
      { loc: `${base}/?page=monetization`, priority: '0.8', changefreq: 'weekly' },
    ];
    const lastmod = new Date().toISOString().split('T')[0];
    const urls = entries
      .map(
        (entry) =>
          `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
      )
      .join('\n');
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
    );
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '7d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        index: false,
      })
    );
    const prodHtmlTemplate = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.type('html').send(injectAbsoluteSeoMeta(prodHtmlTemplate, req));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (req.method === 'GET' && (req.path === '/' || req.path === '/index.html')) {
        const rawHtmlPath = path.resolve(process.cwd(), 'index.html');
        fs.promises
          .readFile(rawHtmlPath, 'utf-8')
          .then((raw) => vite.transformIndexHtml(req.originalUrl, injectAbsoluteSeoMeta(raw, req)))
          .then((html) => {
            res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
          })
          .catch((err) => next(err));
        return;
      }
      next();
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXORA platform listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEXORA server:', err);
  process.exit(1);
});
