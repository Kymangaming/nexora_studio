export type MarketCategory = 'fx' | 'gold' | 'crypto' | 'tse' | 'commodities';

export type FeedType = 'live_global' | 'live_iran' | 'market_reference' | 'manual_override';

export type PageView = 'terminal' | 'analytics' | 'academy' | 'monetization' | 'admin';

export interface MarketAsset {
  id: string;
  symbol: string;
  nameFa: string;
  market: MarketCategory;
  price: number;
  unit: 'تومان' | 'دلار' | 'واحد';
  change24h: number;
  high24h: number;
  low24h: number;
  volumeLabel: string;
  sourceLabel: string;
  feedType: FeedType;
  updatedAt: string;
  sparkline: number[];
  intrinsicValue?: number;
  partnerActionLabel: string;
  enabled?: boolean;
  isCustom?: boolean;
  overridePrice?: number | null;
}

export interface UpstreamFeedHealth {
  id: string;
  name: string;
  status: 'online' | 'degraded';
  latencyMs: number;
  lastChecked: string;
  note: string;
}

export interface MarketSummary {
  totalAssets: number;
  liveCount: number;
  advancingCount: number;
  decliningCount: number;
  usdToman: number;
  usdtToman: number;
  gold18kToman: number;
  emamiCoinToman: number;
  emamiBubblePercent: number;
  usdtUsdSpreadPercent: number;
}

export interface MarketsResponse {
  assets: MarketAsset[];
  allAssetsCount?: number;
  summary: MarketSummary;
  lastSync: string;
  upstreamStatus: 'live' | 'cached_fallback';
  feeds: UpstreamFeedHealth[];
}

export interface HistoryPoint {
  label: string;
  price: number;
  volume: number;
}

export type TimeRange = '1D' | '1W' | '1M' | '1Y';

export interface PriceAlert {
  id: string;
  assetId: string;
  symbol: string;
  nameFa: string;
  condition: 'above' | 'below';
  targetPrice: number;
  channel: 'telegram' | 'sms' | 'webhook';
  createdAt: string;
  triggered: boolean;
}

export interface PortfolioHolding {
  id: string;
  assetId: string;
  amount: number;
  avgBuyPrice: number;
}

export interface IssuedApiKey {
  id: string;
  key: string;
  businessName: string;
  tier: 'starter' | 'growth' | 'enterprise';
  rateLimitPerMin: number;
  active: boolean;
  createdAt: string;
}

export type SubscriptionTier = 'free' | 'pro' | 'business';

export interface SubscriptionPlansConfig {
  proMonthlyToman: number;
  proAnnualMonthlyToman: number;
  businessMonthlyToman: number;
  businessAnnualMonthlyToman: number;
  freeWatchlistLimit: number;
  freeAlertsLimit: number;
  sendInvoiceEmail: boolean;
  ownerTelegramHandle?: string;
}

export interface CheckoutOrder {
  invoiceId: string;
  planName: string;
  tier?: 'pro' | 'business' | 'creator';
  billingCycle: 'monthly' | 'annual';
  amountToman?: number;
  contact: string;
  status: 'pending' | 'activated' | 'cancelled';
  activatedAt: string;
  invoiceEmailSent?: boolean;
  ownerTelegramHandle?: string;
  telegramMessage?: string;
}

export interface AcademyArticle {
  id: string;
  title: string;
  category: string;
  level: 'مقدماتی' | 'متوسط' | 'تخصصی';
  readMinutes: number;
  summary: string;
  sections: { heading: string; body: string }[];
  keyTakeaway: string;
  publishedAt: string;
}

export interface SignalCreator {
  id: string;
  analystName: string;
  deskName: string;
  specialty: string;
  market: MarketCategory;
  winRatePercent: number;
  monthlyReturnPercent: number;
  subscribersCount: number;
  monthlyPriceToman: number;
  platformFeePercent: number;
  recentCall: string;
}

export interface AdminAssetConfig {
  id: string;
  symbol: string;
  nameFa: string;
  market: MarketCategory;
  unit: 'تومان' | 'دلار' | 'واحد';
  enabled: boolean;
  overridePrice: number | null;
  partnerActionLabel: string;
  sourceLabel?: string;
  isCustom?: boolean;
}

