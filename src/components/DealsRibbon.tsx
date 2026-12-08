import { ArrowUpRight, Car } from 'lucide-react';
import type { DealCard } from '../types';

interface DealsRibbonProps {
  deals: DealCard[];
  onSelectModelKey: (modelKey: string) => void;
}

const ACCENT_STYLES: Record<DealCard['accent'], { kicker: string }> = {
  emerald: { kicker: 'BEST VALUE' },
  amber: { kicker: 'LUXURY' },
  blue: { kicker: 'ALL-TERRAIN' },
  rose: { kicker: 'ARBITRAGE' },
};

export function DealsRibbon({ deals, onSelectModelKey }: DealsRibbonProps) {
  if (!deals.length) return null;

  return (
    <section
      className="relative pb-12 pt-5"
      style={{
        background: 'linear-gradient(180deg, #101218 0%, #13161D 100%)',
      }}
    >
      <div className="mx-auto max-w-[1420px] px-5 sm:px-8">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span className="text-[11px] font-medium tracking-[0.26em] text-[#C8AD82]/85 uppercase">
              Curated Selection
            </span>
            <h2 className="font-display text-[17px] font-medium tracking-[0.02em] text-white/92">
              精选车源
            </h2>
          </div>
          <span className="hidden text-[11px] font-medium tracking-[0.20em] text-white/36 uppercase sm:inline">
            Live Fleet · Instant Rates
          </span>
        </div>

        {/* Optimal 4-Column Obsidian Architectural Showcase */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {deals.slice(0, 4).map((deal) => {
            const theme = ACCENT_STYLES[deal.accent] || ACCENT_STYLES.blue;
            return (
              <button
                key={deal.id}
                type="button"
                onClick={() => onSelectModelKey(deal.modelKey)}
                className="studio-dark-plinth group flex flex-col justify-between overflow-hidden p-5 text-left"
              >
                {/* Minimal Hairline Kicker + Action */}
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 text-[10px] font-medium tracking-[0.08em] text-[#DFC8A2]">
                    <span className="text-white/55">{theme.kicker}</span>
                    <span className="text-white/25">·</span>
                    <span>{deal.badge}</span>
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.10] text-white/58 transition group-hover:border-[#C8AD82]/50 group-hover:text-white">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>

                {/* Dramatic Studio Car Stage */}
                <div className="relative my-2 flex h-36 items-center justify-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-8 bottom-2 h-4 rounded-full bg-black/75 blur-lg"
                  />
                  {deal.imageUrl ? (
                    <img
                      src={deal.imageUrl}
                      alt={deal.title}
                      referrerPolicy="no-referrer"
                      className="car-render relative z-10 max-h-34 max-w-[90%] object-contain"
                    />
                  ) : (
                    <Car className="h-12 w-12 text-white/22" />
                  )}
                </div>

                {/* Architectural Label + Price */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="truncate font-display text-[18px] font-medium tracking-[-0.015em] text-white">
                      {deal.title}
                    </h3>
                    {deal.guidePrice && (
                      <span className="shrink-0 text-[10px] font-medium text-white/40 tabular-nums">
                        MSRP {deal.guidePrice}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-white/48">{deal.subtitle}</p>

                  <div className="mt-3.5 flex items-end justify-between border-t border-white/[0.08] pt-3">
                    <div className="flex items-baseline gap-1 whitespace-nowrap">
                      <span className="font-display text-[24px] font-semibold leading-none tracking-[-0.03em] text-white tabular-nums">
                        ¥{deal.dailyPrice}
                      </span>
                      <span className="text-[11px] text-white/44">/天</span>
                    </div>
                    <span className="text-[11px] font-medium tracking-[0.06em] text-[#C8AD82] transition group-hover:translate-x-0.5 group-hover:text-white">
                      Explore →
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
