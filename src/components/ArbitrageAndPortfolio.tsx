import { Calculator, Download, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EditableText } from '../lib/cmsContext.tsx';
import type { MarketAsset, MarketSummary, PortfolioHolding } from '../types/market.ts';
import { formatPrice, formatToman } from '../utils/formatters.ts';
import { PdfReportExportCard } from './PdfReportExportCard.tsx';

interface ArbitrageAndPortfolioProps {
  assets: MarketAsset[];
  summary?: MarketSummary | null;
  holdings: PortfolioHolding[];
  isPro: boolean;
  onAddHolding: (holding: Omit<PortfolioHolding, 'id'>) => void;
  onRemoveHolding: (id: string) => void;
  onRequirePro: () => void;
}

export function ArbitrageAndPortfolio({
  assets,
  summary = null,
  holdings,
  isPro,
  onAddHolding,
  onRemoveHolding,
  onRequirePro,
}: ArbitrageAndPortfolioProps) {
  const [selectedCoinId, setSelectedCoinId] = useState('coin-emami');
  const [coinQty, setCoinQty] = useState(1);

  const [convertAmount, setConvertAmount] = useState(1000);
  const [fromId, setFromId] = useState('usdt-irr');
  const [toId, setToId] = useState('gold-18k');

  const [newAssetId, setNewAssetId] = useState('coin-emami');
  const [newAmount, setNewAmount] = useState('1');
  const [newAvgBuy, setNewAvgBuy] = useState('240000000');

  const [goldImgErr, setGoldImgErr] = useState(false);
  const [vaultImgErr, setVaultImgErr] = useState(false);

  const bubbleAssets = useMemo(
    () => assets.filter((a) => a.market === 'gold' && typeof a.intrinsicValue === 'number'),
    [assets]
  );

  const activeBubbleAsset =
    bubbleAssets.find((a) => a.id === selectedCoinId) || bubbleAssets[0] || null;

  const bubbleMetrics = useMemo(() => {
    if (!activeBubbleAsset || !activeBubbleAsset.intrinsicValue) return null;
    const marketTotal = activeBubbleAsset.price * coinQty;
    const intrinsicTotal = activeBubbleAsset.intrinsicValue * coinQty;
    const bubbleToman = marketTotal - intrinsicTotal;
    const bubblePct = ((marketTotal - intrinsicTotal) / intrinsicTotal) * 100;
    return {
      marketTotal,
      intrinsicTotal,
      bubbleToman,
      bubblePct: Number(bubblePct.toFixed(2)),
    };
  }, [activeBubbleAsset, coinQty]);

  const usdAsset = assets.find((a) => a.id === 'usd-irr');

  function toTomanUnit(asset: MarketAsset | undefined): number {
    if (!asset) return 1;
    if (asset.unit === 'تومان') return asset.price;
    if (asset.unit === 'دلار') return asset.price * (usdAsset?.price ?? 285200);
    return asset.price;
  }

  const fromAsset = assets.find((a) => a.id === fromId);
  const toAsset = assets.find((a) => a.id === toId);

  const convertedOutput = useMemo(() => {
    if (!fromAsset || !toAsset || !Number.isFinite(convertAmount)) return 0;
    const totalToman = convertAmount * toTomanUnit(fromAsset);
    const targetUnitToman = toTomanUnit(toAsset);
    return targetUnitToman > 0 ? totalToman / targetUnitToman : 0;
  }, [convertAmount, fromAsset, toAsset, usdAsset]);

  const portfolioSummary = useMemo(() => {
    let totalCurrentToman = 0;
    let totalCostToman = 0;
    const enriched = holdings.map((h) => {
      const asset = assets.find((a) => a.id === h.assetId);
      const currentUnitToman = asset ? toTomanUnit(asset) : h.avgBuyPrice;
      const currentVal = currentUnitToman * h.amount;
      const costVal = h.avgBuyPrice * h.amount;
      const pnl = currentVal - costVal;
      const pnlPct = costVal > 0 ? (pnl / costVal) * 100 : 0;
      totalCurrentToman += currentVal;
      totalCostToman += costVal;
      return {
        ...h,
        nameFa: asset?.nameFa ?? h.assetId,
        symbol: asset?.symbol ?? h.assetId,
        currentVal,
        pnl,
        pnlPct,
      };
    });

    const totalPnl = totalCurrentToman - totalCostToman;
    const totalPnlPct = totalCostToman > 0 ? (totalPnl / totalCostToman) * 100 : 0;
    return { enriched, totalCurrentToman, totalCostToman, totalPnl, totalPnlPct };
  }, [holdings, assets, usdAsset]);

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(newAmount);
    const avgBuyPrice = Number(newAvgBuy);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(avgBuyPrice) || avgBuyPrice <= 0) {
      return;
    }
    onAddHolding({ assetId: newAssetId, amount, avgBuyPrice });
  }

  function handleExportCsv() {
    if (!isPro) {
      onRequirePro();
      return;
    }
    const header = 'Symbol,Name,Amount,AvgBuyToman,CurrentValueToman,PnLToman\n';
    const rows = portfolioSummary.enriched
      .map(
        (r) =>
          `"${r.symbol}","${r.nameFa}",${r.amount},${Math.round(r.avgBuyPrice)},${Math.round(
            r.currentVal
          )},${Math.round(r.pnl)}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nexora-portfolio.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section id="analytics" className="py-12 lg:py-16 border-b border-neutral-200 dark:border-white/10">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 space-y-10">
        <div className="max-w-2xl">
          <EditableText
            as="p"
            id="analytics.eyebrow"
            className="text-xs font-medium text-[#9A742B] dark:text-[#D4A853] mb-2"
          />
          <EditableText
            as="h2"
            id="analytics.title"
            className="text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white tracking-tight"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Gold & Coin Bubble Analyzer with Macro Bullion Photo */}
          <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] overflow-hidden flex flex-col">
            <div className="relative h-56 bg-[#090B0E] overflow-hidden">
              {!goldImgErr ? (
                <img
                  src="/src/assets/images/gold_bullion_macro_1797282211359.jpg"
                  alt="شمش طلا و سکه برای محاسبه حباب ذاتی"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setGoldImgErr(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-neutral-900">
                  <Calculator className="w-10 h-10 text-[#D4A853]" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute bottom-4 right-5 left-5 flex items-end justify-between gap-4">
                <div>
                  <EditableText
                    as="h3"
                    id="analytics.bubbleTitle"
                    className="text-lg font-bold text-white"
                  />
                  <EditableText
                    as="p"
                    id="analytics.bubbleSubtitle"
                    className="text-xs text-neutral-300 mt-0.5"
                  />
                </div>
                {bubbleMetrics && (
                  <span className="font-mono-num text-sm font-bold text-[#D4A853] bg-[#090B0E]/90 px-2.5 py-1 rounded-md border border-white/10">
                    {bubbleMetrics.bubblePct >= 0 ? '+' : ''}
                    {bubbleMetrics.bubblePct}%
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
                    انتخاب دارایی طلا و سکه
                  </label>
                  <select
                    value={selectedCoinId}
                    onChange={(e) => setSelectedCoinId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white focus:outline-none focus:border-[#D4A853]"
                  >
                    {bubbleAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nameFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
                    تعداد / مقدار (قطعه یا گرم)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={coinQty}
                    onChange={(e) => setCoinQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2.5 text-sm font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white focus:outline-none focus:border-[#D4A853]"
                  />
                </div>
              </div>

              {bubbleMetrics && (
                <div className="pt-4 border-t border-neutral-200 dark:border-white/10 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">
                      ارزش بازاری کل
                    </span>
                    <span className="font-mono-num font-bold text-neutral-950 dark:text-white">
                      {formatToman(bubbleMetrics.marketTotal)} تومان
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">
                      ارزش ذاتی (بدون حباب)
                    </span>
                    <span className="font-mono-num font-bold text-neutral-950 dark:text-white">
                      {formatToman(bubbleMetrics.intrinsicTotal)} تومان
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">
                      فاصله حباب فعلی
                    </span>
                    <span className="font-mono-num font-bold text-amber-600 dark:text-[#D4A853]">
                      {bubbleMetrics.bubbleToman >= 0 ? '+' : ''}
                      {formatToman(bubbleMetrics.bubbleToman)} تومان
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">
                      درصد حباب و تفسیر
                    </span>
                    <span className="font-mono-num font-bold text-amber-600 dark:text-[#D4A853]">
                      {bubbleMetrics.bubblePct >= 0 ? '+' : ''}
                      {bubbleMetrics.bubblePct}%{' '}
                      <span className="font-sans text-xs font-medium text-neutral-600 dark:text-neutral-300">
                        {bubbleMetrics.bubblePct > 18 ? '(حباب بالا)' : '(محدوده متعادل)'}
                      </span>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Multi-Asset & Arbitrage Converter */}
          <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] overflow-hidden flex flex-col">
            <div className="relative h-56 bg-[#090B0E] overflow-hidden">
              {!vaultImgErr ? (
                <img
                  src="/src/assets/images/global_fx_vault_1797282209880.jpg"
                  alt="خزانه ارزی و مبدل آربیتراژ نکسورا"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setVaultImgErr(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-neutral-900" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute bottom-4 right-5 left-5">
                <h3 className="text-lg font-bold text-white">مبدل بین‌بازاری و مقایسه برابری نرخ</h3>
                <p className="text-xs text-neutral-300 mt-0.5">
                  محاسبه برابری میان تتر، دلار آزاد، یورو، طلای ۱۸ عیار و بیت‌کوین
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
                    مقدار مبدا
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={convertAmount}
                    onChange={(e) => setConvertAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2.5 text-sm font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white focus:outline-none focus:border-[#D4A853]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
                    از دارایی
                  </label>
                  <select
                    value={fromId}
                    onChange={(e) => setFromId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white focus:outline-none focus:border-[#D4A853]"
                  >
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nameFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 dark:text-neutral-400 mb-1.5">
                    به دارایی
                  </label>
                  <select
                    value={toId}
                    onChange={(e) => setToId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white focus:outline-none focus:border-[#D4A853]"
                  >
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nameFa}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-neutral-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">
                    معادل محاسبه‌شده
                  </span>
                  <div className="font-mono-num text-xl font-bold text-neutral-950 dark:text-white">
                    {convertedOutput >= 100
                      ? convertedOutput.toLocaleString('en-US', { maximumFractionDigits: 2 })
                      : convertedOutput.toLocaleString('en-US', { maximumFractionDigits: 5 })}{' '}
                    <span className="font-sans text-xs font-medium text-neutral-500">
                      {toAsset?.nameFa}
                    </span>
                  </div>
                </div>
                {fromAsset && (
                  <div className="text-left text-xs text-neutral-500 dark:text-neutral-400">
                    نرخ مرجع: <span className="font-mono-num">{formatPrice(fromAsset.price, fromAsset.unit)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Portfolio Valuation Tracker */}
        <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-white/10">
            <div>
              <EditableText
                as="h3"
                id="analytics.portfolioTitle"
                className="text-lg font-bold text-neutral-950 dark:text-white"
              />
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                دارایی‌های خود را برای محاسبه ارزش روز و درصد تغییرات ثبت کنید؛ داده‌ها در مرورگر شما ذخیره می‌شوند.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="text-left">
                <div className="text-xs text-neutral-500 dark:text-neutral-400">ارزش روز کل</div>
                <div className="font-mono-num text-lg font-bold text-neutral-950 dark:text-white">
                  {formatToman(portfolioSummary.totalCurrentToman)} تومان
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isPro ? 'خروجی اکسل (CSV)' : 'خروجی CSV (ویژه پرو)'}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleAddSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={newAssetId}
              onChange={(e) => {
                setNewAssetId(e.target.value);
                const found = assets.find((a) => a.id === e.target.value);
                if (found) {
                  setNewAvgBuy(String(Math.round(toTomanUnit(found) * 0.96)));
                }
              }}
              className="px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nameFa}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="any"
              min="0.0001"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="مقدار"
              className="px-3 py-2 text-sm font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
            />
            <input
              type="number"
              step="any"
              min="1"
              value={newAvgBuy}
              onChange={(e) => setNewAvgBuy(e.target.value)}
              placeholder="نرخ مبنای ثبت (تومان)"
              className="px-3 py-2 text-sm font-mono-num rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] text-neutral-900 dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#D4A853] text-[#090B0E] hover:bg-[#DFB96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن به فهرست</span>
            </button>
          </form>

          {portfolioSummary.enriched.length === 0 ? (
            <div className="py-6 text-center text-xs text-neutral-500">
              هنوز دارایی در فهرست ثبت نشده است.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-white/10 text-xs text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 px-3">دارایی</th>
                    <th className="py-2.5 px-3 text-left">مقدار</th>
                    <th className="py-2.5 px-3 text-left">ارزش روز (تومان)</th>
                    <th className="py-2.5 px-3 text-left">تغییر نسبت به مبنا</th>
                    <th className="py-2.5 px-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-white/10">
                  {portfolioSummary.enriched.map((row) => {
                    const isProfit = row.pnl >= 0;
                    return (
                      <tr key={row.id} className="h-11">
                        <td className="px-3 font-medium text-neutral-950 dark:text-white">
                          {row.nameFa}
                        </td>
                        <td className="px-3 text-left font-mono-num text-neutral-700 dark:text-neutral-300">
                          {row.amount}
                        </td>
                        <td className="px-3 text-left font-mono-num font-semibold text-neutral-950 dark:text-white">
                          {formatToman(row.currentVal)}
                        </td>
                        <td
                          className={`px-3 text-left font-mono-num text-xs font-semibold ${
                            isProfit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isProfit ? '+' : ''}
                          {formatToman(row.pnl)} ({isProfit ? '+' : ''}
                          {row.pnlPct.toFixed(1)}%)
                        </td>
                        <td className="px-3 text-left">
                          <button
                            type="button"
                            onClick={() => onRemoveHolding(row.id)}
                            aria-label="حذف ردیف"
                            className="p-1.5 text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Downloadable PDF Analytical Report Tool */}
        <PdfReportExportCard
          sourceSection="analytics"
          summary={summary}
          assets={assets}
          portfolioRows={portfolioSummary.enriched.map((r) => ({
            nameFa: r.nameFa,
            symbol: r.symbol,
            amount: r.amount,
            currentValueToman: r.currentVal,
            pnlToman: r.pnl,
            pnlPercent: r.pnlPct,
          }))}
          portfolioTotalToman={portfolioSummary.totalCurrentToman}
        />
      </div>
    </section>
  );
}
