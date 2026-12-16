import { BrainCircuit, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AnalysisFocus, MarketAnalysisBrief } from '../types/market.ts';
import { formatPersianTime } from '../utils/formatters.ts';

interface MarketAiAnalystProps {
  hasMarketData: boolean;
}

const FOCUS_OPTIONS: { id: AnalysisFocus; label: string }[] = [
  { id: 'all', label: 'تحلیل جامع طلا و ارز' },
  { id: 'gold', label: 'تمرکز بر طلا و سکه' },
  { id: 'fx', label: 'تمرکز بر ارز و تتر' },
];

export function MarketAiAnalyst({ hasMarketData }: MarketAiAnalystProps) {
  const [focus, setFocus] = useState<AnalysisFocus>('all');
  const [brief, setBrief] = useState<MarketAnalysisBrief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = useCallback(async (selectedFocus: AnalysisFocus, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/analyst/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ focus: selectedFocus, force }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'خطا در دریافت تحلیل هوشمند');
        return;
      }
      setBrief(data as MarketAnalysisBrief);
    } catch {
      setError('ارتباط با سرویس تحلیل‌گر هوشمند برقرار نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasMarketData && !brief && !loading && !error) {
      runAnalysis(focus, false);
    }
  }, [hasMarketData, brief, loading, error, focus, runAnalysis]);

  function handleFocusChange(nextFocus: AnalysisFocus) {
    setFocus(nextFocus);
    runAnalysis(nextFocus, false);
  }

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6 space-y-5">
      {/* Header & Focus Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] flex items-center justify-center shrink-0">
            <BrainCircuit className="w-4 h-4 text-[#9A742B] dark:text-[#D4A853]" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span>تحلیل‌گر هوشمند بازار</span>
              {brief?.marketRegime && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#9A742B] dark:text-[#D4A853] font-medium">
                    {brief.marketRegime}
                  </span>
                </>
              )}
              {brief?.generatedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>به‌روزرسانی {formatPersianTime(brief.generatedAt)}</span>
                </>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
              {brief?.headline || 'خلاصه وضعیت روند لحظه‌ای بازار طلا و ارز'}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/5">
            {FOCUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleFocusChange(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focus === opt.id
                    ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => runAnalysis(focus, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'در حال تحلیل...' : 'تحلیل مجدد'}</span>
          </button>
        </div>
      </div>

      {/* Body States */}
      {loading && !brief ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 h-28 rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse" />
          <div className="lg:col-span-4 h-28 rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse" />
          <div className="lg:col-span-4 h-28 rounded-lg bg-neutral-100 dark:bg-white/5 animate-pulse" />
        </div>
      ) : error ? (
        <div className="py-6 px-4 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-rose-600 dark:text-rose-400">{error}</p>
          <button
            type="button"
            onClick={() => runAnalysis(focus, true)}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 cursor-pointer"
          >
            تلاش مجدد
          </button>
        </div>
      ) : brief ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
                روند طلا، سکه و حباب ذاتی
              </h4>
              <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                {brief.goldOutlook}
              </p>
            </div>

            <div className="space-y-2 lg:border-r lg:border-neutral-200 lg:dark:border-white/10 lg:pr-6">
              <h4 className="text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
                روند ارزهای خارجی و شکاف تتر
              </h4>
              <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                {brief.fxOutlook}
              </p>
            </div>

            <div className="space-y-2 lg:border-r lg:border-neutral-200 lg:dark:border-white/10 lg:pr-6">
              <h4 className="text-xs font-semibold text-[#9A742B] dark:text-[#D4A853]">
                محرک‌های کلیدی لحظه‌ای
              </h4>
              <ul className="space-y-1.5 text-sm text-neutral-700 dark:text-neutral-300">
                {brief.keyDrivers.map((driver, i) => (
                  <li key={i} className="leading-relaxed">
                    {i + 1}. {driver}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-200 dark:border-white/10 text-xs text-neutral-500 dark:text-neutral-400">
            {brief.riskNote}
          </div>
        </div>
      ) : (
        <p className="text-xs text-neutral-500">در انتظار دریافت نرخ‌های بازار برای شروع تحلیل...</p>
      )}
    </div>
  );
}
