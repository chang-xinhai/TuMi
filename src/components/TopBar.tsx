import { useEffect, useState } from 'react';
import { Globe, Moon, RefreshCw, Sun } from 'lucide-react';
import type { PlatformId, PlatformStatus, ScanProgress, ThemeMode, ViewMode } from '../types';
import { assetUrl, IS_STATIC_MODE } from '../utils/api';

interface TopBarProps {
  viewMode: ViewMode;
  onChangeViewMode: (m: ViewMode) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  platforms: Record<PlatformId, PlatformStatus>;
  scanProgress: ScanProgress;
  regionSummaryLabel: string;
  uniqueModelCount: number;
  silentSyncing?: boolean;
  onOpenAccountModal: (tab: PlatformId) => void;
  onRefresh: () => void;
}

/**
 * Bespoke Frameless TuMi Architectural Crest (Nano Banana crafted, true alpha cutout):
 * - 'gold': Brushed champagne-gold winged T/M crest floating directly on obsidian & hero sky
 * - 'obsidian': Matte architectural obsidian-graphite crest engraved on warm limestone light surfaces
 */
export function TuMiLogo({
  size = 32,
  variant = 'gold',
}: {
  size?: number;
  variant?: 'gold' | 'obsidian';
}) {
  return (
    <img
      src={assetUrl(variant === 'obsidian' ? 'tumi-mark-dark.png' : 'tumi-mark-gold.png')}
      alt="TuMi Emblem"
      width={size}
      height={size}
      draggable={false}
      className="block shrink-0 object-contain select-none transition-opacity duration-200"
      style={{
        width: size,
        height: size,
        filter:
          variant === 'gold'
            ? 'drop-shadow(0 2px 10px rgba(0, 0, 0, 0.35))'
            : 'none',
      }}
    />
  );
}

