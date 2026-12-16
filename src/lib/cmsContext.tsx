import { Check, Pencil, RotateCcw, X } from 'lucide-react';
import {
  createContext,
  type ElementType,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { adminFetch } from './firebase.ts';

export type CmsSectionId =
  | 'brand'
  | 'hero'
  | 'markets'
  | 'analytics'
  | 'academy'
  | 'services'
  | 'footer';

export interface CmsFieldDefinition {
  key: string;
  section: CmsSectionId;
  label: string;
  defaultValue: string;
  multiline?: boolean;
}

export const CMS_SECTION_LABELS: Record<CmsSectionId, string> = {
  brand: 'هدر و منوی ناوبری',
  hero: 'صفحه اصلی و بخش معرفی (Hero)',
  markets: 'تابلوی نرخ‌ها و تحلیل لحظه‌ای',
  analytics: 'بخش تحلیل حباب و پورتفوی',
  academy: 'بخش آکادمی و شبیه‌ساز',
  services: 'خدمات B2B، ویجت و API',
  footer: 'فوتر و خبرنامه هفتگی',
};

export const CMS_FIELDS: CmsFieldDefinition[] = [
  // Brand & Nav
  {
    key: 'brand.name',
    section: 'brand',
    label: 'نام برند در هدر و فوتر',
    defaultValue: 'NEXORA',
  },
  {
    key: 'nav.terminal',
    section: 'brand',
    label: 'عنوان منوی پایانه بازار',
    defaultValue: 'پایانه بازار',
  },
  {
    key: 'nav.analytics',
    section: 'brand',
    label: 'عنوان منوی تحلیل و پورتفو',
    defaultValue: 'تحلیل و پورتفو',
  },
  {
    key: 'nav.academy',
    section: 'brand',
    label: 'عنوان منوی آکادمی آموزش',
    defaultValue: 'آکادمی آموزش',
  },
  {
    key: 'nav.monetization',
    section: 'brand',
    label: 'عنوان منوی کسب درآمد و API',
    defaultValue: 'کسب درآمد و API',
  },

  // Hero
  {
    key: 'hero.eyebrow',
    section: 'hero',
    label: 'زیرتیتر بالای عنوان اصلی (Eyebrow)',
    defaultValue: 'مرجع پایش نرخ و تحلیل داده · بدون خرید و فروش · اتصال مستقیم به TGJU و والکس',
  },
  {
    key: 'hero.title',
    section: 'hero',
    label: 'تیتر اصلی صفحه خانه (H1)',
    defaultValue: 'رصد زنده ۵ بازار مالی، کشف حباب ذاتی و تحلیل شفاف نرخ‌ها',
    multiline: true,
  },
  {
    key: 'hero.subtitle',
    section: 'hero',
    label: 'توضیح زیر تیتر اصلی صفحه خانه',
    defaultValue:
      'نکسورا یک پایانه اطلاعاتی و تحلیلی است که نرخ معتبر ارز، طلا، سکه، رمزارز، بورس ایران و کالاهای جهانی را از منابع رسمی گردآوری می‌کند و ابزارهای آموزش، حباب‌سنجی، مدیریت نماد و سرویس API را یکجا ارائه می‌دهد.',
    multiline: true,
  },
  {
    key: 'hero.ctaPrimary',
    section: 'hero',
    label: 'متن دکمه اصلی هیرو',
    defaultValue: 'مشاهده تابلو نرخ‌ها',
  },
  {
    key: 'hero.ctaSecondary',
    section: 'hero',
    label: 'متن دکمه دوم هیرو',
    defaultValue: 'ورود به آکادمی و شبیه‌ساز',
  },
  {
    key: 'globe.badge',
    section: 'hero',
    label: 'عنوان باکس کره سه‌بعدی صفحه اصلی',
    defaultValue: 'شبکه جهانی ۵ بازار · تهران تا مراکز نقدینگی',
  },

  // Markets
  {
    key: 'markets.eyebrow',
    section: 'markets',
    label: 'عنوان کوچک بالای تابلوی بازار',
    defaultValue: 'نمای زنده بازارها (اطلاعاتی و تحلیلی)',
  },
  {
    key: 'markets.title',
    section: 'markets',
    label: 'عنوان بخش تابلوی نرخ ۵ بازار',
    defaultValue: 'تابلو نرخ پنج بازار و نمودار تحلیلی',
  },
  {
    key: 'markets.note',
    section: 'markets',
    label: 'توضیح منابع نرخ در بالای تابلو',
    defaultValue: 'اتصال مستقیم به TGJU، والکس، نوبیتکس، CoinGecko و COMEX · بدون انجام معامله',
  },

  // Analytics
  {
    key: 'analytics.eyebrow',
    section: 'analytics',
    label: 'زیرتیتر بالای صفحه تحلیل و حباب',
    defaultValue: '۰۱. ابزارهای تحلیلی و محاسباتی',
  },
  {
    key: 'analytics.title',
    section: 'analytics',
    label: 'عنوان اصلی صفحه تحلیل و حباب',
    defaultValue: 'تحلیل حباب واقعی سکه، مبدل بین‌بازاری و پایش ارزش سبد',
  },
  {
    key: 'analytics.bubbleTitle',
    section: 'analytics',
    label: 'عنوان کارت حباب‌سنج سکه',
    defaultValue: 'حباب‌سنج واقعی سکه و طلا',
  },
  {
    key: 'analytics.portfolioTitle',
    section: 'analytics',
    label: 'عنوان کارت ماشین‌حساب پورتفو',
    defaultValue: 'ماشین‌حساب ارزش پورتفو (صرفاً محاسباتی)',
  },

  // Academy
  {
    key: 'academy.eyebrow',
    section: 'academy',
    label: 'زیرتیتر صفحه آکادمی',
    defaultValue: 'آکادمی تخصصی نکسورا · آموزش تحلیلی و شبیه‌ساز حباب',
  },
  {
    key: 'academy.title',
    section: 'academy',
    label: 'تیتر اصلی صفحه آکادمی',
    defaultValue: 'آموزش تحلیل نرخ‌ها، کشف حباب و مدیریت ریسک دارایی‌ها',
  },
  {
    key: 'academy.subtitle',
    section: 'academy',
    label: 'توضیح صفحه آکادمی',
    defaultValue:
      'نکسورا هیچ خرید و فروشی انجام نمی‌دهد؛ هدف ما شفافیت کامل فرمول‌های قیمت‌گذاری و آموزش روش‌های حرفه‌ای خواندن داده به کاربران و کسب‌وکارهاست.',
    multiline: true,
  },
  {
    key: 'academy.simTitle',
    section: 'academy',
    label: 'عنوان شبیه‌ساز حباب در آکادمی',
    defaultValue: 'شبیه‌ساز آموزشی ارزش ذاتی و حباب سکه',
  },

  // Services & API
  {
    key: 'services.eyebrow',
    section: 'services',
    label: 'زیرتیتر بخش خدمات تجاری B2B',
    defaultValue: '۰۳. خدمات تجاری و بسته فروش نکسورا (B2B و کاربران حرفه‌ای)',
  },
  {
    key: 'services.title',
    section: 'services',
    label: 'تیتر بخش ۵ سرویس قابل فروش',
    defaultValue: '۵ سرویس عملی و قابل فروش برای طلافروشی‌ها، صرافی‌ها و رسانه‌های اقتصادی',
    multiline: true,
  },
  {
    key: 'services.subtitle',
    section: 'services',
    label: 'توضیح زیر تیتر خدمات تجاری',
    defaultValue:
      'بیشترین ارزش فوری برای کسب‌وکارهای بازار طلا و ارز: ابزارک قیمت قابل نصب، ربات تلگرام با برند مشتری، صفحه نرخ اختصاصی فروشگاه و معرفی حمایت‌شده، در کنار امکانات حرفه‌ای کاربران.',
    multiline: true,
  },
  {
    key: 'api.eyebrow',
    section: 'services',
    label: 'زیرتیتر بخش وب‌سرویس API',
    defaultValue: '۰۴. سرویس داده B2B و فروش API',
  },
  {
    key: 'api.title',
    section: 'services',
    label: 'تیتر بخش فروش وب‌سرویس API',
    defaultValue: 'فروش مستقیم وب‌سرویس قیمت به صرافی‌ها، سایت‌های طلا و اپلیکیشن‌ها',
    multiline: true,
  },

  // Footer & Newsletter
  {
    key: 'footer.newsletterBadge',
    section: 'footer',
    label: 'برچسب بالای باکس خبرنامه',
    defaultValue: 'خبرنامه تحلیلی هفتگی NEXORA',
  },
  {
    key: 'footer.newsletterTitle',
    section: 'footer',
    label: 'عنوان باکس عضویت خبرنامه',
    defaultValue: 'عضویت رایگان در گزارش هفتگی حباب طلا و نرخ ارز',
  },
  {
    key: 'footer.newsletterDesc',
    section: 'footer',
    label: 'توضیح زیر عنوان خبرنامه',
    defaultValue:
      'بلافاصله پس از عضویت، نخستین گزارش تحلیلی حباب سکه امامی، طلای ۱۸ عیار و شکاف دلار و تتر به‌صورت خودکار برای شما ارسال می‌شود و جمعه‌ها نسخه هفتگی را دریافت می‌کنید.',
    multiline: true,
  },
  {
    key: 'footer.newsletterButton',
    section: 'footer',
    label: 'متن دکمه عضویت خبرنامه',
    defaultValue: 'عضویت و دریافت گزارش',
  },
  {
    key: 'footer.tagline',
    section: 'footer',
    label: 'عبارت معرفی فوتر',
    defaultValue: 'پلتفرم مرجع نرخ و تحلیل مالی ۱۴۰۵',
  },
  {
    key: 'footer.disclaimer',
    section: 'footer',
    label: 'سلب مسئولیت پایین صفحه (فوتر)',
    defaultValue: 'نکسورا صرفاً نمایشگر نرخ‌های معتبر است و هیچ‌گونه خرید و فروشی انجام نمی‌دهد.',
  },
];

const FIELD_BY_KEY = new Map(CMS_FIELDS.map((f) => [f.key, f]));

interface CmsContextValue {
  overrides: Record<string, string>;
  editMode: boolean;
  isAdmin: boolean;
  setEditMode: (v: boolean) => void;
  t: (key: string, fallback?: string) => string;
  openEditorFor: (key: string, fallback?: string) => void;
  saveUpdates: (updates: Record<string, string | null>) => Promise<boolean>;
  resetAll: () => Promise<boolean>;
}

const CmsContext = createContext<CmsContextValue | null>(null);

export function useCms() {
  const ctx = useContext(CmsContext);
  if (!ctx) {
    return {
      overrides: {},
      editMode: false,
      isAdmin: false,
      setEditMode: () => {},
      t: (key: string, fallback?: string) =>
        FIELD_BY_KEY.get(key)?.defaultValue ?? fallback ?? key,
      openEditorFor: () => {},
      saveUpdates: async () => false,
      resetAll: async () => false,
    } satisfies CmsContextValue;
  }
  return ctx;
}

interface CmsProviderProps {
  isAdmin: boolean;
  onNotify?: (msg: string) => void;
  children: ReactNode;
}

export function CmsProvider({ isAdmin, onNotify, children }: CmsProviderProps) {
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [editMode, setEditModeState] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingFallback, setEditingFallback] = useState<string>('');
  const [draftText, setDraftText] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/cms')
      .then((r) => (r.ok ? r.json() : { content: {} }))
      .then((json: { content?: Record<string, string> }) => {
        if (json.content && typeof json.content === 'object') {
          setOverrides(json.content);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAdmin && editMode) {
      setEditModeState(false);
      setEditingKey(null);
    }
  }, [isAdmin, editMode]);

  const setEditMode = useCallback(
    (next: boolean) => {
      if (!isAdmin) return;
      setEditModeState(next);
      if (!next) setEditingKey(null);
    },
    [isAdmin]
  );

  const t = useCallback(
    (key: string, fallback?: string): string => {
      if (typeof overrides[key] === 'string' && overrides[key].length > 0) {
        return overrides[key];
      }
      return FIELD_BY_KEY.get(key)?.defaultValue ?? fallback ?? key;
    },
    [overrides]
  );

  const openEditorFor = useCallback(
    (key: string, fallback?: string) => {
      if (!isAdmin) return;
      const currentVal =
        overrides[key] ?? FIELD_BY_KEY.get(key)?.defaultValue ?? fallback ?? '';
      setEditingKey(key);
      setEditingFallback(fallback ?? '');
      setDraftText(currentVal);
    },
    [isAdmin, overrides]
  );

  const saveUpdates = useCallback(
    async (updates: Record<string, string | null>): Promise<boolean> => {
      try {
        const res = await adminFetch('/api/admin/cms', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ updates }),
        });
        if (!res.ok) {
          onNotify?.('ذخیره تغییر متنی ناموفق بود.');
          return false;
        }
        const json = (await res.json()) as { content?: Record<string, string> };
        if (json.content) setOverrides(json.content);
        onNotify?.('تغییرات متنی CMS با موفقیت ذخیره و منتشر شد.');
        return true;
      } catch {
        onNotify?.('خطا در ارتباط با سرور CMS.');
        return false;
      }
    },
    [onNotify]
  );

  const resetAll = useCallback(async (): Promise<boolean> => {
    try {
      const res = await adminFetch('/api/admin/cms', { method: 'DELETE' });
      if (!res.ok) return false;
      setOverrides({});
      onNotify?.('تمام متن‌های سایت به حالت پیش‌فرض بازگشتند.');
      return true;
    } catch {
      return false;
    }
  }, [onNotify]);

  async function handleSaveInlineModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingKey) return;
    setSaving(true);
    const defaultVal = FIELD_BY_KEY.get(editingKey)?.defaultValue ?? editingFallback;
    const trimmed = draftText.trim();
    const payload = !trimmed || trimmed === defaultVal ? null : trimmed;
    const ok = await saveUpdates({ [editingKey]: payload });
    setSaving(false);
    if (ok) {
      setEditingKey(null);
    }
  }

  async function handleResetSingleKey() {
    if (!editingKey) return;
    setSaving(true);
    const ok = await saveUpdates({ [editingKey]: null });
    setSaving(false);
    if (ok) {
      setEditingKey(null);
    }
  }

  const activeFieldMeta = editingKey ? FIELD_BY_KEY.get(editingKey) : null;
  const value = useMemo<CmsContextValue>(
    () => ({
      overrides,
      editMode: isAdmin && editMode,
      isAdmin,
      setEditMode,
      t,
      openEditorFor,
      saveUpdates,
      resetAll,
    }),
    [overrides, editMode, isAdmin, setEditMode, t, openEditorFor, saveUpdates, resetAll]
  );

  return (
    <CmsContext.Provider value={value}>
      {children}

      {/* Floating Admin Visual Edit Banner (ONLY visible when Admin enables CMS Edit Mode) */}
      {isAdmin && editMode && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 rounded-xl border border-[#D4A853] bg-[#090B0E] text-white shadow-xl text-xs">
          <Pencil className="w-4 h-4 text-[#D4A853] shrink-0" />
          <span>حالت ویرایش مستقیم متن‌ها فعال است · روی هر متن خط‌چین کلیک کنید</span>
          <button
            type="button"
            onClick={() => setEditMode(false)}
            className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-neutral-200 font-semibold cursor-pointer"
          >
            خروج
          </button>
        </div>
      )}

      {/* Inline Visual Text Editor Modal */}
      {isAdmin && editingKey && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setEditingKey(null)}
        >
          <form
            onSubmit={handleSaveInlineModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#D4A853]/40 bg-white dark:bg-[#10141A] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold text-[#9A742B] dark:text-[#D4A853]">
                  {activeFieldMeta
                    ? CMS_SECTION_LABELS[activeFieldMeta.section]
                    : 'ویرایش متن صفحه'}
                </span>
                <h3 className="text-base font-bold text-neutral-950 dark:text-white mt-0.5">
                  {activeFieldMeta?.label ?? editingKey}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingKey(null)}
                aria-label="بستن"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeFieldMeta?.multiline || draftText.length > 90 ? (
              <textarea
                rows={4}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-[#090B0E] text-neutral-950 dark:text-white leading-relaxed focus:outline-none focus:border-[#D4A853]"
              />
            ) : (
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-[#090B0E] text-neutral-950 dark:text-white focus:outline-none focus:border-[#D4A853]"
              />
            )}

            <div className="p-3 rounded-lg bg-neutral-100 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/10 text-xs text-neutral-600 dark:text-neutral-400">
              <span className="font-semibold block mb-1">متن پیش‌فرض اصلی:</span>
              <span>{activeFieldMeta?.defaultValue ?? editingFallback}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleResetSingleKey}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازگشت به پیش‌فرض</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingKey(null)}
                  className="px-4 py-2 text-xs font-medium rounded-lg text-neutral-600 dark:text-neutral-400 cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{saving ? 'در حال ذخیره...' : 'ذخیره فوری روی سایت'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </CmsContext.Provider>
  );
}

interface EditableTextProps {
  id: string;
  fallback?: string;
  as?: ElementType;
  className?: string;
  style?: React.CSSProperties;
}

export function EditableText({
  id,
  fallback,
  as: Component = 'span',
  className = '',
  style,
}: EditableTextProps) {
  const { t, editMode, openEditorFor } = useCms();
  const text = t(id, fallback);

  if (!editMode) {
    if (Component === 'span' && !className && !style) {
      return <>{text}</>;
    }
    return (
      <Component className={className} style={style}>
        {text}
      </Component>
    );
  }

  return (
    <Component
      className={`${className} outline-1 outline-dashed outline-[#D4A853]/75 hover:bg-[#D4A853]/15 rounded px-1 -mx-1 transition-colors cursor-pointer`}
      style={style}
      title="کلیک کنید تا این متن را ویرایش کنید"
      onClick={(e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        openEditorFor(id, fallback);
      }}
    >
      {text}
    </Component>
  );
}
