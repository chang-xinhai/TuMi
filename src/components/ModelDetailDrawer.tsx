import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Car,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Receipt,
  X,
} from 'lucide-react';
import type { AnchorPoint, CarSpecsResponse, Offer, VehicleModel } from '../types';
import { estimateRoundTripTaxi, formatDistance, haversineKm } from '../utils/coords';
import { BeijingMap, type MapMarkerItem } from './BeijingMap';

interface ModelDetailDrawerProps {
  model: VehicleModel | null;
  citiesQueryParam: string;
  origin: AnchorPoint;
  rentalDays: number;
  pickupTime: string;
  returnTime: string;
  zucheLoggedIn: boolean;
  onOpenZucheLogin: () => void;
  onClose: () => void;
}

type DrawerSort = 'total' | 'price' | 'distance';

interface ConfirmedQuote {
  loading?: boolean;
  payableTotal?: number;
  items?: { name: string; amount: string }[];
  error?: string;
}

export function ModelDetailDrawer({
  model,
  citiesQueryParam,
  origin,
  rentalDays,
  pickupTime,
  returnTime,
  zucheLoggedIn,
  onOpenZucheLogin,
  onClose,
}: ModelDetailDrawerProps) {
  const [sortBy, setSortBy] = useState<DrawerSort>('total');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [specs, setSpecs] = useState<CarSpecsResponse | null>(null);
  const [hydratedOffers, setHydratedOffers] = useState<Offer[] | null>(null);
  const [loadingOffers, setLoadingOffers] = useState(false);
  const [confirmedQuotes, setConfirmedQuotes] = useState<Record<string, ConfirmedQuote>>({});

  useEffect(() => {
    setSelectedId(null);
    setHoveredId(null);
    setCityFilter('all');
    setConfirmedQuotes({});
    setSpecs(null);
    setHydratedOffers(null);
    if (!model) return;
    let alive = true;

    // 1. Fetch Dongchedi specs & 3D links
    fetch(`/api/specs?model=${encodeURIComponent(model.displayName)}`)
      .then((r) => r.json())
      .then((json: CarSpecsResponse) => {
        if (alive) setSpecs(json);
      })
      .catch(() => {});

    // 2. Hydrate full cross-city live offers on-demand (< 15ms even across all 471 cities!)
    if (!model.offers || model.offers.length === 0) {
      setLoadingOffers(true);
      fetch(
        `/api/model?key=${encodeURIComponent(model.key)}&cities=${encodeURIComponent(citiesQueryParam)}`
      )
        .then((r) => r.json())
        .then((json) => {
          if (alive && json?.model?.offers) {
            setHydratedOffers(json.model.offers);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (alive) setLoadingOffers(false);
        });
    }

    return () => {
      alive = false;
    };
  }, [model?.key, citiesQueryParam]);

  const effectiveOffers = useMemo<Offer[]>(() => {
    if (!model) return [];
    if (hydratedOffers && hydratedOffers.length > 0) return hydratedOffers;
    return model.offers || [];
  }, [model, hydratedOffers]);

  const availableCities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of effectiveOffers) {
      counts.set(o.cityName, (counts.get(o.cityName) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [effectiveOffers]);

  useEffect(() => {
    if (!model) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [model, onClose]);

  const rankedOffers = useMemo(() => {
    if (!model) return [];
    const scoped =
      cityFilter === 'all'
        ? effectiveOffers
        : effectiveOffers.filter((o) => o.cityName === cityFilter);
    const list = scoped.map((offer) => {
      const distKm = haversineKm(origin.lat, origin.lon, offer.lat, offer.lon);
      const taxi = estimateRoundTripTaxi(distKm);
      const rent = Math.round(offer.dailyPrice * rentalDays);
      return { ...offer, distKm, taxi, rent, totalCost: rent + taxi };
    });
    list.sort((a, b) => {
      if (sortBy === 'price') return a.dailyPrice - b.dailyPrice || a.distKm - b.distKm;
      if (sortBy === 'distance') return a.distKm - b.distKm || a.dailyPrice - b.dailyPrice;
      return a.totalCost - b.totalCost || a.dailyPrice - b.dailyPrice;
    });
    return list;
  }, [model, effectiveOffers, cityFilter, origin, rentalDays, sortBy]);

  const markers = useMemo<MapMarkerItem[]>(() => {
    if (!model) return [];
    // Cap rendered pins smoothly to 220 highest-ranked offers when browsing all of China
    const sliced = rankedOffers.length > 220 ? rankedOffers.slice(0, 220) : rankedOffers;
    return sliced.map((o) => ({
      id: o.id,
      platform: o.platform,
      lat: o.lat,
      lon: o.lon,
      label: `[${o.cityName}] ${o.storeName} · ¥${o.dailyPrice}/天`,
      price: o.dailyPrice,
      isCheapest: o.dailyPrice === model.minDailyPrice,
      probed: true,
    }));
  }, [model, rankedOffers]);

  const platformMinPrices = useMemo(() => {
    const out: { zuche: number | null; ehi: number | null } = { zuche: null, ehi: null };
    if (!model) return out;
    for (const o of effectiveOffers) {
      if (o.platform === 'zuche') {
        out.zuche = out.zuche === null ? o.dailyPrice : Math.min(out.zuche, o.dailyPrice);
      } else {
        out.ehi = out.ehi === null ? o.dailyPrice : Math.min(out.ehi, o.dailyPrice);
      }
    }
    return out;
  }, [model, effectiveOffers]);

  const handleConfirmZucheQuote = async (offer: Offer) => {
    if (!zucheLoggedIn) {
      onOpenZucheLogin();
      return;
    }
    setConfirmedQuotes((prev) => ({ ...prev, [offer.id]: { loading: true } }));
    try {
      const res = await fetch('/api/zuche/confirm-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cityId: offer.cityId,
          zucheCityId: offer.zucheCityId,
          storeId: offer.storeId,
          modelId: offer.modelId,
          pickupTime,
          returnTime,
        }),
      });
      const json = await res.json();
      if (json.ok && json.payableTotal != null) {
        setConfirmedQuotes((prev) => ({
          ...prev,
          [offer.id]: { payableTotal: json.payableTotal, items: json.items || [] },
        }));
      } else {
        setConfirmedQuotes((prev) => ({
          ...prev,
          [offer.id]: { error: json.message || '暂无法核价' },
        }));
      }
    } catch {
      setConfirmedQuotes((prev) => ({ ...prev, [offer.id]: { error: '核价请求失败' } }));
    }
  };

  if (!model) return null;

  const dcd3DUrl =
    specs?.dongchedi3DUrl ||
    `https://www.dongchedi.com/search?keyword=${encodeURIComponent(model.displayName)}`;
  const dcdInfoUrl =
    specs?.dongchediUrl ||
    `https://www.dongchedi.com/search?keyword=${encodeURIComponent(model.displayName)}`;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#0B0E15]/48 p-3 backdrop-blur-xl sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex h-[91vh] w-full max-w-[1300px] flex-col overflow-hidden rounded-[22px] bg-[var(--canvas)] shadow-[0_38px_100px_rgba(0,0,0,0.55)] ring-1 ring-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Dark Obsidian Automotive Studio Stage */}
        <div
          className="relative px-6 py-5 text-white sm:px-8"
          style={{
            background:
              'radial-gradient(ellipse 70% 75% at 18% 24%, rgba(200,173,130,0.12) 0%, transparent 62%), linear-gradient(160deg, #161920 0%, #101218 100%)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="apple-press absolute top-5 right-5 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/[0.14] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex flex-col gap-5 pr-12 lg:flex-row lg:items-center lg:justify-between">
            {/* Car Studio Visual + Luminous Title */}
            <div className="flex items-center gap-6">
              <div className="relative flex h-24 w-44 shrink-0 items-center justify-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 bottom-1 h-4 rounded-full bg-black/70 blur-lg"
                />
                {model.imageUrl ? (
                  <img
                    src={model.imageUrl}
                    alt={model.displayName}
                    referrerPolicy="no-referrer"
                    className="relative z-10 max-h-full max-w-full object-contain drop-shadow-[0_16px_20px_rgba(0,0,0,0.58)]"
                  />
                ) : (
                  <Car className="h-10 w-10 text-white/30" />
                )}
              </div>

              <div>
                <div className="text-[12px] font-medium text-white/60">
                  {model.category} · {model.energyType}
                  {model.seats ? ` · ${model.seats}座` : ''}
                  {model.hasJingPlate ? ' · 含京牌' : ''}
                </div>
                <h2 className="mt-0.5 font-display text-[26px] font-semibold tracking-[-0.028em] text-white sm:text-[32px]">
                  {model.displayName}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-white/70 tabular-nums">
                  <span>
                    最低 <strong className="font-semibold text-white">¥{model.minDailyPrice}/天</strong>
                  </span>
                  {model.priceSpread > 0 && (
                    <span className="text-[#C8AD82]">跨店价差 ¥{model.priceSpread}/天</span>
                  )}
                  <span>
                    {model.cities.length > 4
                      ? `${model.cities.length} 城`
                      : model.cities.join(' · ')}{' '}
                    · {model.storeCount} 家网点
                  </span>
                  {platformMinPrices.zuche !== null && platformMinPrices.ehi !== null && (
                    <span className="inline-flex items-center gap-2 text-white">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                        神州 ¥{platformMinPrices.zuche}
                      </span>
                      <span className="text-white/30">/</span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#3B9EFF]" />
                        一嗨 ¥{platformMinPrices.ehi}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Single-Row Architectural Dongchedi 3D Actions */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
              <a
                href={dcd3DUrl}
                target="_blank"
                rel="noreferrer"
                className="gt-btn-ivory inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold whitespace-nowrap"
              >
                <Box className="h-4 w-4 shrink-0 text-[#8A6D43]" />
                <span>懂车帝 3D 全景看车</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-55" />
              </a>
              <a
                href={dcdInfoUrl}
                target="_blank"
                rel="noreferrer"
                className="apple-press inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.06] px-3.5 py-2.5 text-[12px] font-medium whitespace-nowrap text-white/88 hover:bg-white/[0.14]"
              >
                <span>完整参数配置</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-white/50" />
              </a>
            </div>
          </div>

          {/* Architectural Spec Ledger */}
          {specs?.specs && (
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-[14px] border border-white/[0.10] bg-white/[0.04] px-5 py-3.5 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { k: '指导价', v: specs.specs.guidePrice || '—' },
                { k: '长×宽×高', v: specs.specs.dimensions || '—' },
                { k: '轴距', v: specs.specs.wheelbase || '—' },
                { k: '驱动 / 底盘', v: specs.specs.drive || '—' },
                { k: '加速 / 性能', v: specs.specs.accel || '—' },
                { k: '动力 / 续航', v: specs.specs.range || '—' },
              ].map((item) => (
                <div key={item.k}>
                  <div className="text-[10px] font-medium text-white/48">{item.k}</div>
                  <div className="mt-0.5 truncate text-[13px] font-semibold text-white tabular-nums">
                    {item.v}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Split: Live Multi-City Map + Ranked Store Comparison */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left Map */}
          <div className="min-h-[260px] p-4 lg:col-span-7">
            <BeijingMap
              markers={markers}
              origin={origin}
              activeMarkerId={selectedId}
              hoveredMarkerId={hoveredId}
              fitToMarkersKey={`${model.key}-${rankedOffers.length}`}
              onSelectMarker={(m) => {
                setSelectedId(m.id);
                const el = document.getElementById(`offer-row-${m.id}`);
                el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              onHoverMarker={setHoveredId}
              hintText={
                model.cities.length > 4
                  ? `${model.displayName} · 覆盖 ${model.cities.length} 城 · 共 ${rankedOffers.length} 个实时报价`
                  : `${model.displayName} · 覆盖 ${model.cities.join(' / ')} 共 ${rankedOffers.length} 个实时报价`
              }
            />
          </div>

          {/* Right Ranked Store List */}
          <div className="flex min-h-0 flex-col border-t border-[var(--hairline)] bg-[var(--surface)] lg:col-span-5 lg:border-t-0 lg:border-l">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-5 py-3.5">
              <div className="min-w-0 truncate text-[13px] font-semibold text-[var(--ink)]">
                网点比价（起点：{origin.name}）
              </div>
              <div className="inline-flex shrink-0 rounded-full bg-[var(--surface-subtle)] p-0.5 text-[11px]">
                {(
                  [
                    { id: 'total', label: '综合最省' },
                    { id: 'price', label: '日租最低' },
                    { id: 'distance', label: '离我最近' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSortBy(tab.id)}
                    className={`rounded-full px-2.5 py-1 font-medium whitespace-nowrap transition ${
                      sortBy === tab.id
                        ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Nationwide City Quick-Filter Strip when vehicle spans > 2 cities */}
            {availableCities.length > 2 && (
              <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--hairline)] px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setCityFilter('all')}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    cityFilter === 'all'
                      ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  全部 ({availableCities.length}城)
                </button>
                {availableCities.map(([cName, cnt]) => (
                  <button
                    key={cName}
                    type="button"
                    onClick={() => setCityFilter(cName)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium tabular-nums transition ${
                      cityFilter === cName
                        ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {cName} {cnt}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {loadingOffers && rankedOffers.length === 0 && (
                <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-[var(--ink-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--champagne-ink)]" />
                  正在加载全国网点实时报价...
                </div>
              )}
              {rankedOffers.slice(0, 160).map((offer, idx) => {
                const isSelected = selectedId === offer.id;
                const isCheapest = offer.dailyPrice === model.minDailyPrice;
                const confirmed = confirmedQuotes[offer.id];
                return (
                  <div
                    key={offer.id}
                    id={`offer-row-${offer.id}`}
                    onClick={() => setSelectedId(offer.id)}
                    onMouseEnter={() => setHoveredId(offer.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className={`cursor-pointer rounded-[14px] p-4 transition ${
                      isSelected
                        ? 'bg-[var(--surface-elevated)] ring-1 ring-[var(--champagne)] shadow-md'
                        : 'bg-[var(--surface-subtle)] ring-1 ring-[var(--hairline)] hover:bg-[var(--surface-subtle-hover)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                          <span className="tabular-nums text-[var(--ink-tertiary)]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              offer.platform === 'ehi' ? 'bg-[#4E84A8]' : 'bg-[#C27B24]'
                            }`}
                          />
                          <span>{offer.platform === 'ehi' ? '一嗨' : '神州'}</span>
                          <span className="rounded-full bg-[var(--surface-subtle-hover)] px-2 py-0.5 text-[10px] text-[var(--ink)]">
                            {offer.cityName}
                          </span>
                          {isCheapest && (
                            <span className="font-semibold text-[var(--champagne-ink)]">全区最低</span>
                          )}
                        </div>

                        <h4 className="mt-1 truncate text-[14px] font-semibold text-[var(--ink)]">
                          {offer.storeName}
                        </h4>
                        <p className="mt-0.5 truncate text-[12px] text-[var(--ink-secondary)]">
                          {offer.district ? `${offer.district} · ` : ''}
                          {offer.storeAddress}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--ink-secondary)] tabular-nums">
                          <span className="font-medium text-[var(--ink)]">
                            距起点 {formatDistance(offer.distKm)}
                          </span>
                          {offer.hours && <span>{offer.hours}</span>}
                          {offer.selfService && <span>自助取还</span>}
                          <span>交通约 ¥{offer.taxi}</span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <div className="flex items-baseline justify-end gap-0.5">
                          <span className="font-display text-[20px] font-semibold leading-none tracking-[-0.02em] text-[var(--ink)]">
                            ¥{offer.dailyPrice}
                          </span>
                          <span className="text-[11px] text-[var(--ink-tertiary)]">/天</span>
                        </div>
                        <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                          {rentalDays}天租金 ¥{offer.rent}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-[var(--ink)]">
                          综合约 ¥{offer.totalCost}
                        </div>
                      </div>
                    </div>

                    {/* Confirmed Shenzhou Payable Breakdown */}
                    {confirmed?.payableTotal != null && (
                      <div className="mt-3 rounded-[12px] border border-[var(--champagne)]/35 bg-[var(--champagne)]/10 px-3.5 py-2.5 text-[12px]">
                        <div className="flex items-center justify-between font-semibold text-[var(--champagne-ink)]">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            账号实付总价（含服务费/保障）
                          </span>
                          <span className="tabular-nums">¥{confirmed.payableTotal}</span>
                        </div>
                        {confirmed.items && confirmed.items.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--ink-secondary)]">
                            {confirmed.items.slice(0, 5).map((it, i) => (
                              <span key={i}>
                                {it.name} {it.amount}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {confirmed?.error && (
                      <div className="mt-2.5 text-[11px] text-[#E56058]">{confirmed.error}</div>
                    )}

                    {/* Action Row */}
                    <div className="mt-3 flex items-center justify-between border-t border-[var(--hairline)] pt-2.5 text-[12px]">
                      {offer.platform === 'zuche' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleConfirmZucheQuote(offer);
                          }}
                          disabled={confirmed?.loading}
                          className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-50"
                        >
                          {confirmed?.loading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--champagne-ink)]" />
                          ) : (
                            <Receipt className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {zucheLoggedIn ? '核对账号实付总价' : '登录神州查实付价'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--ink-tertiary)]">
                          一嗨已按当前账号拉取实时价
                        </span>
                      )}

                      <a
                        href={offer.bookingUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 font-medium text-[var(--champagne-ink)] hover:underline"
                      >
                        前往官网预订
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
