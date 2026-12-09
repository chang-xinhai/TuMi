import { useEffect, useState } from 'react';
import { X, Chrome, RefreshCw, ShieldCheck, CheckCircle2, Trash2 } from 'lucide-react';
import type { BrowserSessionInfo, PlatformId, PlatformStatus } from '../types';

interface AccountConnectModalProps {
  open: boolean;
  initialTab: PlatformId;
  onClose: () => void;
  platforms: Record<PlatformId, PlatformStatus>;
  zucheSession: BrowserSessionInfo;
  ehiSession: BrowserSessionInfo;
  selectedCityIds: string[];
  scanning: boolean;
  onRefreshData: () => void;
}

export function AccountConnectModal({
  open,
  initialTab,
  onClose,
  platforms,
  zucheSession,
  ehiSession,
  selectedCityIds,
  scanning,
  onRefreshData,
}: AccountConnectModalProps) {
  const [tab, setTab] = useState<PlatformId>(initialTab);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setFeedback(null);
    setError(null);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isZuche = tab === 'zuche';
  const status = platforms[tab];
  const session = isZuche ? zucheSession : ehiSession;

  const handleOpenChrome = async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(isZuche ? '/api/zuche/connect' : '/api/ehi/connect', {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '打开 Chrome 失败');
      setFeedback(json.message);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAndSync = async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      if (isZuche) {
        const res = await fetch('/api/zuche/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ syncCities: selectedCityIds }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || '验证失败');
        setFeedback(json.message);
      } else {
        const res = await fetch('/api/ehi/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cityIds: selectedCityIds }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || '同步失败');
        setFeedback(`已启动一嗨同步（覆盖已选 ${selectedCityIds.length} 个城市），进度见顶部状态胶囊。`);
      }
      onRefreshData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);
    try {
      await fetch(isZuche ? '/api/zuche/disconnect' : '/api/ehi/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearProfile: true }),
      });
      setFeedback(`已清除本地${isZuche ? '神州' : '一嗨'}登录会话。`);
      onRefreshData();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#0B0E15]/40 p-4 backdrop-blur-lg"
      onClick={onClose}
    >
      <div
        className="gt-popover w-full max-w-[520px] overflow-hidden rounded-[22px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-5">
          <div>
            <h3 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
              连接租车账号
            </h3>
            <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)]">
              使用独立本地 Chrome 登录，直接拉取您账号的真实会员价与可下单总额
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="apple-press flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--ink)] hover:bg-[var(--surface-subtle-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {/* Segmented Tabs: 神州 / 一嗨 */}
          <div className="mb-5 grid grid-cols-2 rounded-full bg-[var(--surface-subtle)] p-1">
            {(
              [
                { id: 'zuche', label: '神州租车（会员价/实付核价）' },
                { id: 'ehi', label: '一嗨租车（登录解锁全城）' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setFeedback(null);
                  setError(null);
                }}
                className={`apple-press rounded-full py-2 text-[12px] font-medium transition ${
                  tab === item.id
                    ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Current Session Box */}
          <div className="rounded-[16px] border border-[var(--hairline)] bg-[var(--surface-subtle)] p-4 text-[13px]">
            <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
              <CheckCircle2
                className={`h-4 w-4 ${
                  (isZuche ? status.loggedIn : status.status === 'ready')
                    ? 'text-[#4ADE80]'
                    : 'text-[var(--ink-tertiary)]'
                }`}
              />
              <span>
                {isZuche
                  ? status.loggedIn
                    ? '神州会员已登录'
                    : '当前为神州访客模式（登录后可看会员价与实付总价）'
                  : status.status === 'ready' || status.loggedIn
                    ? '一嗨会员已登录'
                    : '当前为一嗨访客模式（需本地登录后查看库存与会员价）'}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">{status.message}</p>
          </div>

          {/* Clean 3 steps */}
          <ol className="mt-4 space-y-2.5 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
            <li>
              <strong className="text-[var(--ink)]">1. 打开独立窗口</strong> — 点击下方按钮打开本机
              Chrome（数据隔离在本地 <code className="text-[var(--ink)]">data/{tab}-chrome-profile</code>，不影响日常浏览器）。
            </li>
            <li>
              <strong className="text-[var(--ink)]">2. 正常登录您的账号</strong> — 在弹出的官方页面使用手机号验证码或密码登录。
            </li>
            <li>
              <strong className="text-[var(--ink)]">3. 同步所选城市真实价格</strong> — 回到这里点击同步，即可按您的账号身份拉取当前所选{' '}
              {selectedCityIds.length} 个城市的实时车源。
            </li>
          </ol>

          <div className="mt-4 flex items-center gap-2 rounded-[14px] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-[11px] text-[var(--ink-secondary)]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--champagne-ink)]" />
            所有登录态仅保存在您的本机磁盘，途觅无任何云端服务器或数据上传。
          </div>

          {feedback && (
            <div className="mt-3 rounded-[14px] border border-[var(--champagne)]/30 bg-[var(--champagne)]/12 px-3.5 py-2.5 text-[12px] font-medium text-[var(--champagne-ink)]">
              {feedback}
            </div>
          )}
          {error && (
            <div className="mt-3 rounded-[14px] bg-[#FF3B30]/12 px-3.5 py-2.5 text-[12px] font-medium text-[#E56058]">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || !session.chromeAvailable}
                onClick={handleOpenChrome}
                className="gt-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-semibold disabled:opacity-45"
              >
                <Chrome className="h-4 w-4" />
                打开 Chrome 登录{isZuche ? '神州' : '一嗨'}
              </button>
              <button
                type="button"
                disabled={busy || scanning}
                onClick={handleVerifyAndSync}
                className="apple-press inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--surface-subtle)] px-4 py-2.5 text-[13px] font-medium text-[var(--ink)] hover:border-[var(--champagne)] disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                {isZuche ? '验证并同步会员价' : '同步一嗨数据'}
              </button>
            </div>

            {session.profileExists && (
              <button
                type="button"
                disabled={busy}
                onClick={handleDisconnect}
                className="apple-press inline-flex items-center gap-1 rounded-full px-3 py-2 text-[12px] font-medium text-[var(--ink-tertiary)] hover:bg-[#FF3B30]/12 hover:text-[#E56058]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                清除会话
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