export function TopBar({
  viewMode,
  onChangeViewMode,
  theme,
  onToggleTheme,
  platforms,
  scanProgress,
  regionSummaryLabel,
  uniqueModelCount,
  silentSyncing = false,
  onOpenAccountModal,
  onRefresh,
}: TopBarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const zuche = platforms.zuche;
  const ehi = platforms.ehi;
  const pct =
    scanProgress.total > 0
      ? Math.min(100, Math.round((scanProgress.completed / scanProgress.total) * 100))
      : 0;

  const isOverHero = viewMode === 'models' && !scrolled;
  const isLightBar = (viewMode === 'map' || scrolled) && theme === 'light';

  return (
    <header
      className={`fixed inset-x-0 top-0 z-[900] transition-all duration-300 ${
        isLightBar
          ? 'border-b border-black/[0.08] bg-[#F6F5F1]/90 text-[#121417] backdrop-blur-xl'
          : isOverHero
            ? 'bg-gradient-to-b from-[#0C1018]/44 via-[#0C1018]/14 to-transparent text-white'
            : 'border-b border-white/[0.08] bg-[#0E1016]/88 text-white backdrop-blur-xl'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1420px] items-center justify-between gap-4 px-5 sm:px-8">
        {/* Left: Frameless Integrated TuMi Architectural Crest */}
        <div className="flex items-center gap-2.5">
          <TuMiLogo size={34} variant={isLightBar ? 'obsidian' : 'gold'} />
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[16px] font-semibold tracking-[0.04em]">途觅</span>
            <span
              className={`text-[11px] font-medium tracking-[0.22em] uppercase ${
                isLightBar ? 'text-[#121417]/50' : 'text-white/60'
              }`}
            >
              TuMi
            </span>
          </div>
          <span
            className={`hidden h-3 w-px md:block ${
              isLightBar ? 'bg-[#121417]/15' : 'bg-white/22'
            }`}
          />
          <span
            className={`hidden items-center gap-1.5 text-[11px] tracking-[0.06em] tabular-nums md:inline-flex ${
              isLightBar ? 'text-[#121417]/55' : 'text-white/64'
            }`}
          >
            {silentSyncing && (
              <span
                className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#C8AD82]"
                title="后台静默更新实时报价"
              />
            )}
            <span>
              {regionSummaryLabel} · {uniqueModelCount} 车型
            </span>
          </span>
        </div>

        {/* Center: Minimalist Editorial Navigation */}
        <nav aria-label="视图切换" className="flex items-center gap-7">
          {(
            [
              { id: 'models', label: '展厅选车', en: 'Gallery' },
              { id: 'map', label: '地图探索', en: 'Map' },
            ] as const
          ).map((item) => {
            const active = viewMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeViewMode(item.id)}
                className={`relative py-2 text-[13px] font-medium tracking-[0.04em] transition ${
                  active
                    ? isLightBar
                      ? 'text-[#121417]'
                      : 'text-white'
                    : isLightBar
                      ? 'text-[#121417]/50 hover:text-[#121417]'
                      : 'text-white/60 hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`ml-1.5 hidden text-[10px] tracking-[0.14em] uppercase sm:inline ${
                    active ? 'opacity-65' : 'opacity-40'
                  }`}
                >
                  {item.en}
                </span>
                {active && (
                  <span
                    className={`absolute inset-x-0 bottom-0 h-[1.5px] rounded-full ${
                      isLightBar ? 'bg-[#121417]' : 'bg-[#C8AD82]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Accounts (or Public Snapshot Badge on GitHub Pages) + Sun/Moon Theme Toggle + Sync */}
        <div className="flex items-center gap-2 text-[12px]">
          {IS_STATIC_MODE ? (
            <button
              type="button"
              onClick={() => onOpenAccountModal('zuche')}
              title="当前为 GitHub Pages 定时同步公开快照（本地运行可解锁神州/一嗨会员实付价）"
              className={`apple-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
                isLightBar
                  ? 'border border-black/[0.09] bg-white/80 text-[#121417] hover:bg-white'
                  : 'border border-white/18 bg-white/[0.06] text-white/90 hover:bg-white/[0.14]'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-[#C8AD82]" />
              <span>公开快照</span>
              <span className="hidden opacity-55 sm:inline">定时同步</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAccountModal('zuche')}
                title={zuche.message}
                className={`apple-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
                  isLightBar
                    ? 'border border-black/[0.09] bg-white/80 text-[#121417] hover:bg-white'
                    : 'border border-white/18 bg-white/[0.06] text-white/90 hover:bg-white/[0.14]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    zuche.loggedIn ? 'bg-[#4ADE80]' : 'bg-[#C8AD82]/70'
                  }`}
                />
                <span>神州</span>
                <span className="hidden opacity-60 sm:inline">
                  {zuche.loggedIn ? '会员' : '访客'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAccountModal('ehi')}
                title={ehi.message}
                className={`apple-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
                  isLightBar
                    ? 'border border-black/[0.09] bg-white/80 text-[#121417] hover:bg-white'
                    : 'border border-white/18 bg-white/[0.06] text-white/90 hover:bg-white/[0.14]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    ehi.status === 'ready' || ehi.loggedIn ? 'bg-[#4ADE80]' : 'bg-[#C8AD82]/70'
                  }`}
                />
                <span>一嗨</span>
                <span className="hidden opacity-60 sm:inline">
                  {ehi.status === 'ready' || ehi.loggedIn ? '会员' : '访客'}
                </span>
              </button>
            </>
          )}

          {/* Sun / Moon Theme Switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? '切换浅色石灰石展厅' : '切换暗黑曜石展厅'}
            title={theme === 'dark' ? '切换浅色展厅' : '切换暗黑展厅'}
            className={`apple-press flex h-8 w-8 items-center justify-center rounded-full transition ${
              isLightBar
                ? 'border border-black/[0.09] bg-white/80 text-[#121417] hover:bg-white'
                : 'border border-white/18 bg-white/[0.06] text-[#DFC8A2] hover:bg-white/[0.14] hover:text-white'
            }`}
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {!IS_STATIC_MODE && (
            <button
              type="button"
              disabled={scanProgress.running}
              onClick={onRefresh}
              title="刷新当前所选城市实时车源"
              className={`apple-press flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-45 ${
                isLightBar
                  ? 'border border-black/[0.09] bg-white/80 text-[#121417] hover:bg-white'
                  : 'border border-white/18 bg-white/[0.06] text-white/88 hover:bg-white/[0.14]'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${scanProgress.running ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Hairline scan progress bar */}
      {scanProgress.running && (
        <div className="border-t border-white/10 bg-[#0E1016]/94 text-white">
          <div className="mx-auto flex max-w-[1420px] items-center justify-between gap-4 px-5 py-1.5 text-[11px] text-white/72 sm:px-8">
            <span className="truncate">{scanProgress.message || '正在同步所选城市实时车源...'}</span>
            <span className="shrink-0 font-medium text-[#C8AD82] tabular-nums">{pct}%</span>
          </div>
          <div className="h-[1.5px] w-full bg-white/10">
            <div
              className="h-full bg-[#C8AD82] transition-all duration-300"
              style={{ width: `${Math.max(8, pct)}%` }}
            />
          </div>
        </div>
      )}
    </header>
  );
}
