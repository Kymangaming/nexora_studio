import { jsPDF } from 'jspdf';
import type {
  AnalysisFocus,
  MarketAnalysisBrief,
  MarketAsset,
  MarketSummary,
} from '../types/market.ts';
import { formatChange, formatPrice, formatToman } from './formatters.ts';

export interface AcademyScenarioSnapshot {
  usdToman: number;
  onsUsd: number;
  coinToman: number;
  intrinsicToman: number;
  bubbleToman: number;
  bubblePercent: number;
}

export interface PortfolioRowSnapshot {
  nameFa: string;
  symbol: string;
  amount: number;
  currentValueToman: number;
  pnlToman: number;
  pnlPercent: number;
}

export interface MarketPdfReportInput {
  summary: MarketSummary | null;
  assets: MarketAsset[];
  analysis: MarketAnalysisBrief | null;
  focus: AnalysisFocus;
  sourceSection: 'analytics' | 'academy';
  academyScenario?: AcademyScenarioSnapshot | null;
  portfolioRows?: PortfolioRowSnapshot[];
  portfolioTotalToman?: number;
}

const PAGE_W = 1240;
const PAGE_H = 1754; // A4 @ 150 DPI
const MARGIN_X = 72;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FOOTER_SAFE_Y = PAGE_H - 92;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatPersianFullDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export async function generateMarketReportPdf(input: MarketPdfReportInput): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const now = new Date();
  const dateLabel = formatPersianFullDate(now);
  const fileDate = now.toISOString().slice(0, 10);
  const fileName = `nexora-market-report-${fileDate}.pdf`;

  const pages: HTMLCanvasElement[] = [];

  function createPageCanvas(isFirstPage: boolean): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    cursorY: number;
  } {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;

    // Clean editorial white sheet
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    if (isFirstPage) {
      // Top dark executive masthead
      ctx.fillStyle = '#090B0E';
      ctx.fillRect(0, 0, PAGE_W, 188);

      // Gold accent bar
      ctx.fillStyle = '#D4A853';
      ctx.fillRect(0, 184, PAGE_W, 4);

      // Brand wordmark on left (LTR)
      ctx.save();
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#D4A853';
      ctx.font = '800 34px "Vazirmatn", sans-serif';
      ctx.fillText('NEXORA', MARGIN_X, 74);
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '500 15px "JetBrains Mono", monospace';
      ctx.fillText('MARKET INTELLIGENCE TERMINAL', MARGIN_X, 102);
      ctx.fillStyle = '#6B7280';
      ctx.font = '400 14px "Vazirmatn", sans-serif';
      ctx.fillText(`تاریخ صدور: ${dateLabel}`, MARGIN_X, 146);
      ctx.restore();

      // Report Title on right (RTL)
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#D4A853';
      ctx.font = '600 17px "Vazirmatn", sans-serif';
      ctx.fillText(
        input.sourceSection === 'academy'
          ? 'گزارش رسمی آکادمی و آزمایشگاه حباب سکه'
          : 'گزارش رسمی پایانه تحلیل بازارهای مالی',
        PAGE_W - MARGIN_X,
        58
      );
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 29px "Vazirmatn", sans-serif';
      ctx.fillText('وضعیت حباب طلا، نرخ ارز و تحلیل هوشمند', PAGE_W - MARGIN_X, 102);
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '400 16px "Vazirmatn", sans-serif';
      ctx.fillText(
        'مرجع اطلاعاتی و تحلیلی نرخ‌های معتبر (TGJU / والکس / جهانی) · بدون انجام معامله',
        PAGE_W - MARGIN_X,
        146
      );
      ctx.restore();

      return { canvas, ctx, cursorY: 226 };
    }

    // Continuation page header
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, PAGE_W, 82);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 81, PAGE_W, 1);

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 18px "Vazirmatn", sans-serif';
    ctx.fillText('ادامه گزارش تحلیلی NEXORA', PAGE_W - MARGIN_X, 50);
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '400 14px "Vazirmatn", sans-serif';
    ctx.fillText(dateLabel, MARGIN_X, 50);
    ctx.restore();

    return { canvas, ctx, cursorY: 118 };
  }

  let page = createPageCanvas(true);
  pages.push(page.canvas);

  function ensureSpace(neededHeight: number) {
    if (page.cursorY + neededHeight > FOOTER_SAFE_Y) {
      page = createPageCanvas(false);
      pages.push(page.canvas);
    }
  }

  function drawSectionHeading(title: string, subtitle?: string) {
    ensureSpace(70);
    const { ctx } = page;
    ctx.save();
    // Small gold vertical accent bar on the right
    ctx.fillStyle = '#D4A853';
    ctx.fillRect(PAGE_W - MARGIN_X - 6, page.cursorY + 4, 6, 26);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 22px "Vazirmatn", sans-serif';
    ctx.fillText(title, PAGE_W - MARGIN_X - 18, page.cursorY + 25);

    if (subtitle) {
      ctx.fillStyle = '#64748B';
      ctx.font = '400 15px "Vazirmatn", sans-serif';
      ctx.fillText(subtitle, PAGE_W - MARGIN_X - 18, page.cursorY + 52);
      page.cursorY += 68;
    } else {
      page.cursorY += 44;
    }
    ctx.restore();
  }

  // Gather live metrics from summary + assets
  const assetMap = new Map(input.assets.map((a) => [a.id, a]));
  const usd = assetMap.get('usd-irr');
  const usdt = assetMap.get('usdt-irr');
  const eur = assetMap.get('eur-irr');
  const aed = assetMap.get('aed-irr');
  const gold18k = assetMap.get('gold-18k');
  const emami = assetMap.get('coin-emami');
  const halfCoin = assetMap.get('coin-half');
  const ons = assetMap.get('xau-usd');
  const btc = assetMap.get('btc-usd');
  const tse = assetMap.get('tse-tedpix');

  const usdPrice = input.summary?.usdToman ?? usd?.price ?? 285200;
  const usdtPrice = input.summary?.usdtToman ?? usdt?.price ?? 286400;
  const gold18kPrice = input.summary?.gold18kToman ?? gold18k?.price ?? 21150000;
  const emamiPrice = input.summary?.emamiCoinToman ?? emami?.price ?? 248685000;
  const onsPrice = ons?.price ?? 3680;
  const emamiIntrinsic =
    emami?.intrinsicValue ?? Math.round(((onsPrice * usdPrice) / 31.1034768) * 7.3197);
  const emamiBubbleToman = emamiPrice - emamiIntrinsic;
  const emamiBubblePct =
    input.summary?.emamiBubblePercent ??
    (emamiIntrinsic > 0 ? Number(((emamiBubbleToman / emamiIntrinsic) * 100).toFixed(2)) : 0);
  const usdtSpreadPct =
    input.summary?.usdtUsdSpreadPercent ??
    (usdPrice > 0 ? Number((((usdtPrice - usdPrice) / usdPrice) * 100).toFixed(2)) : 0);

  // SECTION 1: Gold & Coin Bubble Summary Card
  drawSectionHeading(
    '۱. وضعیت حباب طلا و ارزش ذاتی سکه',
    'مقایسه نرخ نقدی بازار با ارزش ذاتی مبتنی بر انس جهانی طلا و دلار آزاد'
  );

  ensureSpace(225);
  {
    const { ctx } = page;
    const cardY = page.cursorY;
    const cardH = 205;
    roundRectPath(ctx, MARGIN_X, cardY, CONTENT_W, cardH, 14);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const kpis = [
      {
        label: 'نرخ بازاری سکه امامی',
        value: `${formatToman(emamiPrice)} تومان`,
        sub: emami ? formatChange(emami.change24h) : 'مرجع زنده',
        accent: '#0F172A',
      },
      {
        label: 'ارزش ذاتی محاسبه‌شده',
        value: `${formatToman(emamiIntrinsic)} تومان`,
        sub: `وزن ۷.۳۱۹۷ گرم طلای خالص`,
        accent: '#9A742B',
      },
      {
        label: 'مبلغ حباب فعلی سکه',
        value: `${emamiBubbleToman >= 0 ? '+' : ''}${formatToman(emamiBubbleToman)} ت`,
        sub: `${emamiBubblePct >= 0 ? '+' : ''}${emamiBubblePct.toFixed(2)}% فاصله از ارزش ذاتی`,
        accent: emamiBubblePct > 18 ? '#DC2626' : emamiBubblePct < 4 ? '#059669' : '#B45309',
      },
      {
        label: 'طلای ۱۸ عیار (هر گرم)',
        value: `${formatToman(gold18kPrice)} تومان`,
        sub: `انس جهانی: $${Math.round(onsPrice).toLocaleString('en-US')}`,
        accent: '#0F172A',
      },
    ];

    const colW = CONTENT_W / 4;
    kpis.forEach((kpi, idx) => {
      const rightEdge = PAGE_W - MARGIN_X - idx * colW - 24;
      if (idx > 0) {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(PAGE_W - MARGIN_X - idx * colW, cardY + 22, 1, 92);
      }
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748B';
      ctx.font = '500 15px "Vazirmatn", sans-serif';
      ctx.fillText(kpi.label, rightEdge, cardY + 42);

      ctx.fillStyle = kpi.accent;
      ctx.font = '800 20px "Vazirmatn", sans-serif';
      ctx.fillText(kpi.value, rightEdge, cardY + 76);

      ctx.fillStyle = '#475569';
      ctx.font = '500 14px "Vazirmatn", sans-serif';
      ctx.fillText(kpi.sub, rightEdge, cardY + 104);
      ctx.restore();
    });

    // Intrinsic vs Bubble Bar
    const intrinsicShare =
      emamiPrice > 0
        ? Math.min(0.95, Math.max(0.15, emamiIntrinsic / emamiPrice))
        : 0.85;
    const barX = MARGIN_X + 24;
    const barY = cardY + 144;
    const barW = CONTENT_W - 48;
    const barH = 18;

    roundRectPath(ctx, barX, barY, barW, barH, 9);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();

    const intrinsicW = Math.round(barW * intrinsicShare);
    roundRectPath(ctx, barX, barY, intrinsicW, barH, 9);
    ctx.fillStyle = '#D4A853';
    ctx.fill();

    if (barW - intrinsicW > 8) {
      roundRectPath(ctx, barX + intrinsicW + 2, barY, barW - intrinsicW - 2, barH, 9);
      ctx.fillStyle = emamiBubblePct > 18 ? '#E11D48' : '#F59E0B';
      ctx.fill();
    }

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '500 14px "Vazirmatn", sans-serif';
    ctx.fillText(
      `سهم ارزش واقعی طلا: ${(intrinsicShare * 100).toFixed(1)}٪   |   سهم حباب بازار: ${(
        100 -
        intrinsicShare * 100
      ).toFixed(1)}٪`,
      PAGE_W - MARGIN_X - 24,
      cardY + 186
    );
    ctx.restore();

    page.cursorY += cardH + 28;
  }

  // SECTION 2: FX Rates, Gold Varieties & Global Benchmarks Table
  drawSectionHeading(
    '۲. تابلو نرخ ارز، طلا و شاخص‌های کلیدی لحظه‌ای',
    'آخرین نرخ‌های رصد شده از منابع مرجع داخلی و بین‌المللی'
  );

  const tableItems = [
    {
      name: 'دلار آزاد تهران',
      symbol: 'USD/IRR',
      price: `${formatToman(usdPrice)} تومان`,
      change: usd?.change24h ?? 0,
      note: 'نرخ مرجع اسکناس نقدی',
    },
    {
      name: 'تتر (Tether USDT)',
      symbol: 'USDT/IRR',
      price: `${formatToman(usdtPrice)} تومان`,
      change: usdt?.change24h ?? 0,
      note: `شکاف با دلار: ${usdtSpreadPct >= 0 ? '+' : ''}${usdtSpreadPct.toFixed(2)}%`,
    },
    {
      name: 'یورو آزاد',
      symbol: 'EUR/IRR',
      price: eur ? `${formatToman(eur.price)} تومان` : '---',
      change: eur?.change24h ?? 0,
      note: eur?.sourceLabel ?? 'TGJU',
    },
    {
      name: 'درهم امارات',
      symbol: 'AED/IRR',
      price: aed ? `${formatToman(aed.price)} تومان` : '---',
      change: aed?.change24h ?? 0,
      note: aed?.sourceLabel ?? 'TGJU',
    },
    {
      name: 'نیم‌سکه بهار آزادی',
      symbol: 'HALF-COIN',
      price: halfCoin ? `${formatToman(halfCoin.price)} تومان` : '---',
      change: halfCoin?.change24h ?? 0,
      note:
        halfCoin?.intrinsicValue && halfCoin.intrinsicValue > 0
          ? `حباب: ${(((halfCoin.price - halfCoin.intrinsicValue) / halfCoin.intrinsicValue) * 100).toFixed(1)}%`
          : 'طلا و سکه',
    },
    {
      name: 'انس جهانی طلا',
      symbol: 'XAU/USD',
      price: formatPrice(onsPrice, 'دلار'),
      change: ons?.change24h ?? 0,
      note: 'نرخ اسپات جهانی',
    },
    {
      name: 'بیت‌کوین',
      symbol: 'BTC/USD',
      price: btc ? formatPrice(btc.price, 'دلار') : '---',
      change: btc?.change24h ?? 0,
      note: 'بازار رمزارز جهانی',
    },
    {
      name: 'شاخص کل بورس تهران',
      symbol: 'TEDPIX',
      price: tse ? `${formatToman(tse.price)} واحد` : '---',
      change: tse?.change24h ?? 0,
      note: 'بورس اوراق بهادار',
    },
  ];

  const rowH = 44;
  const tableHeaderH = 40;
  ensureSpace(tableHeaderH + tableItems.length * rowH + 26);
  {
    const { ctx } = page;
    const tY = page.cursorY;
    const tH = tableHeaderH + tableItems.length * rowH;

    roundRectPath(ctx, MARGIN_X, tY, CONTENT_W, tH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Header row
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(MARGIN_X + 1, tY + 1, CONTENT_W - 2, tableHeaderH - 1);

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '700 14px "Vazirmatn", sans-serif';
    ctx.fillText('دارایی / نماد', PAGE_W - MARGIN_X - 20, tY + 26);
    ctx.fillText('نرخ لحظه‌ای', PAGE_W - MARGIN_X - 360, tY + 26);
    ctx.fillText('تغییر ۲۴ ساعته', PAGE_W - MARGIN_X - 620, tY + 26);
    ctx.fillText('توضیحات تحلیلی', PAGE_W - MARGIN_X - 810, tY + 26);
    ctx.restore();

    tableItems.forEach((item, idx) => {
      const rY = tY + tableHeaderH + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(MARGIN_X + 1, rY, CONTENT_W - 2, rowH);
      }
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(MARGIN_X + 1, rY, CONTENT_W - 2, 1);

      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 15px "Vazirmatn", sans-serif';
      ctx.fillText(`${item.name} (${item.symbol})`, PAGE_W - MARGIN_X - 20, rY + 27);

      ctx.font = '700 15px "Vazirmatn", sans-serif';
      ctx.fillText(item.price, PAGE_W - MARGIN_X - 360, rY + 27);

      ctx.fillStyle = item.change >= 0 ? '#059669' : '#DC2626';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillText(formatChange(item.change), PAGE_W - MARGIN_X - 620, rY + 27);

      ctx.fillStyle = '#475569';
      ctx.font = '400 14px "Vazirmatn", sans-serif';
      ctx.fillText(item.note, PAGE_W - MARGIN_X - 810, rY + 27);
      ctx.restore();
    });

    page.cursorY += tH + 30;
  }

  // SECTION 3: Smart AI Market Analysis
  const focusLabel =
    input.focus === 'gold'
      ? 'تمرکز بر طلا و سکه'
      : input.focus === 'fx'
        ? 'تمرکز بر ارز و تتر'
        : 'تحلیل جامع طلا و ارز';

  drawSectionHeading(
    `۳. جمع‌بندی تحلیل‌گر هوشمند (${focusLabel})`,
    input.analysis?.marketRegime
      ? `رژیم فعلی بازار: ${input.analysis.marketRegime}`
      : 'برآورد هوشمند داده‌های زنده بازار طلا، سکه و ارز'
  );

  if (input.analysis) {
    const { analysis } = input;

    // Pre-calculate text block height for clean boxing
    const measureCtx = page.ctx;
    measureCtx.font = '400 16px "Vazirmatn", sans-serif';
    const goldLines = wrapTextLines(measureCtx, analysis.goldOutlook, CONTENT_W - 56);
    const fxLines = wrapTextLines(measureCtx, analysis.fxOutlook, CONTENT_W - 56);
    const driverLinesList = analysis.keyDrivers.map((d, i) =>
      wrapTextLines(measureCtx, `${i + 1}. ${d}`, CONTENT_W - 56)
    );
    const riskLines = wrapTextLines(measureCtx, analysis.riskNote, CONTENT_W - 56);

    const totalDriversLines = driverLinesList.reduce((acc, l) => acc + l.length, 0);
    const estimatedBoxH =
      88 +
      (goldLines.length + fxLines.length + totalDriversLines + riskLines.length) * 26 +
      130;

    ensureSpace(Math.min(estimatedBoxH, 420));

    // Draw Headline Banner
    {
      const { ctx } = page;
      roundRectPath(ctx, MARGIN_X, page.cursorY, CONTENT_W, 56, 10);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 17px "Vazirmatn", sans-serif';
      ctx.fillText(analysis.headline, PAGE_W - MARGIN_X - 20, page.cursorY + 34);
      ctx.restore();
      page.cursorY += 72;
    }

    const drawAnalysisSubBlock = (heading: string, lines: string[], accentHex = '#9A742B') => {
      const blockH = 42 + lines.length * 26 + 18;
      ensureSpace(blockH);
      const { ctx } = page;
      roundRectPath(ctx, MARGIN_X, page.cursorY, CONTENT_W, blockH, 10);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = accentHex;
      ctx.font = '700 16px "Vazirmatn", sans-serif';
      ctx.fillText(heading, PAGE_W - MARGIN_X - 22, page.cursorY + 30);

      ctx.fillStyle = '#1E293B';
      ctx.font = '400 15.5px "Vazirmatn", sans-serif';
      lines.forEach((line, i) => {
        ctx.fillText(line, PAGE_W - MARGIN_X - 22, page.cursorY + 60 + i * 26);
      });
      ctx.restore();
      page.cursorY += blockH + 14;
    };

    drawAnalysisSubBlock('چشم‌انداز طلا، سکه و حباب ذاتی', goldLines, '#9A742B');
    drawAnalysisSubBlock('چشم‌انداز ارزهای خارجی و شکاف تتر', fxLines, '#0369A1');

    if (analysis.keyDrivers.length > 0) {
      const flatDriverLines = driverLinesList.flat();
      drawAnalysisSubBlock('محرک‌های کلیدی لحظه‌ای بازار', flatDriverLines, '#0F172A');
    }

    if (riskLines.length > 0) {
      drawAnalysisSubBlock('هشدار ریسک و سلب مسئولیت تحلیلی', riskLines, '#B91C1C');
    }
  } else {
    ensureSpace(80);
    const { ctx } = page;
    roundRectPath(ctx, MARGIN_X, page.cursorY, CONTENT_W, 64, 10);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '500 15px "Vazirmatn", sans-serif';
    ctx.fillText(
      'تحلیل متنی هوشمند در زمان تولید گزارش بارگذاری نشده بود؛ داده‌های عددی لحظه‌ای با موفقیت ثبت شدند.',
      PAGE_W - MARGIN_X - 22,
      page.cursorY + 38
    );
    ctx.restore();
    page.cursorY += 84;
  }

  // SECTION 4A (Optional): Academy Bubble Simulation Scenario
  if (input.academyScenario) {
    const sc = input.academyScenario;
    page.cursorY += 8;
    drawSectionHeading(
      '۴. سناریوی شبیه‌سازی‌شده آکادمی و فرمول ارزش ذاتی',
      'نتیجه آزمایش تغییرات دلار، انس جهانی و نرخ بازاری سکه در شبیه‌ساز آموزشی'
    );
    ensureSpace(170);
    const { ctx } = page;
    const boxY = page.cursorY;
    const boxH = 148;
    roundRectPath(ctx, MARGIN_X, boxY, CONTENT_W, boxH, 12);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const simCols = [
      { label: 'دلار فرضی سناریو', value: `${formatToman(sc.usdToman)} تومان` },
      { label: 'انس فرضی طلا', value: `$${sc.onsUsd.toLocaleString('en-US')}` },
      { label: 'ارزش ذاتی سناریو', value: `${formatToman(sc.intrinsicToman)} تومان` },
      {
        label: 'حباب سناریو',
        value: `${sc.bubblePercent >= 0 ? '+' : ''}${sc.bubblePercent.toFixed(2)}% (${formatToman(
          sc.bubbleToman
        )} ت)`,
      },
    ];
    const colW = CONTENT_W / 4;
    simCols.forEach((col, i) => {
      const rightX = PAGE_W - MARGIN_X - i * colW - 22;
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#92400E';
      ctx.font = '500 14px "Vazirmatn", sans-serif';
      ctx.fillText(col.label, rightX, boxY + 42);
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 17px "Vazirmatn", sans-serif';
      ctx.fillText(col.value, rightX, boxY + 74);
      ctx.restore();
    });

    ctx.save();
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#78350F';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText(
      `Formula: Intrinsic = (${sc.onsUsd} * ${sc.usdToman} / 31.1035) * 7.3197g  |  Scenario Coin = ${formatToman(
        sc.coinToman
      )} Toman`,
      MARGIN_X + 22,
      boxY + 120
    );
    ctx.restore();

    page.cursorY += boxH + 24;
  }

  // SECTION 4B (Optional): Portfolio Summary Table
  if (input.portfolioRows && input.portfolioRows.length > 0) {
    const rows = input.portfolioRows.slice(0, 8);
    page.cursorY += 8;
    drawSectionHeading(
      'خلاصه ارزش‌گذاری سبد دارایی (صرفاً محاسباتی)',
      typeof input.portfolioTotalToman === 'number'
        ? `مجموع ارزش روز برآوردی: ${formatToman(input.portfolioTotalToman)} تومان`
        : undefined
    );

    const rH = 40;
    const hH = 38;
    ensureSpace(hH + rows.length * rH + 24);
    const { ctx } = page;
    const pY = page.cursorY;
    const pH = hH + rows.length * rH;

    roundRectPath(ctx, MARGIN_X, pY, CONTENT_W, pH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(MARGIN_X + 1, pY + 1, CONTENT_W - 2, hH - 1);

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '700 14px "Vazirmatn", sans-serif';
    ctx.fillText('دارایی', PAGE_W - MARGIN_X - 20, pY + 25);
    ctx.fillText('مقدار', PAGE_W - MARGIN_X - 360, pY + 25);
    ctx.fillText('ارزش روز (تومان)', PAGE_W - MARGIN_X - 540, pY + 25);
    ctx.fillText('تغییر نسبت به مبنا', PAGE_W - MARGIN_X - 810, pY + 25);
    ctx.restore();

    rows.forEach((r, idx) => {
      const y = pY + hH + idx * rH;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(MARGIN_X + 1, y, CONTENT_W - 2, 1);

      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = '600 14.5px "Vazirmatn", sans-serif';
      ctx.fillText(`${r.nameFa} (${r.symbol})`, PAGE_W - MARGIN_X - 20, y + 25);
      ctx.fillText(String(r.amount), PAGE_W - MARGIN_X - 360, y + 25);
      ctx.fillText(formatToman(r.currentValueToman), PAGE_W - MARGIN_X - 540, y + 25);

      ctx.fillStyle = r.pnlToman >= 0 ? '#059669' : '#DC2626';
      ctx.font = '600 14px "Vazirmatn", sans-serif';
      ctx.fillText(
        `${r.pnlToman >= 0 ? '+' : ''}${formatToman(r.pnlToman)} (${
          r.pnlPercent >= 0 ? '+' : ''
        }${r.pnlPercent.toFixed(1)}%)`,
        PAGE_W - MARGIN_X - 810,
        y + 25
      );
      ctx.restore();
    });

    page.cursorY += pH + 20;
  }

  // Add page footers to every generated page
  pages.forEach((canvas, idx) => {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(MARGIN_X, PAGE_H - 68, CONTENT_W, 1);

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748B';
    ctx.font = '400 13px "Vazirmatn", sans-serif';
    ctx.fillText(
      'تولید شده توسط پایانه تحلیلی NEXORA · داده‌ها صرفاً جهت اطلاع‌رسانی بوده و توصیه خرید یا فروش نیستند.',
      PAGE_W - MARGIN_X,
      PAGE_H - 36
    );
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText(`Page ${idx + 1} / ${pages.length}`, MARGIN_X, PAGE_H - 36);
    ctx.restore();
  });

  // Compile all high-DPI canvases into a multi-page A4 PDF
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pages.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage('a4', 'portrait');
    const imgData = canvas.toDataURL('image/jpeg', 0.94);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  pdf.save(fileName);
  return fileName;
}
