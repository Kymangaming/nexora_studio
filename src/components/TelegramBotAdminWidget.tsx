import { Check, Clock, Copy, Link2, RefreshCw, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../lib/firebase.ts';
import type { TelegramDispatchLog, TelegramStatusResponse } from '../types/market.ts';
import { formatPersianTime } from '../utils/formatters.ts';

interface TelegramBotAdminWidgetProps {
  onNotify: (msg: string) => void;
}

const DISPATCH_KIND_LABEL: Record<TelegramDispatchLog['kind'], string> = {
  test_brief: 'تست زنده',
  webhook_reply: 'پاسخ دستور',
  scheduled_brief: 'زمان‌بندی کانال',
  user_alert: 'هشدار کاربر',
};

export function TelegramBotAdminWidget({ onNotify }: TelegramBotAdminWidgetProps) {
  const [status, setStatus] = useState<TelegramStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [registeringHook, setRegisteringHook] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [savingAuto, setSavingAuto] = useState(false);
  const [testChatId, setTestChatId] = useState('');
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [autoChatId, setAutoChatId] = useState('');
  const [includeSiteCta, setIncludeSiteCta] = useState(true);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setChecking(true);
    try {
      const res = await adminFetch('/api/admin/telegram/status');
      if (!res.ok) throw new Error('Status fetch failed');
      const json = (await res.json()) as TelegramStatusResponse;
      setStatus(json);
      if (json.automation) {
        setAutoEnabled(json.automation.autoBroadcastEnabled);
        setIntervalMinutes(json.automation.intervalMinutes);
        setAutoChatId(json.automation.targetChatId);
        setIncludeSiteCta(json.automation.includeSiteCta);
      }
    } catch {
      setActionError('خطا در دریافت وضعیت اتصال ربات تلگرام.');
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadStatus(false);
  }, [loadStatus]);

  async function handleRegisterWebhook() {
    setActionError(null);
    setRegisteringHook(true);
    try {
      const res = await adminFetch('/api/admin/telegram/webhook', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || 'ثبت وب‌هوک ناموفق بود.');
        return;
      }
      onNotify('وب‌هوک ربات تلگرام با موفقیت روی آدرس پایانه ثبت شد.');
      await loadStatus(true);
    } catch {
      setActionError('ارتباط با سرور برای ثبت وب‌هوک برقرار نشد.');
    } finally {
      setRegisteringHook(false);
    }
  }

  async function handleSendTestSignal(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setSendingTest(true);
    try {
      const res = await adminFetch('/api/admin/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: testChatId.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || 'ارسال پیام آزمایشی ناموفق بود.');
        await loadStatus(true);
        return;
      }
      onNotify('سیگنال لحظه‌ای نرخ‌ها با موفقیت به تلگرام ارسال شد.');
      await loadStatus(true);
    } catch {
      setActionError('ارتباط با سرویس تست ارسال تلگرام برقرار نشد.');
      await loadStatus(true);
    } finally {
      setSendingTest(false);
    }
  }

  async function handleSaveAutomation(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setSavingAuto(true);
    try {
      const res = await adminFetch('/api/admin/telegram/automation', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoBroadcastEnabled: autoEnabled,
          intervalMinutes,
          targetChatId: autoChatId.trim(),
          includeSiteCta,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || 'ذخیره تنظیمات انتشار خودکار ناموفق بود.');
        return;
      }
      onNotify('تنظیمات انتشار خودکار کانال تلگرام ذخیره شد.');
      await loadStatus(true);
    } catch {
      setActionError('ارتباط با سرور برای ذخیره اتوماسیون برقرار نشد.');
    } finally {
      setSavingAuto(false);
    }
  }

  function copyWebhookUrl() {
    if (!status?.webhookEndpoint) return;
    navigator.clipboard.writeText(status.webhookEndpoint).then(() => {
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    });
  }

  const isBotOnline = Boolean(status?.configured && status.bot && !status.error);
  const isWebhookBound = Boolean(
    status?.webhook?.url &&
      status.webhookEndpoint &&
      status.webhook.url.replace(/\/+$/, '') === status.webhookEndpoint.replace(/\/+$/, '')
  );

  return (
    <section
      aria-label="وضعیت اتصال و تست زنده ربات تلگرام"
      className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] flex items-center justify-center shrink-0">
            <Send className="w-4 h-4 text-[#9A742B] dark:text-[#D4A853]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-neutral-950 dark:text-white text-sm sm:text-base">
                ربات تلگرام نکسورا و سلامت وب‌هوک
              </span>
              {loading ? (
                <span className="text-neutral-500">در حال بررسی...</span>
              ) : !status?.configured ? (
                <span className="px-2 py-0.5 rounded-md font-medium bg-amber-500/15 text-amber-700 dark:text-amber-400">
                  در انتظار تنظیم توکن سرور
                </span>
              ) : isBotOnline ? (
                <span className="px-2 py-0.5 rounded-md font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  متصل · @{status.bot?.username}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md font-medium bg-rose-500/15 text-rose-600 dark:text-rose-400">
                  خطای اتصال
                </span>
              )}
              {status?.latencyMs !== null && status?.latencyMs !== undefined && (
                <span className="font-mono-num text-[11px] text-neutral-500 dark:text-neutral-400">
                  {status.latencyMs}ms
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              پایش مستقیم وضعیت Webhook، بررسی صف پیام‌ها، ارسال زمان‌بندی‌شده به کانال و گزارش لحظه‌ای طلا و ارز (بدون انجام معامله)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadStatus(true)}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>بررسی سلامت</span>
          </button>

          <button
            type="button"
            onClick={handleRegisterWebhook}
            disabled={registeringHook || !status?.configured}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white hover:border-[#D4A853] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Link2 className="w-3.5 h-3.5 text-[#D4A853]" />
            <span>{registeringHook ? 'در حال ثبت...' : 'همگام‌سازی وب‌هوک'}</span>
          </button>
        </div>
      </div>

      {/* Diagnostic / Action Error Banner */}
      {(status?.error || actionError) && (
        <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
          {actionError || status?.error}
        </div>
      )}

      {loading && !status ? (
        <div className="h-32 rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Right Column: Webhook Telemetry & Scheduled Channel Broadcast */}
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">وضعیت وب‌هوک</div>
                <div
                  className={`text-xs font-bold mt-1 ${
                    isWebhookBound
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {isWebhookBound
                    ? 'متصل به پایانه'
                    : status?.webhook?.url
                      ? 'آدرس متفاوت'
                      : 'ثبت‌نشده'}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">صف انتظار پیام</div>
                <div className="font-mono-num text-sm font-bold text-neutral-950 dark:text-white mt-1 text-right">
                  {status?.webhook?.pendingUpdateCount ?? 0}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">آخرین بررسی</div>
                <div className="font-mono-num text-xs font-semibold text-neutral-950 dark:text-white mt-1 text-right">
                  {status?.checkedAt ? formatPersianTime(status.checkedAt) : '--:--'}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>آدرس Webhook دستورات (/start، /price، /gold، /usd، /crypto، /id)</span>
                <button
                  type="button"
                  onClick={copyWebhookUrl}
                  className="inline-flex items-center gap-1 text-[#9A742B] dark:text-[#D4A853] hover:underline cursor-pointer"
                >
                  {copiedWebhook ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedWebhook ? 'کپی شد' : 'کپی آدرس'}</span>
                </button>
              </div>
              <div
                dir="ltr"
                className="font-mono-num text-xs text-neutral-800 dark:text-neutral-200 truncate text-left"
              >
                {status?.webhookEndpoint}
              </div>

              {status?.webhook?.lastErrorMessage && (
                <div className="pt-2 border-t border-neutral-200 dark:border-white/10 text-[11px] text-rose-600 dark:text-rose-400">
                  آخرین خطای گزارش‌شده تلگرام: {status.webhook.lastErrorMessage}
                </div>
              )}

              {!status?.configured && (
                <div className="pt-2 border-t border-neutral-200 dark:border-white/10 text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  برای فعال‌سازی اتصال واقعی ربات، متغیر <span dir="ltr" className="font-mono-num">TELEGRAM_BOT_TOKEN</span> (و در صورت نیاز <span dir="ltr" className="font-mono-num">TELEGRAM_ADMIN_CHAT_ID</span>) را در بخش Secrets سرور تنظیم کنید.
                </div>
              )}
            </div>

            {/* Scheduled Auto-Broadcast Settings */}
            <form
              onSubmit={handleSaveAutomation}
              className="p-4 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-white">
                  <Clock className="w-3.5 h-3.5 text-[#D4A853]" />
                  <span>انتشار زمان‌بندی‌شده نرخ در کانال تلگرام</span>
                </div>
                {status?.automation?.lastAutoBroadcastAt && (
                  <span className="font-mono-num text-[11px] text-neutral-500">
                    آخرین ارسال: {formatPersianTime(status.automation.lastAutoBroadcastAt)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  dir="ltr"
                  value={autoChatId}
                  onChange={(e) => setAutoChatId(e.target.value)}
                  placeholder="@nexora_channel یا شناسه چت"
                  className="px-3 py-2 text-xs font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white text-left focus:outline-none focus:border-[#D4A853]"
                />
                <select
                  value={intervalMinutes}
                  onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                  className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white"
                >
                  <option value={15}>هر ۱۵ دقیقه</option>
                  <option value={30}>هر ۳۰ دقیقه</option>
                  <option value={60}>هر ۱ ساعت</option>
                  <option value={180}>هر ۳ ساعت</option>
                  <option value={360}>هر ۶ ساعت</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-700 dark:text-neutral-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoEnabled}
                      onChange={(e) => setAutoEnabled(e.target.checked)}
                      className="accent-[#D4A853]"
                    />
                    <span>ارسال خودکار فعال</span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSiteCta}
                      onChange={(e) => setIncludeSiteCta(e.target.checked)}
                      className="accent-[#D4A853]"
                    />
                    <span>لینک بازگشت به سایت</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingAuto}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-[#D4A853]/50 text-[#9A742B] dark:text-[#D4A853] hover:bg-[#D4A853]/10 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingAuto ? 'در حال ذخیره...' : 'ذخیره زمان‌بندی'}
                </button>
              </div>
            </form>
          </div>

          {/* Left Column: Live Signal Dispatch Tester + Recent Dispatches */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleSendTestSignal}
              className="p-4 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="tg-test-chat"
                  className="text-xs font-semibold text-neutral-900 dark:text-white"
                >
                  تست زنده ارسال گزارش نرخ و حباب به تلگرام
                </label>
                {status?.defaultChatConfigured && (
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    کانال پیش‌فرض سرور فعال است
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="tg-test-chat"
                  type="text"
                  dir="ltr"
                  value={testChatId}
                  onChange={(e) => setTestChatId(e.target.value)}
                  placeholder={
                    status?.defaultChatConfigured
                      ? '@channel or chat_id (optional)'
                      : '@nexora_channel یا شناسه عددی چت'
                  }
                  className="flex-1 px-3 py-2 text-xs font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] text-neutral-900 dark:text-white text-left focus:outline-none focus:border-[#D4A853]"
                />
                <button
                  type="submit"
                  disabled={sendingTest || !status?.configured}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingTest ? 'در حال ارسال...' : 'ارسال تست زنده'}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                تاریخچه ارسال‌های اخیر ربات
              </div>
              {status?.recentDispatches && status.recentDispatches.length > 0 ? (
                <div className="divide-y divide-neutral-200 dark:divide-white/10 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
                  {status.recentDispatches.slice(0, 5).map((item) => (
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
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {item.status === 'sent' ? 'ارسال موفق' : 'ناموفق'}
                          </span>
                          <span className="text-[11px] text-[#9A742B] dark:text-[#D4A853]">
                            {DISPATCH_KIND_LABEL[item.kind] ?? item.kind}
                          </span>
                          <span dir="ltr" className="font-mono-num text-[11px] text-neutral-500">
                            {item.targetChatId}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate mt-0.5">
                          {item.errorMessage ? item.errorMessage : item.summary}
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
                  هنوز ارسال آزمایشی یا پاسخ وب‌هوکی ثبت نشده است.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
