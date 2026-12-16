import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CheckoutOrder,
  SubscriptionPlansConfig,
  SubscriptionTier,
} from '../types/market.ts';
import { formatToman } from '../utils/formatters.ts';

interface CheckoutModalProps {
  isOpen: boolean;
  mode: 'checkout' | 'manage';
  planName: string;
  planTierTarget?: 'pro' | 'business' | 'creator';
  amountToman?: number;
  priceLabel: string;
  billing: 'monthly' | 'annual';
  currentTier: SubscriptionTier;
  activeOrder: CheckoutOrder | null;
  plansConfig?: SubscriptionPlansConfig;
  defaultContact?: string;
  onClose: () => void;
  onSuccessActivate: (order: CheckoutOrder) => Promise<void> | void;
  onCheckOrderStatus?: (invoiceId: string) => Promise<CheckoutOrder | null>;
  onDiscardPendingOrder?: () => void;
  onCancelSubscription?: () => Promise<void> | void;
  onSwitchToBusinessUpgrade?: () => void;
}

export function CheckoutModal({
  isOpen,
  mode,
  planName,
  planTierTarget,
  amountToman,
  priceLabel,
  billing,
  currentTier,
  activeOrder,
  plansConfig,
  defaultContact = '',
  onClose,
  onSuccessActivate,
  onCheckOrderStatus,
  onDiscardPendingOrder,
  onCancelSubscription,
  onSwitchToBusinessUpgrade,
}: CheckoutModalProps) {
  const [contact, setContact] = useState(defaultContact);
  const [selectedBilling, setSelectedBilling] = useState<'monthly' | 'annual'>(billing);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<CheckoutOrder | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setSelectedBilling(billing);
  }, [billing, isOpen]);

  useEffect(() => {
    if (defaultContact && !contact) {
      setContact(defaultContact);
    }
  }, [defaultContact, contact]);

  const ownerHandle =
    String(
      completedOrder?.ownerTelegramHandle ||
        activeOrder?.ownerTelegramHandle ||
        plansConfig?.ownerTelegramHandle ||
        'Named_kian'
    )
      .trim()
      .replace(/^@+/, '') || 'Named_kian';

  const pricingInfo = useMemo(() => {
    if (plansConfig && (planTierTarget === 'pro' || planTierTarget === 'business')) {
      const monthlyRate =
        planTierTarget === 'business'
          ? selectedBilling === 'annual'
            ? plansConfig.businessAnnualMonthlyToman
            : plansConfig.businessMonthlyToman
          : selectedBilling === 'annual'
            ? plansConfig.proAnnualMonthlyToman
            : plansConfig.proMonthlyToman;
      const totalPayable = selectedBilling === 'annual' ? monthlyRate * 12 : monthlyRate;
      return {
        monthlyRate,
        totalPayable,
        supportsCycleToggle: true,
      };
    }

    const fallbackTotal = Number(amountToman || 0);
    const fallbackMonthly =
      selectedBilling === 'annual' && fallbackTotal > 0
        ? Math.round(fallbackTotal / 12)
        : fallbackTotal;
    return {
      monthlyRate: fallbackMonthly,
      totalPayable: fallbackTotal,
      supportsCycleToggle: false,
    };
  }, [plansConfig, planTierTarget, selectedBilling, amountToman]);

  if (!isOpen) return null;

  const pendingMatchingOrder =
    !completedOrder &&
    activeOrder &&
    activeOrder.status === 'pending' &&
    mode === 'checkout'
      ? activeOrder
      : null;

  const displayOrder = completedOrder || pendingMatchingOrder;
  const isManageMode =
    mode === 'manage' && !displayOrder && currentTier !== 'free';

  function buildOrderTelegramText(order: CheckoutOrder): string {
    if (order.telegramMessage) return order.telegramMessage;
    const cycleLabel = order.billingCycle === 'annual' ? 'سالانه (۱۲ ماهه)' : 'ماهانه';
    const amountLabel =
      order.amountToman && order.amountToman > 0
        ? `${formatToman(order.amountToman)} تومان`
        : priceLabel;
    return [
      'سلام، درخواست خرید و فعال‌سازی اشتراک NEXORA دارم:',
      `• اشتراک درخواستی: ${order.planName}`,
      `• دوره: ${cycleLabel}`,
      `• مبلغ قابل پرداخت: ${amountLabel}`,
      `• کد پیگیری سفارش: ${order.invoiceId}`,
      `• مشخصات خریدار: ${order.contact}`,
    ].join('\n');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    if (!contact.trim() || contact.trim().length < 3) {
      setError('لطفاً شماره موبایل، ایمیل یا آیدی تلگرام معتبر وارد کنید.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planName,
          tier: planTierTarget,
          billingCycle: selectedBilling,
          amountToman: pricingInfo.totalPayable || amountToman,
          contact: contact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError((data as { error?: string }).error || 'خطا در ثبت سفارش اشتراک');
        return;
      }
      const order = data as CheckoutOrder;
      setCompletedOrder(order);
      await onSuccessActivate(order);
    } catch {
      setError('خطا در برقراری ارتباط با سرور ثبت سفارش.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyActivation(invoiceId: string) {
    if (!onCheckOrderStatus) return;
    setCheckingStatus(true);
    setStatusMessage(null);
    try {
      const updated = await onCheckOrderStatus(invoiceId);
      if (!updated) {
        setStatusMessage('دریافت وضعیت سفارش ممکن نشد. دوباره تلاش کنید.');
        return;
      }
      if (updated.status === 'activated') {
        setCompletedOrder(updated);
        setStatusMessage('اشتراک شما تایید و فعال شده است.');
      } else if (updated.status === 'cancelled') {
        setStatusMessage('این سفارش لغو شده است. می‌توانید سفارش جدید ثبت کنید.');
      } else {
        setStatusMessage(
          `سفارش هنوز در انتظار تایید مدیر (@${ownerHandle}) است. پس از ارسال پیام و تایید، دوباره بررسی کنید.`
        );
      }
    } finally {
      setCheckingStatus(false);
    }
  }

  async function handleCancel() {
    if (!onCancelSubscription) return;
    setCancelling(true);
    try {
      await onCancelSubscription();
      handleClose();
    } finally {
      setCancelling(false);
    }
  }

  function handleClose() {
    setCompletedOrder(null);
    setError(null);
    setStatusMessage(null);
    onClose();
  }

  function copyTelegramHandle() {
    navigator.clipboard.writeText(`@${ownerHandle}`).then(() => {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    });
  }

  function copyOrderMessage(msg: string) {
    navigator.clipboard.writeText(msg).then(() => {
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-[#10141A] p-6 space-y-5 shadow-2xl my-auto">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-neutral-200 dark:border-white/10">
          <h3 className="text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            {isManageMode && <Crown className="w-4 h-4 text-[#D4A853]" />}
            <span>
              {isManageMode
                ? 'مدیریت اشتراک فعلی شما'
                : displayOrder
                  ? displayOrder.status === 'activated'
                    ? 'اشتراک فعال شد'
                    : 'ارسال سفارش خرید به تلگرام مدیر'
                  : `خرید اشتراک ${planName}`}
            </span>
          </h3>
          <button
            type="button"
            onClick={handleClose}
            aria-label="بستن پنجره"
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isManageMode ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-600 dark:text-neutral-300">طرح فعال فعلی:</span>
                <span className="font-bold text-neutral-950 dark:text-white">
                  {currentTier === 'business'
                    ? 'میز تجاری (Business Desk)'
                    : 'نکسورا پرو (Pro)'}
                </span>
              </div>
              {activeOrder && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600 dark:text-neutral-300">شماره فاکتور:</span>
                    <span className="font-mono-num font-semibold text-[#9A742B] dark:text-[#D4A853]">
                      {activeOrder.invoiceId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600 dark:text-neutral-300">دوره و مبلغ:</span>
                    <span className="font-mono-num text-neutral-900 dark:text-white">
                      {activeOrder.billingCycle === 'annual' ? 'سالانه' : 'ماهانه'}
                      {activeOrder.amountToman
                        ? ` · ${formatToman(activeOrder.amountToman)} تومان`
                        : ''}
                    </span>
                  </div>
                </>
              )}
            </div>

            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-300">
              <li>• دیده‌بان نامحدود و هشدار لحظه‌ای تلگرام فعال است.</li>
              <li>• خروجی اکسل/CSV پورتفو و مقایسه بازه‌های زمانی باز است.</li>
              {currentTier === 'business' && (
                <li>• ابزارک اختصاصی با لوگو و رنگ مشتری در بخش خدمات تجاری فعال است.</li>
              )}
            </ul>

            <div className="flex flex-col gap-2.5 pt-2">
              {currentTier === 'pro' && onSwitchToBusinessUpgrade && (
                <button
                  type="button"
                  onClick={onSwitchToBusinessUpgrade}
                  className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer"
                >
                  ارتقا به میز تجاری (White-Label و API سازمانی)
                </button>
              )}

              {onCancelSubscription && (
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={cancelling}
                  className="w-full py-2.5 px-4 text-xs font-medium rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {cancelling ? 'در حال لغو...' : 'لغو اشتراک و بازگشت به پلن رایگان'}
                </button>
              )}
            </div>
          </div>
        ) : displayOrder && displayOrder.status === 'activated' ? (
          <div className="py-4 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
            <div>
              <h4 className="text-base font-bold text-neutral-950 dark:text-white">
                اشتراک با موفقیت فعال شد
              </h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                شماره پیگیری: <span className="font-mono-num">{displayOrder.invoiceId}</span>
              </p>
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              تمامی امکانات اشتراک «{displayOrder.planName}» در پایانه NEXORA برای شما فعال شده است.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] cursor-pointer"
            >
              بازگشت به پایانه
            </button>
          </div>
        ) : displayOrder ? (
          (() => {
            const msgText = buildOrderTelegramText(displayOrder);
            const tMeHref = `https://t.me/${encodeURIComponent(ownerHandle)}?text=${encodeURIComponent(msgText)}`;

            return (
              <div className="space-y-4">
                {/* Pending Notice & Owner Telegram Handle */}
                <div className="p-4 rounded-xl border border-[#D4A853]/45 bg-[#D4A853]/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9A742B] dark:text-[#D4A853]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>سفارش ثبت شد · کد پیگیری:</span>
                    </span>
                    <span className="font-mono-num text-xs font-bold text-neutral-950 dark:text-white">
                      {displayOrder.invoiceId}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D4A853]/25">
                    <div className="text-xs text-neutral-700 dark:text-neutral-200">
                      آیدی تلگرام جهت پرداخت و فعال‌سازی:
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        dir="ltr"
                        className="font-mono-num text-sm font-extrabold text-neutral-950 dark:text-white px-2.5 py-1 rounded-md bg-white/80 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/15"
                      >
                        @{ownerHandle}
                      </span>
                      <button
                        type="button"
                        onClick={copyTelegramHandle}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#10141A] text-neutral-800 dark:text-neutral-200 cursor-pointer"
                      >
                        {copiedId ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId ? 'کپی شد' : 'کپی آیدی'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Order Summary Card */}
                <div className="grid grid-cols-2 gap-2.5 text-xs p-3.5 rounded-lg bg-neutral-100 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/10">
                  <div>
                    <span className="text-neutral-500 block">طرح انتخابی:</span>
                    <span className="font-bold text-neutral-950 dark:text-white">
                      {displayOrder.planName}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">مبلغ قابل پرداخت:</span>
                    <span className="font-mono-num font-bold text-[#9A742B] dark:text-[#D4A853]">
                      {displayOrder.amountToman
                        ? `${formatToman(displayOrder.amountToman)} تومان`
                        : priceLabel}
                    </span>
                  </div>
                </div>

                {/* Ready-to-Send Telegram Message Preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                      متن آماده پیام سفارش (برای ارسال به @{ownerHandle}):
                    </span>
                    <button
                      type="button"
                      onClick={() => copyOrderMessage(msgText)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9A742B] dark:text-[#D4A853] hover:underline cursor-pointer"
                    >
                      {copiedMsg ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedMsg ? 'متن پیام کپی شد' : 'کپی متن پیام'}</span>
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed p-3.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-800 dark:text-neutral-200 select-all">
                    {msgText}
                  </pre>
                </div>

                {statusMessage && (
                  <p className="text-xs px-3 py-2 rounded-lg bg-neutral-100 dark:bg-white/5 text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    {statusMessage}
                  </p>
                )}

                {/* Primary Telegram Deep Link + Verify + Discard */}
                <div className="space-y-2.5">
                  <a
                    href={tMeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-bold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>ارسال مستقیم پیام در تلگرام به @{ownerHandle}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerifyActivation(displayOrder.invoiceId)}
                      disabled={checkingStatus}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/5 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                      <span>{checkingStatus ? 'در حال بررسی...' : 'بررسی وضعیت تایید اشتراک'}</span>
                    </button>

                    {onDiscardPendingOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          setCompletedOrder(null);
                          setStatusMessage(null);
                          onDiscardPendingOrder();
                        }}
                        className="py-2 px-3 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                      >
                        ثبت سفارش با پلن یا مشخصات جدید
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Cycle Switcher */}
            {pricingInfo.supportsCycleToggle && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-neutral-100 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedBilling('monthly')}
                  className={`py-2 rounded-md font-medium cursor-pointer transition-colors ${
                    selectedBilling === 'monthly'
                      ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  دوره ماهانه
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedBilling('annual')}
                  className={`py-2 rounded-md font-medium cursor-pointer transition-colors ${
                    selectedBilling === 'annual'
                      ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  سالانه (به‌صرفه‌تر)
                </button>
              </div>
            )}

            {/* Pricing Breakdown */}
            <div className="p-4 rounded-lg bg-neutral-100 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">طرح انتخابی:</span>
                <span className="font-bold text-neutral-950 dark:text-white">{planName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">
                  تعرفه {selectedBilling === 'annual' ? 'معادل ماهانه' : 'ماهانه'}:
                </span>
                <span className="font-mono-num text-neutral-900 dark:text-white">
                  {pricingInfo.monthlyRate > 0
                    ? `${formatToman(pricingInfo.monthlyRate)} تومان`
                    : priceLabel}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-neutral-200 dark:border-white/10 text-sm">
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                  مبلغ قابل پرداخت ({selectedBilling === 'annual' ? '۱۲ ماهه' : '۱ ماهه'}):
                </span>
                <span className="font-mono-num font-extrabold text-[#9A742B] dark:text-[#D4A853]">
                  {pricingInfo.totalPayable > 0
                    ? `${formatToman(pricingInfo.totalPayable)} تومان`
                    : priceLabel}
                </span>
              </div>
            </div>

            {/* Telegram Owner Handle Callout */}
            <div className="p-3.5 rounded-lg border border-[#D4A853]/35 bg-[#D4A853]/10 text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
              پس از ثبت سفارش، پیام آماده حاوی نام اشتراک، مبلغ دقیق و کد پیگیری برایتان ساخته می‌شود تا مستقیماً به آیدی تلگرام{' '}
              <span dir="ltr" className="font-mono-num font-bold text-neutral-950 dark:text-white">
                @{ownerHandle}
              </span>{' '}
              ارسال کنید و اشتراکتان فعال شود.
            </div>

            <div>
              <label className="block text-xs text-neutral-600 dark:text-neutral-300 mb-1.5">
                آیدی تلگرام، شماره موبایل یا ایمیل شما (برای تطبیق و فعال‌سازی اشتراک)
              </label>
              <input
                type="text"
                dir="ltr"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="@your_id یا 09120000000 یا name@domain.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white text-left focus:outline-none focus:border-[#D4A853]"
              />
            </div>

            {error && <p className="text-xs text-rose-500">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>
                {submitting
                  ? 'در حال ثبت سفارش...'
                  : `ثبت سفارش و ارسال پیام به @${ownerHandle}`}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
