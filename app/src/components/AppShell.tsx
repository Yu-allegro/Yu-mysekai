import React, { useState } from 'react';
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
import { useApp, type NavTab } from '../context/AppContext';
import { formatStateTimeFull, formatStateTimeShort } from '../lib/timeFormat';
import { findThemeSeed } from '../theme/seeds';
import { ThemePicker } from './ThemePicker';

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

  return (
    <div className="h-full w-full flex overflow-hidden bg-[var(--md-surface)] text-[var(--md-on-surface)]">
      {/* Desktop Navigation Rail */}
      <aside
        aria-label="主导航"
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] transition-all duration-200 ${
          railExpanded ? 'w-56' : 'w-20'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--md-outline-variant)]">
          {railExpanded ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="./app-icon.png"
                alt="烤森资源工具"
                className="w-8 h-8 rounded-xl object-cover shadow-xs shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">烤森资源工具</div>
                <div className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                  国服 · v{runtimeInfo?.webVersion || '1.0.0'}
                </div>
              </div>
            </div>
          ) : (
            <img
              src="./app-icon.png"
              alt="烤森资源工具"
              className="w-9 h-9 mx-auto rounded-xl object-cover shadow-xs"
            />
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1.5">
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
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm transition cursor-pointer relative ${
                  active
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-bold shadow-xs'
                    : 'font-medium text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
                } ${railExpanded ? '' : 'justify-center px-0'}`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {railExpanded && <span className="truncate">{item.label}</span>}
                {item.id === 'talks' && unreadCount > 0 && (
                  <span
                    title={`${unreadCount} 组已解锁未读对话`}
                    className={`${
                      railExpanded ? 'ml-auto' : 'absolute top-1.5 right-1.5'
                    } px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--md-warn-container)] text-[var(--md-warn)]`}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--md-outline-variant)] space-y-2">
          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] cursor-pointer"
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

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        {/* Top Floating Header Capsule */}
        <header className="shrink-0 safe-header pb-2 flex items-center justify-between gap-1.5 sm:gap-2 z-20">
          <div className="glass rounded-full px-2.5 sm:px-3.5 py-1.5 flex items-center gap-2 sm:gap-2.5 min-w-0">
            <img
              src="./app-icon.png"
              alt="烤森资源工具"
              className="md:hidden w-6 h-6 rounded-lg object-cover shrink-0"
            />
            <span className="text-sm font-bold truncate">
              {NAV_ITEMS.find((n) => n.id === navTab)?.label}
            </span>
            <span className="hidden sm:inline-block h-3.5 w-px bg-[var(--md-outline-variant)]" />
            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[var(--md-on-surface-variant)]"
              title={formatStateTimeFull(mysekai) || '尚未同步数据'}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  mysekai ? 'bg-[var(--md-ok)]' : 'bg-[var(--md-warn)]'
                }`}
              />
              {mysekai ? `同步于 ${formatStateTimeShort(mysekai)}` : '尚未同步'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canQuickSync && (
              <button
                type="button"
                onClick={() => void triggerSync()}
                disabled={syncing}
                title="一键从服务器获取最新游戏数据"
                className="glass rounded-full px-2.5 sm:px-3 py-1.5 flex items-center gap-1.5 text-xs font-semibold hover:bg-[var(--md-primary-container)] hover:text-[var(--md-on-primary-container)] transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{syncing ? '同步中…' : '一键同步'}</span>
              </button>
            )}

            <button
              type="button"
              id="openOnboardingBtn"
              onClick={openOnboarding}
              title="新手引导与使用帮助"
              aria-label="新手引导"
              className="glass rounded-full px-2.5 py-1.5 flex items-center gap-1 text-xs font-semibold hover:bg-[var(--md-surface-container-high)] transition cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              <span className="hidden sm:inline">使用帮助</span>
            </button>

            <button
              type="button"
              id="themeSeedBtn"
              onClick={() => setThemeOpen(true)}
              title="切换角色主题色"
              className="glass rounded-full px-2.5 sm:px-3 py-1.5 flex items-center gap-1.5 text-xs font-semibold hover:bg-[var(--md-surface-container-high)] transition cursor-pointer"
            >
              <span
                className="w-3 h-3 rounded-full border border-black/15"
                style={{ backgroundColor: activeSeed.color }}
              />
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{activeSeed.name}</span>
            </button>

            <button
              type="button"
              id="themeModeBtn"
              onClick={toggleLightDark}
              aria-label={effectiveTheme === 'dark' ? '切换为浅色模式' : '切换为深色模式'}
              title={effectiveTheme === 'dark' ? '切换为浅色模式' : '切换为深色模式'}
              className="glass rounded-full w-8 h-8 flex items-center justify-center hover:bg-[var(--md-surface-container-high)] transition cursor-pointer"
            >
              {effectiveTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-[var(--md-warn)]" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* View Viewport */}
        <main className="flex-1 min-h-0 relative overflow-hidden">{children}</main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="移动端底部导航"
          className="md:hidden fixed safe-bottom-nav z-30 glass-thick rounded-3xl px-2 py-1.5 flex items-center justify-around"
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
                className={`flex flex-col items-center gap-0.5 px-3.5 py-1.5 rounded-2xl text-[11px] transition cursor-pointer relative ${
                  active
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-bold'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.shortLabel}</span>
                {item.id === 'talks' && unreadCount > 0 && (
                  <span
                    title={`${unreadCount} 组已解锁未读对话`}
                    className="absolute -top-0.5 right-1 px-1 rounded-full text-[9px] font-bold bg-[var(--md-warn)] text-white"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <ThemePicker open={themeOpen} onClose={() => setThemeOpen(false)} />
    </div>
  );
}
