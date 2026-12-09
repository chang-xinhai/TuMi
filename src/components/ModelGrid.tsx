import { useState } from 'react';
import { ArrowUpRight, Car, Check, Scale } from 'lucide-react';
import type { AnchorPoint, VehicleModel } from '../types';
import { estimateRoundTripTaxi, formatDistance, haversineKm } from '../utils/coords';

export interface EnrichedModel extends VehicleModel {
  nearestKm: number;
  bestTotalCost: number;
  bestTotalStoreName: string;
}

function StudioCarImage({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <Car className="h-14 w-14 text-[var(--ink-tertiary)]" />;
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="car-render max-h-36 max-w-[90%] object-contain"
    />
  );
}

interface ModelGridProps {
  models: EnrichedModel[];
  origin: AnchorPoint;
  rentalDays: number;
  loading: boolean;
  compareKeys: string[];
  onToggleCompare: (key: string) => void;
  onSelectModel: (model: EnrichedModel) => void;
}

export function ModelGrid({
  models,
  rentalDays,
  loading,
  compareKeys,
  onToggleCompare,
  onSelectModel,
}: ModelGridProps) {
  if (loading && models.length === 0) {
    return (
      <section className="mx-auto max-w-[1420px] px-5 py-8 sm:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="gallery-plinth h-[310px] animate-pulse p-4" />
          ))}
        </div>
      </section>
    );
  }

  if (models.length === 0) {
    return (
      <section className="mx-auto max-w-[1420px] px-5 py-20 text-center sm:px-8">
        <div className="gallery-plinth mx-auto max-w-md px-8 py-12">
          <Car className="mx-auto h-10 w-10 text-[var(--ink-tertiary)]" />
          <h3 className="mt-4 font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            当前条件下暂无可租车型
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
            可以清空关键词、勾选更多城市，或点击上方「实时检索」拉取最新车源。
          </p>
        </div>
      </section>
    );
  }

  return (
    <section id="showroom-grid" className="mx-auto max-w-[1420px] px-5 pt-5 pb-24 sm:px-8">
      <div className="mb-5 flex items-baseline justify-between">
        <div className="flex items-baseline gap-3">
          <span className="text-[11px] font-medium tracking-[0.24em] text-[var(--champagne-ink)] uppercase">
            The Collection
          </span>
          <h2 className="font-display text-[19px] font-medium tracking-[0.01em] text-[var(--ink)]">
            全部车库
          </h2>
          <span className="text-[12px] font-medium text-[var(--ink-tertiary)] tabular-nums">
            {models.length} Models
          </span>
        </div>
        <span className="hidden text-[11px] font-medium tracking-[0.14em] text-[var(--ink-tertiary)] uppercase sm:inline">
          Click any vehicle for 3D &amp; live stores
        </span>
      </div>

      {/* Optimal 4-Column Dual-Theme Architectural Showroom Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {models.map((model) => {
          const isCompared = compareKeys.includes(model.key);
          const cityText =
            model.cities.length <= 2 ? model.cities.join('·') : `${model.cities.length}城`;

          const topTag = [
            model.category,
            model.isNewEnergy ? model.energyType : null,
            model.hasJingPlate ? '京牌' : null,
          ]
            .filter(Boolean)
            .slice(0, 2)
            .join(' · ');

          const hookText = model.guidePrice
            ? `MSRP ${model.guidePrice}${model.specHighlight ? ` · ${model.specHighlight.split(' · ')[0]}` : ''}`
            : model.specHighlight ||
              [
                model.seats ? `${model.seats}座` : null,
                model.has24h ? '24h取还' : null,
                model.hasSelfService ? '自助取还' : null,
              ]
                .filter(Boolean)
                .join(' · ') ||
              model.cheapestStore.storeName;

          return (
            <article
              key={model.key}
              onClick={() => onSelectModel(model)}
              className={`gallery-plinth group flex cursor-pointer flex-col justify-between p-3.5 ${
                isCompared ? '!border-[var(--champagne)] ring-1 ring-[var(--champagne)]/45' : ''
              }`}
            >
              {/* Sculpted Studio Plinth (adapts to Obsidian Dark or Mineral Light) */}
              <div className="studio-floor relative flex h-44 flex-col justify-between p-3.5">
                <div className="relative z-10 flex items-center justify-between gap-1.5">
                  <span className="rounded-full border border-[var(--hairline)] bg-[var(--surface)]/80 px-2.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] backdrop-blur-sm">
                    {topTag}
                  </span>
                  {model.priceSpread >= 40 ? (
                    <span className="rounded-full border border-[var(--hairline)] bg-[var(--surface)]/90 px-2.5 py-0.5 text-[10px] font-medium text-[var(--ink)] tabular-nums">
                      省{' '}
                      <span className="font-semibold text-[var(--champagne-ink)]">
                        ¥{model.priceSpread}
                      </span>
                    </span>
                  ) : model.isLuxury ? (
                    <span className="rounded-full border border-[var(--champagne)]/40 bg-[var(--surface)]/90 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.08em] text-[var(--champagne-ink)] uppercase">
                      Luxury
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-1 items-center justify-center px-1 pb-1.5">
                  <StudioCarImage src={model.imageUrl} alt={model.displayName} />
                </div>
              </div>

              {/* Clean Architectural Exhibition Typography */}
              <div className="px-1.5 pt-3.5 pb-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate font-display text-[17px] font-medium tracking-[-0.018em] text-[var(--ink)]">
                    {model.displayName}
                  </h3>
                  <div className="flex shrink-0 items-center gap-1.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                    {model.platforms.includes('zuche') && (
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#C27B24]" />
                        神州
                      </span>
                    )}
                    {model.platforms.includes('ehi') && (
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#4E84A8]" />
                        一嗨
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]">
                  {hookText}
                </p>

                <div className="mt-3 flex items-end justify-between gap-2 border-t border-[var(--hairline)] pt-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-0.5 whitespace-nowrap">
                      <span className="font-display text-[22px] font-semibold leading-none tracking-[-0.03em] text-[var(--ink)] tabular-nums">
                        ¥{model.minDailyPrice}
                      </span>
                      <span className="text-[11px] font-medium text-[var(--ink-tertiary)]">
                        /天起
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-[var(--ink-tertiary)] tabular-nums">
                      {cityText} {model.storeCount}店 · 最近 {formatDistance(model.nearestKm)} ·{' '}
                      {rentalDays}天约¥{model.bestTotalCost}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleCompare(model.key);
                      }}
                      aria-label={isCompared ? `移出对比 ${model.displayName}` : `加入对比 ${model.displayName}`}
                      title={isCompared ? '移出车型对比' : '加入车型对比（最多4款）'}
                      className={`apple-press flex h-8 w-8 items-center justify-center rounded-full border transition ${
                        isCompared
                          ? 'border-[var(--champagne)] bg-[var(--champagne)]/16 text-[var(--champagne-ink)]'
                          : 'border-[var(--hairline-strong)] text-[var(--ink-secondary)] opacity-75 hover:border-[var(--ink)] hover:text-[var(--ink)] hover:opacity-100'
                      }`}
                    >
                      {isCompared ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                    </button>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--hairline-strong)] text-[var(--ink-secondary)] transition group-hover:border-[var(--ivory)] group-hover:bg-[var(--ivory)] group-hover:text-[var(--canvas)]">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function enrichModelWithOrigin(
  model: VehicleModel,
  origin: AnchorPoint,
  rentalDays: number
): EnrichedModel {
  // Fast path for lean nationwide API payloads (server pre-computed exact nearestKm & bestTotalCost)
  if (!model.offers || model.offers.length === 0) {
    const fallbackDist =
      model.nearestKm !== undefined
        ? model.nearestKm
        : haversineKm(origin.lat, origin.lon, model.cheapestStore.lat, model.cheapestStore.lon);
    const fallbackCost =
      model.bestTotalCost !== undefined
        ? model.bestTotalCost
        : Math.round(model.minDailyPrice * rentalDays) + estimateRoundTripTaxi(fallbackDist);
    return {
      ...model,
      nearestKm: Number.isFinite(fallbackDist) ? fallbackDist : 0,
      bestTotalCost: Number.isFinite(fallbackCost) ? fallbackCost : model.minTotalPrice,
      bestTotalStoreName:
        model.bestTotalStoreName || `${model.cheapestStore.cityName} · ${model.cheapestStore.storeName}`,
    };
  }

  let nearestKm = Infinity;
  let bestTotalCost = Infinity;
  let bestTotalStoreName = model.cheapestStore.storeName;

  for (const offer of model.offers) {
    const dist = haversineKm(origin.lat, origin.lon, offer.lat, offer.lon);
    if (dist < nearestKm) nearestKm = dist;
    const taxi = estimateRoundTripTaxi(dist);
    const total = Math.round(offer.dailyPrice * rentalDays) + taxi;
    if (total < bestTotalCost) {
      bestTotalCost = total;
      bestTotalStoreName = offer.storeName;
    }
  }

  return {
    ...model,
    nearestKm: Number.isFinite(nearestKm) ? nearestKm : 0,
    bestTotalCost: Number.isFinite(bestTotalCost) ? bestTotalCost : model.minTotalPrice,
    bestTotalStoreName,
  };
}
