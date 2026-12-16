import type { MarketCategory, SignalCreator } from '../types/market.ts';

export const MARKET_LABELS: Record<MarketCategory | 'all', string> = {
  all: 'همه بازارها',
  fx: 'ارزهای خارجی',
  gold: 'طلا و سکه',
  crypto: 'رمزارزها',
  tse: 'بورس ایران',
  commodities: 'کالاهای جهانی',
};

export function formatPrice(price: number, unit: 'تومان' | 'دلار' | 'واحد'): string {
  if (unit === 'دلار') {
    const decimals = price >= 1000 ? 0 : price >= 20 ? 2 : 3;
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  }
  return Math.round(price).toLocaleString('en-US');
}

export function formatToman(amount: number): string {
  return Math.round(amount).toLocaleString('en-US');
}

export function formatChange(change: number): string {
  const abs = Math.abs(change).toFixed(2);
  if (change > 0) return `+${abs}%`;
  if (change < 0) return `-${abs}%`;
  return `0.00%`;
}

export function formatPersianTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  } catch {
    return 'لحظاتی پیش';
  }
}

export const SIGNAL_CREATORS: SignalCreator[] = [
  {
    id: 'creator-1',
    analystName: 'آرش بهرامی',
    deskName: 'تحلیل کمّی طلا و آربیتراژ',
    specialty: 'معاملات آب‌شده، حباب سکه و انس جهانی',
    market: 'gold',
    winRatePercent: 68.4,
    monthlyReturnPercent: 9.8,
    subscribersCount: 412,
    monthlyPriceToman: 490000,
    platformFeePercent: 20,
    recentCall: 'کاهش حباب سکه امامی به زیر ۱۲٪ پیش از تسویه ماهانه',
  },
  {
    id: 'creator-2',
    analystName: 'سهراب نادری',
    deskName: 'جریان نقدینگی رمزارز',
    deskNameEn: 'Crypto Liquidity Desk',
    specialty: 'بیت‌کوین، اتریوم و نرخ فاندینگ ریت صرافی‌ها',
    market: 'crypto',
    winRatePercent: 64.2,
    monthlyReturnPercent: 14.3,
    subscribersCount: 685,
    monthlyPriceToman: 590000,
    platformFeePercent: 20,
    recentCall: 'حمایت کلیدی بیت‌کوین در محدوده ۹۳,۸۰۰ دلار با حجم اسپات بالا',
  } as SignalCreator & { deskNameEn?: string },
  {
    id: 'creator-3',
    analystName: 'مهسا کریمی',
    deskName: 'بنیادی کامودیتی و بورس',
    specialty: 'فولاد، مس، پالایشی‌ها و همبستگی نرخ دلار نیما',
    market: 'tse',
    winRatePercent: 71.0,
    monthlyReturnPercent: 7.4,
    subscribersCount: 328,
    monthlyPriceToman: 390000,
    platformFeePercent: 20,
    recentCall: 'واگرایی مثبت شاخص فلزات اساسی همزمان با رشد مس لندن',
  },
];
