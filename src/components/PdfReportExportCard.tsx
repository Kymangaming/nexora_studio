import { CheckCircle2, FileDown, FileText, Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type {
  AnalysisFocus,
  MarketAnalysisBrief,
  MarketAsset,
  MarketSummary,
} from '../types/market.ts';
import { formatToman } from '../utils/formatters.ts';
import {
  generateMarketReportPdf,
  type AcademyScenarioSnapshot,
  type PortfolioRowSnapshot,
} from '../utils/pdfReport.ts';

interface PdfReportExportCardProps {
  sourceSection: 'analytics' | 'academy';
  summary: MarketSummary | null;
  assets: MarketAsset[];
  academyScenario?: AcademyScenarioSnapshot | null;
  portfolioRows?: PortfolioRowSnapshot[];
  portfolioTotalToman?: number;
}

const FOCUS_OPTIONS: { id: AnalysisFocus; label: string }[] = [
  { id: 'all', label: 'تحلیل جامع طلا و ارز' },
  { id: 'gold', label: 'تمرکز طلا و حباب سکه' },
  { id: 'fx', label: 'تمرکز دلار و شکاف تتر' },
];

export function PdfReportExportCard({
  sourceSection,
  summary,
  assets,
  academyScenario,
  portfolioRows,
  portfolioTotalToman,
}: PdfReportExportCardProps) {
  const [focus, setFocus] = useState<AnalysisFocus>('all');
  const [includeAiAnalysis, setIncludeAiAnalysis] = useState(true);
  const [includeExtraSection, setIncludeExtraSection] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [lastFileName, setLastFileName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const usdLive = summary?.usdToman ?? assets.find((a) => a.id === 'usd-irr')?.price ?? 285200;
  const gold18kLive =
    summary?.gold18kToman ?? assets.find((a) => a.id === 'gold-18k')?.price ?? 21150000;
  const emamiBubblePct = summary?.emamiBubblePercent ?? 0;
  const usdtSpreadPct = summary?.usdtUsdSpreadPercent ?? 0;

  async function handleDownloadPdf() {
    setExporting(true);
    setErrorMsg(null);
    setLastFileName(null);

    try {
      let analysisBrief: MarketAnalysisBrief | null = null;
      if (includeAiAnalysis) {
        try {
          const res = await fetch('/api/analyst/summary', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ focus, force: false }),
          });
          if (res.ok) {
            analysisBrief = (await res.json()) as MarketAnalysisBrief;
          }
        } catch {
          // Proceed cleanly with numeric market tables even if AI summary network call fails
        }
      }

      const fileName = await generateMarketReportPdf({
        summary,
        assets,
        analysis: analysisBrief,
        focus,
        sourceSection,
        academyScenario:
          sourceSection === 'academy' && includeExtraSection ? academyScenario : null,
        portfolioRows:
          sourceSection === 'analytics' && includeExtraSection ? portfolioRows : undefined,
        portfolioTotalToman:
          sourceSection === 'analytics' && includeExtraSection ? portfolioTotalToman : undefined,
      });

      setLastFileName(fileName);
    } catch {
      setErrorMsg('تولید فایل PDF با خطا مواجه شد. لطفاً دوباره تلاش کنید.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/10 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-[#9A742B] dark:text-[#D4A853]" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853]">
              خروجی چاپی و بایگانی تحلیلی (A4)
            </p>
            <h3 className="text-base sm:text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
              صدور و دانلود گزارش PDF حباب طلا، نرخ ارز و تحلیل هوشمند
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              سند چندبخشی شامل ارزش ذاتی و حباب سکه، جدول نرخ ارز و شاخص‌ها، به‌همراه جمع‌بندی هوش مصنوعی نکسورا
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={exporting}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {exporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>در حال آماده‌سازی PDF...</span>
            </>
          ) : (
            <>
              <FileDown className="w-4 h-4" />
              <span>دانلود گزارش PDF</span>
            </>
          )}
        </button>
      </div>

      {/* Quick Snapshot Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
            حباب سکه امامی
          </span>
          <span className="font-mono-num text-sm font-bold text-[#9A742B] dark:text-[#D4A853] mt-0.5 block">
            {emamiBubblePct >= 0 ? '+' : ''}
            {emamiBubblePct.toFixed(2)}%
          </span>
        </div>
        <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
            طلای ۱۸ عیار (گرم)
          </span>
          <span className="font-mono-num text-sm font-bold text-neutral-950 dark:text-white mt-0.5 block">
            {formatToman(gold18kLive)} ت
          </span>
        </div>
        <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
            دلار آزاد مرجع
          </span>
          <span className="font-mono-num text-sm font-bold text-neutral-950 dark:text-white mt-0.5 block">
            {formatToman(usdLive)} ت
          </span>
        </div>
        <div className="p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E]">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
            شکاف تتر به دلار
          </span>
          <span className="font-mono-num text-sm font-bold text-neutral-950 dark:text-white mt-0.5 block">
            {usdtSpreadPct >= 0 ? '+' : ''}
            {usdtSpreadPct.toFixed(2)}%
          </span>
        </div>
      </div>

      {/* Report Configuration Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
            محور تحلیل هوشمند در PDF:
          </span>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/5">
            {FOCUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFocus(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  focus === opt.id
                    ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-neutral-700 dark:text-neutral-300">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeAiAnalysis}
              onChange={(e) => setIncludeAiAnalysis(e.target.checked)}
              className="accent-[#D4A853] w-4 h-4 rounded cursor-pointer"
            />
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#D4A853]" />
              درج تحلیل هوشمند لحظه‌ای
            </span>
          </label>

          {(sourceSection === 'academy' || (portfolioRows && portfolioRows.length > 0)) && (
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeExtraSection}
                onChange={(e) => setIncludeExtraSection(e.target.checked)}
                className="accent-[#D4A853] w-4 h-4 rounded cursor-pointer"
              />
              <span>
                {sourceSection === 'academy'
                  ? 'درج سناریوی آزمایشگاه آکادمی'
                  : 'درج خلاصه ارزش سبد دارایی'}
              </span>
            </label>
          )}
        </div>
      </div>

      {lastFileName && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            گزارش تحلیلی با نام <strong dir="ltr">{lastFileName}</strong> با موفقیت تولید و دانلود شد.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-400">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