export type AnalysisFocus = 'all' | 'gold' | 'fx';

export interface MarketAnalysisBrief {
  headline: string;
  marketRegime: string;
  goldOutlook: string;
  fxOutlook: string;
  keyDrivers: string[];
  riskNote: string;
  generatedAt: string;
  focus: AnalysisFocus;
}

export interface TelegramDispatchLog {
  id: string;
  targetChatId: string;
  kind: 'test_brief' | 'webhook_reply' | 'scheduled_brief' | 'user_alert';
  status: 'sent' | 'failed';
  summary: string;
  sentAt: string;
  errorMessage?: string;
}

export interface TelegramAutomationConfig {
  autoBroadcastEnabled: boolean;
  intervalMinutes: number;
  targetChatId: string;
  includeSiteCta: boolean;
  lastAutoBroadcastAt: string | null;
}

export interface TelegramStatusResponse {
  configured: boolean;
  defaultChatConfigured: boolean;
  webhookEndpoint: string;
  checkedAt: string;
  latencyMs: number | null;
  bot: {
    id: number;
    username: string;
    firstName: string;
    canJoinGroups: boolean;
    canReadAllGroupMessages: boolean;
  } | null;
  webhook: {
    url: string;
    hasCustomCertificate: boolean;
    pendingUpdateCount: number;
    lastErrorDate: number | null;
    lastErrorMessage: string | null;
    maxConnections: number | null;
  } | null;
  error: string | null;
  recentDispatches: TelegramDispatchLog[];
  automation: TelegramAutomationConfig;
}

export interface NewsletterReportMetrics {
  usdToman: number;
  usdtToman: number;
  usdtSpreadPct: number;
  gold18kToman: number;
  emamiCoinToman: number;
  emamiIntrinsicToman: number;
  emamiBubblePct: number;
  onsUsd: number;
  eurToman: number;
  aedToman: number;
  reportDateFa: string;
  generatedAt: string;
}

export interface NewsletterWeeklyReportPreview {
  subject: string;
  headline: string;
  highlights: string[];
  analysisNote: string;
  metrics: NewsletterReportMetrics;
}

export interface NewsletterSubscriberSummary {
  id: string;
  maskedEmail: string;
  active: boolean;
  subscribedAt: string;
  lastReportSentAt: string | null;
  welcomeStatus: 'sent' | 'preview_only' | 'failed';
}

export interface NewsletterDispatchLog {
  id: string;
  targetMaskedEmail: string;
  kind: 'welcome_report' | 'weekly_digest' | 'test_digest';
  status: 'sent' | 'preview_only' | 'failed';
  subject: string;
  sentAt: string;
  errorMessage?: string;
}

export interface NewsletterAutomationConfig {
  weeklyAutoEnabled: boolean;
  dayOfWeek: number;
  hourTehran: number;
  lastWeeklyBroadcastAt: string | null;
}

export interface NewsletterStatusResponse {
  configured: boolean;
  providerLabel: string;
  activeSubscriberCount: number;
  totalSubscriberCount: number;
  subscribers: NewsletterSubscriberSummary[];
  recentDispatches: NewsletterDispatchLog[];
  automation: NewsletterAutomationConfig;
  latestReport: NewsletterWeeklyReportPreview | null;
}

export interface StorefrontRatePage {
  id: string;
  slug: string;
  shopName: string;
  shopTagline: string;
  cityOrAddress: string;
  phone: string;
  telegramHandle: string;
  brandColor: string;
  logoUrl: string;
  assetIds: string[];
  active: boolean;
  createdAt: string;
}

export interface SponsoredPartner {
  id: string;
  title: string;
  badgeLabel: string;
  category: string;
  description: string;
  targetUrl: string;
  active: boolean;
  createdAt: string;
}

export interface BotServiceRequest {
  id: string;
  businessName: string;
  botBrandTitle: string;
  marketFocus: 'gold' | 'fx' | 'all';
  dailyDigestHour: string;
  contact: string;
  status: 'pending' | 'active';
  createdAt: string;
}


