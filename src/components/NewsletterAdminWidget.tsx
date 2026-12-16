import { Calendar, Mail, RefreshCw, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../lib/firebase.ts';
import type { NewsletterDispatchLog, NewsletterStatusResponse } from '../types/market.ts';
import { formatPersianTime } from '../utils/formatters.ts';

interface NewsletterAdminWidgetProps {
  onNotify: (msg: string) => void;
}

const WEEKDAY_LABELS: { value: number; label: string }[] = [
  { value: 6, label: 'شنبه' },
  { value: 0, label: 'یکشنبه' },
  { value: 1, label: 'دوشنبه' },
  { value: 2, label: 'سه‌شنبه' },
  { value: 3, label: 'چهارشنبه' },
  { value: 4, label: 'پنج‌شنبه' },
  { value: 5, label: 'جمعه' },
];

const KIND_LABELS: Record<NewsletterDispatchLog['kind'], string> = {
  welcome_report: 'خوش‌آمد و گزارش اول',
  weekly_digest: 'ارسال هفتگی',
  test_digest: 'تست مدیر',
};

export function NewsletterAdminWidget({ onNotify }: NewsletterAdminWidgetProps) {
  const [status, setStatus] = useState<NewsletterStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingAuto, setSavingAuto] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);
  const [weeklyAutoEnabled, setWeeklyAutoEnabled] = useState(true);
  const [dayOfWeek, setDayOfWeek] = useState(5);
  const [hourTehran, setHourTehran] = useState(9);
  const [testEmail, setTestEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await adminFetch('/api/admin/newsletter/status');
      if (!res.ok) throw new Error('Newsletter status failed');
      const json = (await res.json()) as NewsletterStatusResponse;
      setStatus(json);
      setWeeklyAutoEnabled(json.automation.weeklyAutoEnabled);
      setDayOfWeek(json.automation.dayOfWeek);
      setHourTehran(json.automation.hourTehran);
    } catch {
      setError('خطا در دریافت وضعیت خبرنامه ایمیلی.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus(false);
  }, [loadStatus]);

  async function handleSaveAutomation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavingAuto(true);
    try {
      const res = await adminFetch('/api/admin/newsletter/automation', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weeklyAutoEnabled, dayOfWeek, hourTehran }),
      });
      if (!res.ok) {
        setError('ذخیره زمان‌بندی خبرنامه ناموفق بود.');
        return;
      }
      onNotify('زمان‌بندی ارسال خودکار هفتگی خبرنامه ایمیلی ذخیره شد.');
      await loadStatus(true);
    } catch {
      setError('خطا در ارتباط با سرور برای ذخیره زمان‌بندی خبرنامه.');
    } finally {
      setSavingAuto(false);
    }
  }

  async function handleSendNow(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSendingNow(true);
    try {
      const res = await adminFetch('/api/admin/newsletter/send-now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testEmail: testEmail.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'ارسال گزارش خبرنامه ناموفق بود.');
        await loadStatus(true);
        return;
      }
      if (testEmail.trim()) {
        onNotify(
          json.deliveryMode === 'sent'
            ? 'گزارش هفتگی آزمایشی به ایمیل مورد نظر ارسال شد.'
            : 'گزارش آزمایشی تولید و در تاریخچه ثبت شد (برای ارسال واقعی SMTP/Resend را تنظیم کنید).'
        );
      } else {
        onNotify(
          json.providerConfigured
            ? `گزارش هفتگی برای ${json.sentCount} مشترک ارسال شد.`
            : `گزارش هفتگی برای ${json.totalTargeted} مشترک ثبت و آماده پیش‌نمایش شد.`
        );
      }
      await loadStatus(true);
    } catch {
      setError('خطا در ارسال گزارش هفتگی خبرنامه.');
    } finally {
      setSendingNow(false);
    }
  }

  return (
    <section
      aria-label="مدیریت خبرنامه ایمیلی و گزارش هفتگی"
      className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] flex items-center justify-center shrink-0">
            <Mail className="w-4 h-4 text-[#9A742B] dark:text-[#D4A853]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-neutral-950 dark:text-white text-sm sm:text-base">
                خبرنامه ایمیلی و گزارش خودکار هفتگی حباب طلا و ارز
              </h3>
              {!loading && status && (
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                    status.configured
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {status.providerLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              ارسال فوری نخستین گزارش به مشترکین جدید از فوتر و زمان‌بندی خودکار گزارش هفتگی برای اعضای فعال
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadStatus(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>بروزرسانی وضعیت</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !status ? (
        <div className="h-28 rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Schedule & Stats */}
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                <div className="text-[11px] text-neutral-500">مشترکین فعال</div>
                <div className="font-mono-num text-lg font-bold text-neutral-950 dark:text-white mt-0.5 text-right">
                  {status?.activeSubscriberCount ?? 0}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                <div className="text-[11px] text-neutral-500">کل ثبت‌نام‌ها</div>
                <div className="font-mono-num text-lg font-bold text-neutral-950 dark:text-white mt-0.5 text-right">
                  {status?.totalSubscriberCount ?? 0}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                <div className="text-[11px] text-neutral-500">آخرین ارسال هفتگی</div>
                <div className="font-mono-num text-xs font-semibold text-neutral-950 dark:text-white mt-1.5 text-right">
                  {status?.automation.lastWeeklyBroadcastAt
                    ? formatPersianTime(status.automation.lastWeeklyBroadcastAt)
                    : 'هنوز انجام نشده'}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSaveAutomation}
              className="p-4 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-white">
                <Calendar className="w-3.5 h-3.5 text-[#D4A853]" />
                <span>زمان‌بندی ارسال خودکار هفتگی (ساعت تهران)</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white"
                >
                  {WEEKDAY_LABELS.map((d) => (
                    <option key={d.value} value={d.value}>
                      هر {d.label}
                    </option>
                  ))}
                </select>
                <select
                  value={hourTehran}
                  onChange={(e) => setHourTehran(Number(e.target.value))}
                  className="px-3 py-2 text-xs font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white"
                >
                  {[8, 9, 10, 12, 16, 18, 20].map((h) => (
                    <option key={h} value={h}>
                      ساعت {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={weeklyAutoEnabled}
                    onChange={(e) => setWeeklyAutoEnabled(e.target.checked)}
                    className="accent-[#D4A853]"
                  />
                  <span>ارسال خودکار هفتگی فعال باشد</span>
                </label>

                <button
                  type="submit"
                  disabled={savingAuto}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#D4A853]/50 text-[#9A742B] dark:text-[#D4A853] hover:bg-[#D4A853]/10 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingAuto ? 'در حال ذخیره...' : 'ذخیره زمان‌بندی'}
                </button>
              </div>
            </form>

            {!status?.configured && (
              <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                برای تحویل ایمیل‌ها در صندوق ورودی مشترکین، متغیر <span dir="ltr" className="font-mono-num">RESEND_API_KEY</span> یا تنظیمات <span dir="ltr" className="font-mono-num">SMTP_HOST / SMTP_USER / SMTP_PASS</span> را در بخش Secrets سرور وارد کنید.
              </div>
            )}
          </div>

          {/* Manual Send & Logs */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleSendNow}
              className="p-4 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] space-y-3"
            >
              <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                ارسال فوری گزارش هفتگی یا تست ایمیل
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="email"
                  dir="ltr"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="test@domain.com (خالی = ارسال به همه مشترکین)"
                  className="flex-1 px-3 py-2 text-xs font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white text-left focus:outline-none focus:border-[#D4A853]"
                />
                <button
                  type="submit"
                  disabled={sendingNow}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingNow ? 'در حال ارسال...' : testEmail.trim() ? 'ارسال تست' : 'ارسال به همه'}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                آخرین ارسال‌ها و مشترکین
              </div>
              {status?.recentDispatches && status.recentDispatches.length > 0 ? (
                <div className="divide-y divide-neutral-200 dark:divide-white/10 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                  {status.recentDispatches.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-semibold ${
                              item.status === 'sent'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : item.status === 'preview_only'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {item.status === 'sent'
                              ? 'ارسال موفق'
                              : item.status === 'preview_only'
                                ? 'پیش‌نمایش ثبت‌شده'
                                : 'ناموفق'}
                          </span>
                          <span className="text-[11px] text-[#9A742B] dark:text-[#D4A853]">
                            {KIND_LABELS[item.kind]}
                          </span>
                          <span dir="ltr" className="font-mono-num text-[11px] text-neutral-500">
                            {item.targetMaskedEmail}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate mt-0.5">
                          {item.errorMessage ? item.errorMessage : item.subject}
                        </p>
                      </div>
                      <span className="font-mono-num text-[11px] text-neutral-400 shrink-0">
                        {formatPersianTime(item.sentAt)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-xs text-neutral-500 dark:text-neutral-400">
                  هنوز عضوی در خبرنامه ایمیلی ثبت‌نام نکرده است.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
