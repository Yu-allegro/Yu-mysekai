import React, { lazy, Suspense, useState } from 'react';
import {
  Armchair,
  CloudDownload,
  HelpCircle,
  Map as MapIcon,
  MessageSquareHeart,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { useApp, type NavTab } from '../context/AppContext';
import { formatStateTimeFull, formatStateTimeShort } from '../lib/timeFormat';
import { findThemeSeed } from '../theme/seeds';

const ThemePicker = lazy(() =>
  import('./ThemePicker').then((m) => ({ default: m.ThemePicker })),
);

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'map', label: '资源地图', shortLabel: '地图', icon: MapIcon },
  { id: 'talks', label: '角色对话', shortLabel: '对话', icon: MessageSquareHeart },
  { id: 'fixtures', label: '家具蓝图', shortLabel: '家具', icon: Armchair },
  { id: 'sync', label: '同步与更新', shortLabel: '同步', icon: CloudDownload },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    region, setRegion, regionLoading,
    navTab,
    setNavTab,
    mysekai,
    progress,
    config,
    syncing,
    triggerSync,
    seedId,
    effectiveTheme,
    toggleLightDark,
    runtimeInfo,
    openOnboarding,
  } = useApp();

  const [railExpanded, setRailExpanded] = useState(true);
  const [themeOpen, setThemeOpen] = useState(false);

  const activeSeed = findThemeSeed(seedId);
  const canQuickSync = Boolean(config.serverUrl && config.username && config.password);
  const unreadCount = progress?.unlockedUnreadTalkGroups ?? 0;
  const upgradableGateCount = progress?.gateUpgrade.upgradableCount ?? 0;
  const activeNav = NAV_ITEMS.find((n) => n.id === navTab);
  const isMapView = navTab === 'map';
  const syncStatus = mysekai ? `同步于 ${formatStateTimeShort(mysekai)}` : (
    <button type="button" onClick={() => setNavTab('sync')} className="min-h-6 py-0.5 inline-flex items-center cursor-pointer hover:underline">
      尚未同步
    </button>
  );

  return (
    <div className="h-full w-full flex overflow-hidden lg-air-bg text-[var(--lg-ink)]">
      {/* Desktop Navigation Rail */}
      <aside
        aria-label="主导航"
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--lg-hair)] bg-[var(--lg-surface)]/80 backdrop-blur-md transition-[width] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          railExpanded ? 'w-56' : 'w-20'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--lg-hair)]">
          {railExpanded ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="./app-icon.png"
                alt="烤森资源工具"
                className="w-8 h-8 rounded-xl object-cover ring-1 ring-black/5 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate text-[var(--lg-ink)]">
                  烤森资源工具
                </div>
                <div className="text-[11px] text-[var(--lg-titanium)] truncate tabular-nums">
                  {region === 'jp' ? '日服' : '国服'} · v{runtimeInfo?.webVersion || '1.0.0'}
                </div>
              </div>
            </div>
          ) : (
            <img
              src="./app-icon.png"
              alt="烤森资源工具"
              className="w-9 h-9 mx-auto rounded-xl object-cover ring-1 ring-black/5"
            />
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = navTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-nav={item.id}
                onClick={() => setNavTab(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-full text-sm lg-interactive cursor-pointer relative ${
                  active
                    ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] font-semibold'
                    : 'font-medium text-[var(--lg-titanium)] hover:bg-[var(--lg-tile)] hover:text-[var(--lg-ink)]'
                } ${railExpanded ? '' : 'justify-center px-0'}`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {railExpanded && <span className="truncate">{item.label}</span>}
                {item.id === 'talks' && unreadCount > 0 && (
                  <span
                    title={`${unreadCount} 组已解锁未读对话`}
                    className={`${
                      railExpanded ? 'ml-auto' : 'absolute top-1.5 right-1.5'
                    } px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]`}
                  >
                    {unreadCount}
                  </span>
                )}
                {item.id === 'fixtures' && upgradableGateCount > 0 && (
                  <span
                    title={`${upgradableGateCount} 座烤森大门满足升级条件`}
                    className={`${
                      railExpanded ? 'ml-auto' : 'absolute top-1.5 right-1.5'
                    } px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]`}
                  >
                    {upgradableGateCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--lg-hair)]">
          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-full text-xs font-medium text-[var(--lg-titanium)] hover:bg-[var(--lg-tile)] hover:text-[var(--lg-ink)] lg-interactive cursor-pointer"
          >
            {railExpanded ? (
              <>
                <PanelLeftClose className="w-4 h-4" />
                <span>收起侧栏</span>
              </>
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area (Edge-to-Edge underneath Floating Top & Bottom Glass Layers) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {/* Top Floating Glass Header */}
        <header
          className={`absolute top-0 left-0 right-0 z-30 safe-header pb-3 flex items-center justify-between gap-2 pointer-events-none ${
            isMapView ? '' : 'lg-top-scrim'
          }`}
        >
          {isMapView ? (
            <div className="lg-glass rounded-full px-3 sm:px-3.5 py-1.5 flex items-center gap-2 min-w-0 pointer-events-auto">
              <img
                src="./app-icon.png"
                alt="烤森资源工具"
                className="hidden sm:block md:hidden w-5 h-5 rounded-lg object-cover shrink-0"
              />
              <span className="text-sm font-semibold tracking-tight truncate">
                <span className="sm:hidden">{activeNav?.shortLabel}</span>
                <span className="hidden sm:inline">{activeNav?.label}</span>
              </span>
              <span className="hidden sm:inline-block h-3.5 w-px bg-[var(--lg-hair)]" />
              <span
                className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[var(--lg-titanium)] whitespace-nowrap"
                title={formatStateTimeFull(mysekai) || '尚未同步数据'}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    mysekai ? 'bg-[var(--lg-jade)]' : 'bg-[var(--lg-amber)]'
                  }`}
                />
                {syncStatus}
              </span>
            </div>
          ) : (
            <div className="min-w-0 pointer-events-auto">
              <div
                className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[var(--lg-titanium)] truncate"
                title={formatStateTimeFull(mysekai) || '尚未同步数据'}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    mysekai ? 'bg-[var(--lg-jade)]' : 'bg-[var(--lg-amber)]'
                  }`}
                />
                <span className="truncate">{syncStatus}</span>
              </div>
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight leading-tight text-[var(--lg-ink)] truncate">
                <span className="sm:hidden">{activeNav?.shortLabel}</span>
                <span className="hidden sm:inline">{activeNav?.label}</span>
              </h1>
            </div>
          )}

          {/* Top-Right Circular Liquid Glass Action Cluster */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 pointer-events-auto">
            <div role="group" aria-label="切换游戏区服" className="lg-glass flex rounded-full p-0.5">
              {(['cn', 'jp'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  data-region={id}
                  aria-pressed={region === id}
                  disabled={regionLoading}
                  onClick={() => setRegion(id)}
                  className={`lg-interactive h-11 sm:h-9 min-w-11 sm:px-3 rounded-full text-sm font-semibold cursor-pointer disabled:cursor-wait ${
                    region === id
                      ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]'
                      : 'text-[var(--lg-titanium)] hover:text-[var(--lg-ink)]'
                  }`}
                >
                  {id === 'jp' ? '日服' : '国服'}
                </button>
              ))}
            </div>
            {canQuickSync && (
              <GlassButton
                size="md"
                material="tinted"
                onClick={() => void triggerSync()}
                disabled={syncing || regionLoading}
                title={syncing ? '正在同步最新数据…' : '一键从服务器获取最新游戏数据'}
                aria-label={syncing ? '正在同步' : '一键同步'}
                className="w-10 max-sm:size-11! !px-0 bg-[var(--lg-surface-elevated)] text-[var(--lg-ink)]"
              >
                <RefreshCw className={syncing ? 'animate-spin' : ''} />
              </GlassButton>
            )}

            <GlassButton
              id="openOnboardingBtn"
              size="md"
              material="tinted"
              onClick={openOnboarding}
              title="新手引导与使用帮助"
              aria-label="新手引导"
              className="w-10 max-sm:size-11! !px-0 bg-[var(--lg-surface-elevated)] text-[var(--lg-ink)]"
            >
              <HelpCircle />
            </GlassButton>

            <GlassButton
              id="themeSeedBtn"
              size="md"
              material="tinted"
              onClick={() => setThemeOpen(true)}
              title={`切换角色主题色（当前：${activeSeed.name}）`}
              aria-label={`切换角色主题色，当前 ${activeSeed.name}`}
              className="w-10 max-sm:size-11! !px-0 bg-[var(--lg-surface-elevated)] text-[var(--lg-ink)]"
            >
              <span className="relative inline-flex items-center justify-center">
                <Palette />
                <span
                  className="absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full ring-[1.5px] ring-[var(--lg-surface-elevated)]"
                  style={{ backgroundColor: activeSeed.color }}
                />
              </span>
            </GlassButton>

            <GlassButton
              id="themeModeBtn"
              size="md"
              material="tinted"
              onClick={toggleLightDark}
              aria-label={effectiveTheme === 'dark' ? '切换为浅色模式' : '切换为深色模式'}
              title={effectiveTheme === 'dark' ? '切换为浅色模式' : '切换为深色模式'}
              className="w-10 max-sm:size-11! !px-0 bg-[var(--lg-surface-elevated)] text-[var(--lg-ink)]"
            >
              {effectiveTheme === 'dark' ? <Sun /> : <Moon />}
            </GlassButton>
          </div>
        </header>

        {/* Full-Height Viewport (Scrolls behind Top & Bottom Glass Layers) */}
        <main key={region} className="h-full w-full relative overflow-hidden">{children}</main>

        {/* Mobile Bottom Fade Scrim + Heavy Frosted Liquid Glass Dock */}
        {!isMapView && (
          <div
            aria-hidden="true"
            className="md:hidden fixed bottom-0 left-0 right-0 z-20 pointer-events-none lg-bottom-scrim"
          />
        )}
        <nav
          aria-label="移动端底部导航"
          className="md:hidden fixed safe-bottom-nav z-30 lg-dock rounded-full p-1.5 flex items-center justify-between gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = navTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-nav-mobile={item.id}
                onClick={() => setNavTab(item.id)}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full text-[11px] lg-interactive cursor-pointer relative ${
                  active
                    ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] font-semibold'
                    : 'text-[var(--lg-titanium)] font-medium'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span>{item.shortLabel}</span>
                {item.id === 'talks' && unreadCount > 0 && (
                  <span
                    title={`${unreadCount} 组已解锁未读对话`}
                    className="absolute top-0.5 right-[12%] px-1.5 py-[1px] min-w-[16px] text-center rounded-full text-[10px] leading-tight font-bold tabular-nums bg-[var(--lg-ember)] text-white ring-1 ring-[var(--lg-surface-elevated)]"
                  >
                    {unreadCount}
                  </span>
                )}
                {item.id === 'fixtures' && upgradableGateCount > 0 && (
                  <span
                    title={`${upgradableGateCount} 座烤森大门满足升级条件`}
                    className="absolute top-0.5 right-[12%] px-1.5 py-[1px] min-w-[16px] text-center rounded-full text-[10px] leading-tight font-bold tabular-nums bg-[var(--lg-jade)] text-white ring-1 ring-[var(--lg-surface-elevated)]"
                  >
                    {upgradableGateCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {themeOpen && (
        <Suspense fallback={null}>
          <ThemePicker open={themeOpen} onClose={() => setThemeOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
