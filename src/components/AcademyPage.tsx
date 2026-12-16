import { BookOpen, ChevronLeft, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EditableText } from '../lib/cmsContext.tsx';
import type { AcademyArticle, MarketAsset, MarketSummary } from '../types/market.ts';
import { formatToman } from '../utils/formatters.ts';
import { PdfReportExportCard } from './PdfReportExportCard.tsx';

interface AcademyPageProps {
  summary: MarketSummary | null;
  assets?: MarketAsset[];
  onsPriceUsd: number;
}

export function AcademyPage({ summary, assets = [], onsPriceUsd }: AcademyPageProps) {
  const [articles, setArticles] = useState<AcademyArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('همه');
  const [activeArticle, setActiveArticle] = useState<AcademyArticle | null>(null);

  // Interactive Educational Simulator State
  const [simUsd, setSimUsd] = useState<number>(summary?.usdToman ?? 285200);
  const [simOns, setSimOns] = useState<number>(onsPriceUsd || 3680);
  const [simCoinPrice, setSimCoinPrice] = useState<number>(summary?.emamiCoinToman ?? 248685000);

  useEffect(() => {
    if (summary) {
      setSimUsd(summary.usdToman);
      setSimCoinPrice(summary.emamiCoinToman);
    }
  }, [summary?.usdToman, summary?.emamiCoinToman]);

  useEffect(() => {
    if (onsPriceUsd > 0) setSimOns(Math.round(onsPriceUsd));
  }, [onsPriceUsd]);

  useEffect(() => {
    setLoading(true);
    fetch('/api/academy')
      .then((r) => r.json())
      .then((data: { articles?: AcademyArticle[] }) => {
        const list = data.articles ?? [];
        setArticles(list);
        if (list.length > 0 && !activeArticle) {
          setActiveArticle(list[0]);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(articles.map((a) => a.category)));
    return ['همه', ...cats];
  }, [articles]);

  const filteredArticles = useMemo(() => {
    if (selectedCategory === 'همه') return articles;
    return articles.filter((a) => a.category === selectedCategory);
  }, [articles, selectedCategory]);

  // Real educational math: 1 Emami Coin = 7.3197g pure 24K gold
  const simIntrinsic = Math.round(((simOns * simUsd) / 31.1034768) * 7.3197);
  const simBubbleToman = simCoinPrice - simIntrinsic;
  const simBubblePct = simIntrinsic > 0 ? Number(((simBubbleToman / simIntrinsic) * 100).toFixed(2)) : 0;
  const intrinsicSharePct =
    simCoinPrice > 0 ? Math.min(100, Math.max(10, Math.round((simIntrinsic / simCoinPrice) * 100))) : 85;

  function resetToLive() {
    setSimUsd(summary?.usdToman ?? 285200);
    setSimOns(Math.round(onsPriceUsd || 3680));
    setSimCoinPrice(summary?.emamiCoinToman ?? 248685000);
  }

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-10 lg:py-14 space-y-12">
      {/* Header */}
      <div className="max-w-3xl">
        <EditableText
          as="p"
          id="academy.eyebrow"
          className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-2"
        />
        <EditableText
          as="h1"
          id="academy.title"
          className="text-2xl sm:text-4xl font-extrabold text-neutral-950 dark:text-white tracking-tight"
        />
        <EditableText
          as="p"
          id="academy.subtitle"
          className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 mt-3 leading-relaxed"
        />
      </div>

      {/* Interactive Educational Sandbox */}
      <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 bg-[#0C0F14] flex flex-col justify-between">
          <div className="relative h-56 overflow-hidden">
            <img
              src="/src/assets/images/gold_bullion_macro_1797282211359.jpg"
              alt="شمش طلا و سکه برای آموزش ارزش ذاتی"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0C0F14] via-black/45 to-transparent" />
            <div className="absolute bottom-4 right-5 left-5 flex items-end justify-between gap-4">
              <div>
                <EditableText
                  as="h2"
                  id="academy.simTitle"
                  className="text-base font-bold text-white"
                />
                <p className="text-xs text-neutral-300 mt-0.5">
                  سهم ارزش واقعی طلا در برابر حباب قیمتی بازار
                </p>
              </div>
              <span className="font-mono-num text-sm font-bold text-[#D4A853] bg-[#090B0E]/90 px-2.5 py-1 rounded-md border border-white/10">
                {simBubblePct >= 0 ? '+' : ''}
                {simBubblePct.toFixed(2)}%
              </span>
            </div>
          </div>

          <div className="px-5 pt-4">
            <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden flex">
              <div
                style={{ width: `${intrinsicSharePct}%` }}
                className="h-full bg-[#D4A853] transition-all duration-200"
              />
              <div
                style={{ width: `${Math.max(0, 100 - intrinsicSharePct)}%` }}
                className="h-full bg-rose-500/80 transition-all duration-200"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-neutral-400 mt-1.5">
              <span>ارزش ذاتی طلا ({intrinsicSharePct}%)</span>
              <span>حباب بازار ({Math.max(0, 100 - intrinsicSharePct)}%)</span>
            </div>
          </div>

          <div className="p-5 border-t border-white/10 mt-4 grid grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-neutral-400 block mb-1">ارزش ذاتی محاسبه‌شده</span>
              <span className="font-mono-num text-sm font-bold text-white">
                {formatToman(simIntrinsic)} ت
              </span>
            </div>
            <div>
              <span className="text-neutral-400 block mb-1">فاصله حباب</span>
              <span className="font-mono-num text-sm font-bold text-[#D4A853]">
                {simBubbleToman >= 0 ? '+' : ''}
                {formatToman(simBubbleToman)} ت
              </span>
            </div>
            <div>
              <span className="text-neutral-400 block mb-1">وضعیت تحلیلی</span>
              <span
                className={`font-semibold ${
                  simBubblePct > 18
                    ? 'text-rose-400'
                    : simBubblePct < 4
                      ? 'text-emerald-400'
                      : 'text-[#D4A853]'
                }`}
              >
                {simBubblePct > 18 ? 'حباب پرریسک' : simBubblePct < 4 ? 'کم‌حباب / جذاب' : 'محدوده متعادل'}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 p-6 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                آزمایشگاه تغییر متغیرها
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                اسلایدرها را حرکت دهید تا اثر تغییر دلار و انس بر ارزش ذاتی سکه را ببینید.
              </p>
            </div>
            <button
              type="button"
              onClick={resetToLive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>نرخ زنده امروز</span>
            </button>
          </div>

          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="sim-usd" className="font-medium text-neutral-700 dark:text-neutral-300">
                  نرخ دلار آزاد (تومان)
                </label>
                <span className="font-mono-num font-bold text-neutral-950 dark:text-white">
                  {formatToman(simUsd)} تومان
                </span>
              </div>
              <input
                id="sim-usd"
                type="range"
                min={100000}
                max={450000}
                step={1000}
                value={simUsd}
                onChange={(e) => setSimUsd(Number(e.target.value))}
                className="w-full accent-[#D4A853] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="sim-ons" className="font-medium text-neutral-700 dark:text-neutral-300">
                  انس جهانی طلا (دلار)
                </label>
                <span className="font-mono-num font-bold text-neutral-950 dark:text-white">
                  ${simOns.toLocaleString('en-US')}
                </span>
              </div>
              <input
                id="sim-ons"
                type="range"
                min={2000}
                max={5000}
                step={10}
                value={simOns}
                onChange={(e) => setSimOns(Number(e.target.value))}
                className="w-full accent-[#D4A853] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="sim-coin" className="font-medium text-neutral-700 dark:text-neutral-300">
                  قیمت بازاری سکه امامی (تومان)
                </label>
                <span className="font-mono-num font-bold text-neutral-950 dark:text-white">
                  {formatToman(simCoinPrice)} تومان
                </span>
              </div>
              <input
                id="sim-coin"
                type="range"
                min={100000000}
                max={400000000}
                step={500000}
                value={simCoinPrice}
                onChange={(e) => setSimCoinPrice(Number(e.target.value))}
                className="w-full accent-[#D4A853] cursor-pointer"
              />
            </div>
          </div>

          <div
            dir="ltr"
            className="p-3.5 rounded-lg bg-neutral-100 dark:bg-[#090B0E] border border-neutral-200 dark:border-white/10 font-mono-num text-xs text-neutral-700 dark:text-neutral-300 text-left"
          >
            Intrinsic = (Ons_USD × USD_Toman / 31.1035) × 7.3197g
          </div>
        </div>
      </div>

      {/* Downloadable PDF Report Tool with Academy Simulator Scenario */}
      <PdfReportExportCard
        sourceSection="academy"
        summary={summary}
        assets={assets}
        academyScenario={{
          usdToman: simUsd,
          onsUsd: simOns,
          coinToman: simCoinPrice,
          intrinsicToman: simIntrinsic,
          bubbleToman: simBubbleToman,
          bubblePercent: simBubblePct,
        }}
      />

      {/* Lessons Library + Reader Split */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
            دوره‌ها و مقالات آموزشی
          </h2>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/5 overflow-x-auto max-w-full">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white dark:bg-[#1B222C] text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-72 rounded-xl bg-neutral-200/60 dark:bg-white/5 animate-pulse" />
            <div className="lg:col-span-7 h-72 rounded-xl bg-neutral-200/60 dark:bg-white/5 animate-pulse" />
          </div>
        ) : filteredArticles.length === 0 ? (
          <div className="p-10 rounded-xl border border-neutral-200 dark:border-white/10 text-center text-sm text-neutral-500">
            مقاله‌ای در این دسته‌بندی ثبت نشده است.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Article List */}
            <div className="lg:col-span-5 space-y-3">
              {filteredArticles.map((art) => {
                const isActive = activeArticle?.id === art.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setActiveArticle(art)}
                    className={`w-full text-right p-4 rounded-xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#D4A853] bg-[#D4A853]/10 dark:bg-[#D4A853]/10'
                        : 'border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] hover:border-neutral-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
                      <span>{art.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>سطح {art.level}</span>
                      <span aria-hidden="true">·</span>
                      <span>{art.readMinutes} دقیقه مطالعه</span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-bold text-neutral-950 dark:text-white leading-snug">
                        {art.title}
                      </h3>
                      <ChevronLeft className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Article Reader */}
            <div className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-6 sm:p-8 space-y-6">
              {activeArticle ? (
                <>
                  <div className="pb-5 border-b border-neutral-200 dark:border-white/10">
                    <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 mb-2">
                      <span>{activeArticle.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeArticle.level}</span>
                      <span aria-hidden="true">·</span>
                      <span>انتشار: {activeArticle.publishedAt}</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-neutral-950 dark:text-white">
                      {activeArticle.title}
                    </h2>
                    <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-3 leading-relaxed">
                      {activeArticle.summary}
                    </p>
                  </div>

                  <div className="space-y-5">
                    {activeArticle.sections.map((sec, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                          {sec.heading}
                        </h3>
                        <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                          {sec.body}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] space-y-1">
                    <div className="text-xs font-semibold text-[#9A742B] dark:text-[#D4A853] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>جمع‌بندی اجرایی</span>
                    </div>
                    <p className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                      {activeArticle.keyTakeaway}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-sm text-neutral-500">یک درس را از فهرست سمت راست انتخاب کنید.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
