import { ArrowUpLeft } from 'lucide-react';
import type { SponsoredPartner } from '../types/market.ts';

interface SponsoredShowcaseProps {
  sponsors: SponsoredPartner[];
}

export function SponsoredShowcase({ sponsors }: SponsoredShowcaseProps) {
  if (!sponsors || sponsors.length === 0) return null;

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#10141A] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-white/10">
        <div>
          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border border-[#D4A853]/40 bg-[#D4A853]/10 text-[#9A742B] dark:text-[#D4A853] mb-1">
            حمایت‌شده
          </span>
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
            معرفی همکاران و سرویس‌های برگزیده بازار
          </h3>
        </div>
        <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
          جایگاه معرفی همکار تجاری (اسپانسر)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sponsors.map((sp) => (
          <a
            key={sp.id}
            href={sp.targetUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="group p-4 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#090B0E] hover:border-[#D4A853]/60 transition-colors flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {sp.category}
                </span>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#D4A853]/15 text-[#9A742B] dark:text-[#D4A853]">
                  {sp.badgeLabel || 'حمایت‌شده'}
                </span>
              </div>
              <h4 className="text-sm font-bold text-neutral-950 dark:text-white group-hover:text-[#9A742B] dark:group-hover:text-[#D4A853] transition-colors">
                {sp.title}
              </h4>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1.5 leading-relaxed">
                {sp.description}
              </p>
            </div>
            <div className="flex items-center gap-1 text-xs font-medium text-[#9A742B] dark:text-[#D4A853]">
              <span>مشاهده وب‌سایت همکار</span>
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
