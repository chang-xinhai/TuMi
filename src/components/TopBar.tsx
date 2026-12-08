import { useEffect, useState } from 'react';
import { Moon, RefreshCw, Sun } from 'lucide-react';
import type { PlatformId, PlatformStatus, ScanProgress, ThemeMode, ViewMode } from '../types';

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
 * Signature TuMi Compass Emblem — preserved in two crisp solid color forms:
 * - 'obsidian': Solid dark obsidian badge (for light surfaces / classic emblem)
 * - 'ivory': Solid brushed warm-ivory badge (for dark obsidian surfaces)
 */
export function TuMiLogo({
  size = 28,
  variant = 'obsidian',
}: {
  size?: number;
  variant?: 'obsidian' | 'ivory';
}) {
  const isIvory = variant === 'ivory';
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect
        width="64"
        height="64"
        rx="16"
        fill={isIvory ? '#F3EFE8' : '#121417'}
      />
      <circle
        cx="32"
        cy="32"
        r="19"
        stroke={isIvory ? '#121417' : '#FFFFFF'}
        strokeOpacity={isIvory ? '0.18' : '0.24'}
        strokeWidth="2.2"
      />
      <path
        d="M22 40.5L32 18L42 40.5L32 35.2L22 40.5Z"
        fill={isIvory ? '#121417' : '#FFFFFF'}
      />
      <circle cx="32" cy="30.5" r="2.7" fill={isIvory ? '#8A6D43' : '#C8AD82'} />
    </svg>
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
        {/* Left: Original Solid TuMi Emblem in Dual-Theme Form */}
        <div className="flex items-center gap-3">
          <TuMiLogo size={28} variant={isLightBar ? 'obsidian' : 'ivory'} />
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

        {/* Right: Accounts + Sun/Moon Theme Toggle + Sync */}
        <div className="flex items-center gap-2 text-[12px]">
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
                zuche.loggedIn
                  ? 'bg-[#4ADE80]'
                  : zuche.status === 'ready'
                    ? 'bg-[#C8AD82]'
                    : 'bg-white/40'
              }`}
            />
            <span>神州</span>
            <span className="hidden opacity-58 sm:inline">
              {zuche.loggedIn ? '会员' : '公开价'}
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
                ehi.status === 'ready' ? 'bg-[#C8AD82]' : 'bg-white/40'
              }`}
            />
            <span>一嗨</span>
            <span className="hidden opacity-58 sm:inline">
              {ehi.status === 'ready' ? '已连接' : '登录'}
            </span>
          </button>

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
