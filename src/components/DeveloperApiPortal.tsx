import { Check, Copy, KeyRound, Play } from 'lucide-react';
import { useState } from 'react';
import { EditableText } from '../lib/cmsContext.tsx';
import type { IssuedApiKey, MarketCategory } from '../types/market.ts';

export function DeveloperApiPortal() {
  const [businessName, setBusinessName] = useState('');
  const [tier, setTier] = useState<'starter' | 'growth' | 'enterprise'>('growth');
  const [issuedKey, setIssuedKey] = useState<IssuedApiKey | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [testMarket, setTestMarket] = useState<MarketCategory | ''>('gold');
  const [apiResponse, setApiResponse] = useState<string>('');
  const [testingApi, setTestingApi] = useState(false);
  const [deskImgErr, setDeskImgErr] = useState(false);

  async function handleIssueKey(e: React.FormEvent) {
    e.preventDefault();
    setKeyError(null);
    setIssuing(true);
    try {
      const res = await fetch('/api/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessName, tier }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKeyError(data.error || 'خطا در صدور کلید API');
        return;
      }
      setIssuedKey(data as IssuedApiKey);
    } catch {
      setKeyError('ارتباط با سرور صدور کلید برقرار نشد.');
    } finally {
      setIssuing(false);
    }
  }

  async function handleTestEndpoint() {
    setTestingApi(true);
    try {
      const query = testMarket ? `?market=${testMarket}` : '';
      const res = await fetch(`/api/v1/ticker${query}`, {
        headers: {
          'x-api-key': issuedKey?.key || 'nx_demo_public_key',
        },
      });
      const json = await res.json();
      setApiResponse(JSON.stringify(json, null, 2));
    } catch {
      setApiResponse('{"error": "Request failed"}');
    } finally {
      setTestingApi(false);
    }
  }

  function copyKey() {
    if (!issuedKey) return;
    navigator.clipboard.writeText(issuedKey.key).then(() => {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    });
  }

  return (
    <section id="developer-api" className="py-12 lg:py-16">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 space-y-6 flex flex-col justify-between">
            <div>
              <EditableText
                as="p"
                id="api.eyebrow"
                className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-2"
              />
              <EditableText
                as="h2"
                id="api.title"
                className="text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white tracking-tight mb-3"
              />
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                بیشترین درآمد پایدار یک پایانه مالی از فروش API به کسب‌وکارهاست. سایت‌های فروشگاه آنلاین طلا، ربات‌های تلگرام و اپلیکیشن‌های حسابداری می‌توانند کلید اختصاصی دریافت کنند و نرخ لحظه‌ای را در ساختار JSON استاندارد بگیرند.
              </p>
            </div>

            <form
              onSubmit={handleIssueKey}
              className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                ساخت کلید API آزمایشی (Sandbox / Live Key)
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="نام کسب‌وکار یا دامنه سایت..."
                  className="px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white focus:outline-none focus:border-[#D4A853]"
                />
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as 'starter' | 'growth' | 'enterprise')}
                  className="px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                >
                  <option value="starter">استارتر · ۶۰ درخواست/دقیقه (رایگان)</option>
                  <option value="growth">رشد · ۶۰۰ درخواست/دقیقه (۴۹۰ ت/ماه)</option>
                  <option value="enterprise">سازمانی · ۵۰۰۰ درخواست/دقیقه (۱.۹ م/ماه)</option>
                </select>
              </div>

              {keyError && <p className="text-xs text-rose-500">{keyError}</p>}

              <button
                type="submit"
                disabled={issuing}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>{issuing ? 'در حال صدور کلید...' : 'صدور کلید API فوری'}</span>
              </button>

              {issuedKey && (
                <div className="pt-3 border-t border-neutral-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      کلید صادرشده برای {issuedKey.businessName} ({issuedKey.rateLimitPerMin} req/min)
                    </div>
                    <div className="font-mono-num text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {issuedKey.key}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={copyKey}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey ? 'کپی شد' : 'کپی کلید'}</span>
                  </button>
                </div>
              )}
            </form>
          </div>

          {/* Right column: Institutional image + Live API Runner */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="relative h-52 rounded-xl overflow-hidden border border-neutral-200 dark:border-white/10 bg-[#10141A]">
              {!deskImgErr ? (
                <img
                  src="/src/assets/images/institutional_api_desk_1797282210028.jpg"
                  alt="ایستگاه توسعه و اتصال سرویس API نکسورا"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgErr(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-neutral-900" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute bottom-4 right-5 left-5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-white">آزمایشگر زنده وب‌سرویس JSON</div>
                  <div dir="ltr" className="font-mono-num text-xs text-neutral-300 text-left mt-0.5">
                    GET /api/v1/ticker
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-1 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={testMarket}
                  onChange={(e) => setTestMarket(e.target.value as MarketCategory | '')}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
                >
                  <option value="">همه بازارها (All)</option>
                  <option value="gold">طلا و سکه (gold)</option>
                  <option value="fx">ارزهای خارجی (fx)</option>
                  <option value="crypto">رمزارزها (crypto)</option>
                  <option value="tse">بورس ایران (tse)</option>
                </select>

                <button
                  type="button"
                  onClick={handleTestEndpoint}
                  disabled={testingApi}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{testingApi ? 'در حال فراخوانی...' : 'اجرای درخواست واقعی API'}</span>
                </button>
              </div>

              <pre
                dir="ltr"
                className="flex-1 min-h-[160px] max-h-[240px] overflow-auto p-3.5 rounded-lg bg-neutral-100 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/10 text-xs font-mono-num text-neutral-800 dark:text-neutral-200 text-left"
              >
                {apiResponse ||
                  '// روی دکمه «اجرای درخواست واقعی API» بزنید تا خروجی JSON واقعی سرور نکسورا را ببینید.'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
