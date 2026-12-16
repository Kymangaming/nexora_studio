import { CheckCircle2, ChevronDown, ChevronUp, Mail, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EditableText } from '../lib/cmsContext.tsx';
import type { NewsletterWeeklyReportPreview } from '../types/market.ts';

interface FooterNewsletterProps {
  defaultEmail?: string | null;
  onNotify?: (msg: string) => void;
}

interface SubscribeApiResponse {
  ok: boolean;
  alreadySubscribed: boolean;
  deliveryMode: 'sent' | 'preview_only' | 'failed';
  providerConfigured: boolean;
  activeSubscriberCount: number;
  reportPreview?: NewsletterWeeklyReportPreview;
  error?: string;
}

export function FooterNewsletter({ defaultEmail, onNotify }: FooterNewsletterProps) {
  const [email, setEmail] = useState(defaultEmail || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubscribeApiResponse | null>(null);
  const [showReportPreview, setShowReportPreview] = useState(false);

  useEffect(() => {
    if (defaultEmail && !email) {
      setEmail(defaultEmail);
    }
  }, [defaultEmail, email]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setError('لطفاً یک نشانی ایمیل معتبر وارد کنید.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = (await res.json()) as SubscribeApiResponse;
      if (!res.ok) {
        setError(data.error || 'خطا در ثبت عضویت خبرنامه.');
        return;
      }

      setResult(data);
      setShowReportPreview(true);
      if (data.alreadySubscribed) {
        onNotify?.('این نشانی پیش‌تر عضو خبرنامه هفتگی نکسورا بوده است.');
      } else if (data.deliveryMode === 'sent') {
        onNotify?.('عضویت انجام شد و نخستین گزارش هفتگی حباب طلا و ارز به ایمیل شما ارسال شد.');
      } else {
        onNotify?.('عضویت در خبرنامه هفتگی نکسورا ثبت شد و نخستین گزارش آماده گردید.');
      }
    } catch {
      setError('ارتباط با سرویس خبرنامه برقرار نشد. لطفاً دوباره تلاش کنید.');
    } finally {
      setSubmitting(false);
    }
  }

  const metrics = result?.reportPreview?.metrics;
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

  return (
    <div className="mb-8 pb-8 border-b border-neutral-200 dark:border-white/10">
      <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50/80 dark:bg-[#10141A] p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
              <Mail className="w-3.5 h-3.5" />
              <EditableText id="footer.newsletterBadge" />
            </div>
            <EditableText
              as="h3"
              id="footer.newsletterTitle"
              className="text-base sm:text-lg font-bold text-neutral-950 dark:text-white"
            />
            <EditableText
              as="p"
              id="footer.newsletterDesc"
              className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed"
            />
          </div>

          <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <label htmlFor="footer-newsletter-email" className="sr-only">
                نشانی ایمیل
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                required
                className="flex-1 px-3.5 py-2.5 text-sm font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#090B0E] text-neutral-950 dark:text-white text-left focus:outline-none focus:border-[#D4A853]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'در حال ثبت...' : <EditableText id="footer.newsletterButton" />}</span>
              </button>
            </div>
            {error && <p className="text-xs text-rose-500">{error}</p>}
          </form>
        </div>

        {result && (
          <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {result.alreadySubscribed
                    ? 'این نشانی هم‌اکنون در خبرنامه هفتگی نکسورا فعال است.'
                    : result.deliveryMode === 'sent'
                      ? 'عضویت ثبت شد و نخستین گزارش هفتگی حباب طلا و ارز به ایمیل شما ارسال شد.'
                      : result.deliveryMode === 'failed'
                        ? 'عضویت در خبرنامه ثبت شد، اما ارسال ایمیل با خطای موقت سرویس‌دهنده مواجه شد.'
                        : 'عضویت شما ثبت شد و نخستین گزارش هفتگی آماده گردید (برای ارسال مستقیم به ایمیل، تنظیمات SMTP یا Resend در سرور لازم است).'}
                </span>
              </div>

              {result.reportPreview && (
                <button
                  type="button"
                  onClick={() => setShowReportPreview((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A742B] dark:text-[#D4A853] hover:underline cursor-pointer"
                >
                  <span>{showReportPreview ? 'بستن پیش‌نمایش گزارش' : 'مشاهده نسخه گزارش اول'}</span>
                  {showReportPreview ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            {showReportPreview && result.reportPreview && metrics && (
              <div className="rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#090B0E] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-950 dark:text-white">
                    {result.reportPreview.subject}
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    {metrics.reportDateFa}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-[#10141A] border border-neutral-200/70 dark:border-white/10">
                    <div className="text-[11px] text-neutral-500">دلار آزاد</div>
                    <div className="font-mono-num font-bold text-neutral-950 dark:text-white mt-0.5">
                      {fmt(metrics.usdToman)} تومان
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-[#10141A] border border-neutral-200/70 dark:border-white/10">
                    <div className="text-[11px] text-neutral-500">طلای ۱۸ عیار</div>
                    <div className="font-mono-num font-bold text-[#9A742B] dark:text-[#D4A853] mt-0.5">
                      {fmt(metrics.gold18kToman)} تومان
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-[#10141A] border border-neutral-200/70 dark:border-white/10">
                    <div className="text-[11px] text-neutral-500">سکه امامی</div>
                    <div className="font-mono-num font-bold text-neutral-950 dark:text-white mt-0.5">
                      {fmt(metrics.emamiCoinToman)} تومان
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-neutral-50 dark:bg-[#10141A] border border-neutral-200/70 dark:border-white/10">
                    <div className="text-[11px] text-neutral-500">حباب واقعی سکه</div>
                    <div
                      className={`font-mono-num font-bold mt-0.5 ${
                        metrics.emamiBubblePct >= 16
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {metrics.emamiBubblePct >= 0 ? '+' : ''}
                      {metrics.emamiBubblePct}%
                    </div>
                  </div>
                </div>

                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {result.reportPreview.analysisNote}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
