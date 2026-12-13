import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  PackageCheck,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { useApp } from '../context/AppContext';
import { useIsNarrow } from '../lib/useIsNarrow';
import {
  computeVisitorPlacementPlan,
  LAYOUT_TYPE_CN,
  matchesCharacterFilter,
  MIKU_CHARACTER_ID,
  STATUS_LABELS,
  type FixtureOwnershipStatus,
  type VisitorFixtureScope,
} from '../lib/progress';
import { findThemeSeed } from '../theme/seeds';

type TalkSubTab = 'recommend' | 'visitor' | 'unread' | 'characters' | 'all';

const PAGE_SIZE = 60;
const VISITOR_CHARS_STORAGE_NAME = 'mysekai_visitor_chars_v1';
const VISITOR_AUTO_SIG_STORAGE_NAME = 'mysekai_visitor_auto_sig_v1';

const LEGACY_VS_CHAR_TO_UNIT: Record<number, number> = {
  22: 33,
  23: 39,
  24: 42,
  25: 49,
  26: 55,
};

function loadSavedVisitorIds(): number[] {
  try {
    const raw = localStorage.getItem(VISITOR_CHARS_STORAGE_NAME);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = parsed
        .filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
        .map((id) => LEGACY_VS_CHAR_TO_UNIT[id] ?? id);
      return [...new Set(normalized)];
    }
  } catch {
    // ignore
  }
  return [];
}

function formatEpochShort(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function sameNumberSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((x) => setB.has(x));
}

export function StatusPill({ status }: { status: FixtureOwnershipStatus }) {
  const styles: Record<FixtureOwnershipStatus, string> = {
    placed: 'bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]',
    crafted: 'bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]',
    blueprint_only: 'bg-[var(--lg-tile-strong)] text-[var(--lg-ink)]',
    missing: 'bg-[var(--lg-tile)] text-[var(--lg-titanium)]',
  };
  return (
    <span
      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${styles[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function TalksView() {
  const { progress, catalog, talksFilterChar, setTalksFilterChar, seedId } = useApp();
  const isNarrow = useIsNarrow();
  const activeSeed = findThemeSeed(seedId);
  const [subTab, setSubTab] = useState<TalkSubTab>('recommend');
  const [recFilter, setRecFilter] = useState<'all' | FixtureOwnershipStatus>('all');
  const [charFilter, setCharFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked_unread' | 'read' | 'locked'>('all');
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [expandedRecId, setExpandedRecId] = useState<number | null>(null);

  const charFilterOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [{ value: 'all', label: '全部角色' }];
    const mikuWorlds = progress?.mikuWorldProgress || [];
    for (const c of catalog?.characters || []) {
      if (c.id === MIKU_CHARACTER_ID && mikuWorlds.length > 0) {
        opts.push({ value: c.name, label: `${c.name}（全部世界）` });
        for (const m of mikuWorlds) {
          opts.push({
            value: `unit:${m.characterUnitId}`,
            label: `${c.name} · ${m.sekaiLabel}`,
          });
        }
      } else {
        opts.push({ value: c.name, label: c.name });
      }
    }
    return opts;
  }, [catalog, progress]);

  const talkStatusOptions = useMemo(
    () => [
      { value: 'all', label: '全部阅读状态' },
      { value: 'unlocked_unread', label: '已解锁未读' },
      { value: 'read', label: '已读' },
      { value: 'locked', label: '尚未解锁' },
    ],
    [],
  );

  const [selectedVisitorIds, setSelectedVisitorIds] = useState<number[]>(loadSavedVisitorIds);
  const [pickerExpanded, setPickerExpanded] = useState<boolean | null>(null);
  const pickerOpen = pickerExpanded ?? selectedVisitorIds.length === 0;
  const [visitorScope, setVisitorScope] = useState<VisitorFixtureScope>('crafted');
  const [visitorIncludeLocked, setVisitorIncludeLocked] = useState(false);
  const [expandedStepId, setExpandedStepId] = useState<number | null>(null);
  const [showAlreadyCovered, setShowAlreadyCovered] = useState(false);
  const [showUnmatched, setShowUnmatched] = useState(false);

  const lastAutoSigRef = useRef<string>(
    (() => {
      try {
        return localStorage.getItem(VISITOR_AUTO_SIG_STORAGE_NAME) || '';
      } catch {
        return '';
      }
    })(),
  );

  // Auto-apply live detected visitors whenever a new visit snapshot arrives
  useEffect(() => {
    const visit = progress?.detectedVisit;
    if (!visit || !visit.hasLiveVisitData || visit.visitors.length === 0) return;
    const ids = visit.visitors.map((v) => v.characterUnitId);
    const sig = `${visit.lastRefreshedAt ?? 0}:${ids.join(',')}`;
    if (sig !== lastAutoSigRef.current) {
      lastAutoSigRef.current = sig;
      try {
        localStorage.setItem(VISITOR_AUTO_SIG_STORAGE_NAME, sig);
      } catch {
        // ignore
      }
      setSelectedVisitorIds(ids);
      setPickerExpanded(false);
    }
  }, [progress?.detectedVisit]);

  useEffect(() => {
    try {
      localStorage.setItem(VISITOR_CHARS_STORAGE_NAME, JSON.stringify(selectedVisitorIds));
    } catch {
      // ignore
    }
  }, [selectedVisitorIds]);

  const toggleVisitorChar = (id: number) => {
    setPickerExpanded(true);
    setSelectedVisitorIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  useEffect(() => {
    if (talksFilterChar) {
      setCharFilter(talksFilterChar);
      setSubTab('unread');
      setLimit(PAGE_SIZE);
      setTalksFilterChar(null);
    }
  }, [talksFilterChar, setTalksFilterChar]);

  const filteredRecs = useMemo(() => {
    if (!progress || subTab !== 'recommend') return [];
    const q = query.trim().toLowerCase();
    return progress.recommendations.filter((r) => {
      if (recFilter !== 'all' && r.status !== recFilter) return false;
      if (!matchesCharacterFilter(r.characters, charFilter)) return false;
      if (q) {
        const hay = `${r.fixtureName} ${r.characters
          .map((c) => `${c.name} ${c.baseName} ${c.sekaiLabel || ''}`)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [progress, subTab, recFilter, charFilter, query]);

  const filteredTalks = useMemo(() => {
    if (!progress || (subTab !== 'unread' && subTab !== 'all')) return [];
    const q = query.trim().toLowerCase();
    return progress.talkGroups.filter((t) => {
      if (subTab === 'unread') {
        if (t.status === 'read') return false;
        if (progress.hasTalkState && t.status !== 'unlocked_unread') return false;
      } else if (subTab === 'all' && statusFilter !== 'all') {
        if (t.status !== statusFilter) return false;
      }
      if (onlyHidden && !t.hasHiddenTalks) return false;
      if (!matchesCharacterFilter(t.characters, charFilter)) return false;
      if (q) {
        const hay = `${t.characters
          .map((c) => `${c.name} ${c.baseName} ${c.sekaiLabel || ''}`)
          .join(' ')} ${t.fixtures.map((f) => f.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [progress, subTab, statusFilter, onlyHidden, charFilter, query]);

  const visitorPickerUnits = useMemo(() => {
    if (!progress || !catalog) return [];
    const unitByCharId = new Map<number, number>();
    for (const cu of catalog.characterUnits || []) {
      if (cu.gameCharacterId !== MIKU_CHARACTER_ID && !unitByCharId.has(cu.gameCharacterId)) {
        unitByCharId.set(cu.gameCharacterId, cu.id);
      }
    }

    return progress.unitProgress.map((u) => {
      if (u.unit !== 'piapro') {
        return {
          unit: u.unit,
          unitName: u.unitName,
          options: u.characters.map((ch) => ({
            selectId: ch.id,
            name: ch.name,
            colorCode: ch.colorCode,
            unlockedUnread: ch.unlockedUnread,
          })),
        };
      }

      const mikuOpts = progress.mikuWorldProgress.map((m) => ({
        selectId: m.characterUnitId,
        name: `初音·${m.sekaiLabel}`,
        colorCode: m.colorCode,
        unlockedUnread: m.unlockedUnread,
      }));

      const otherVsOpts = u.characters
        .filter((ch) => ch.id !== MIKU_CHARACTER_ID)
        .map((ch) => ({
          selectId: unitByCharId.get(ch.id) ?? ch.id,
          name: ch.name,
          colorCode: ch.colorCode,
          unlockedUnread: ch.unlockedUnread,
        }));

      return {
        unit: u.unit,
        unitName: u.unitName,
        options: [...mikuOpts, ...otherVsOpts],
      };
    });
  }, [progress, catalog]);

  const visitorPlan = useMemo(() => {
    if (!progress || subTab !== 'visitor') return null;
    return computeVisitorPlacementPlan(progress, selectedVisitorIds, {
      scope: visitorScope,
      includeLocked: visitorIncludeLocked || !progress.hasTalkState,
    });
  }, [progress, subTab, selectedVisitorIds, visitorScope, visitorIncludeLocked]);

  if (!progress || !catalog) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-sm text-[var(--lg-titanium)]">
        正在加载对话目录…
      </div>
    );
  }

  const readPct = progress.totalTalkGroups
    ? Math.round((progress.readTalkGroups / progress.totalTalkGroups) * 1000) / 10
    : 0;
  const readyToPlaceCount = progress.recommendations.filter(
    (r) => r.status === 'crafted' && r.unlockedUnreadCount > 0,
  ).length;

  const isMikuFilterActive =
    charFilter === '初音未来' || charFilter.startsWith('unit:');
  const { detectedVisit } = progress;
  const detectedUnitIds = detectedVisit.visitors.map((v) => v.characterUnitId);
  const matchesDetectedVisitors =
    detectedVisit.hasLiveVisitData && sameNumberSet(selectedVisitorIds, detectedUnitIds);

  const listItems = subTab === 'recommend' ? filteredRecs : filteredTalks;
  const visibleCount = Math.min(limit, listItems.length);

  const sectionHeading =
    subTab === 'recommend'
      ? ['优先摆放推荐', `${filteredRecs.length} 件家具`]
      : subTab === 'visitor'
        ? [
            '到访最优摆放方案',
            selectedVisitorIds.length > 0
              ? `已选 ${selectedVisitorIds.length} 位来访角色`
              : '多选今日来访角色，自动计算最省家具组合',
          ]
        : subTab === 'unread'
          ? ['未读角色对话', `${filteredTalks.length} 组待看`]
          : subTab === 'characters'
            ? ['角色进度总览', '6 个组合 · 26 位角色']
            : ['全部对话组', `共 ${filteredTalks.length} 组`];

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 safe-scroll-view">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Data Hero Card */}
        <div className="lg-card rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[var(--lg-titanium)]">
              对话组已读进度
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]">
              已读 {readPct}%
            </span>
          </div>

          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[40px] sm:text-[44px] font-semibold tracking-tight leading-none tabular-nums text-[var(--lg-ink)]">
              {progress.readTalkGroups}
            </span>
            <span className="text-base font-medium text-[var(--lg-titanium)] tabular-nums">
              / {progress.totalTalkGroups} 组
            </span>
          </div>

          {/* Theme-Accented Progress Track + End-Dot */}
          <div className="mt-3.5 h-1.5 rounded-full bg-[var(--lg-tile)] relative overflow-visible">
            <div
              className="h-full rounded-full bg-[var(--lg-accent)] relative transition-all duration-300"
              style={{ width: `${Math.min(100, readPct)}%` }}
            >
              {readPct > 0 && (
                <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--lg-accent)] ring-4 ring-[var(--lg-accent-soft)]" />
              )}
            </div>
          </div>

          {/* Concentric 2-Tile Stat Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
            <div className="lg-tile rounded-[14px] p-3.5">
              <div className="text-xs font-medium text-[var(--lg-titanium)]">
                已解锁未读对话组
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
                {progress.hasTalkState ? progress.unlockedUnreadTalkGroups : '—'}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                {progress.hasTalkState
                  ? `另有 ${progress.lockedTalkGroups} 组尚未解锁`
                  : '同步游戏数据后即可查看每组对话的已读与解锁状态'}
              </div>
            </div>

            <div className="lg-tile rounded-[14px] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--lg-titanium)]">
                  待摆放的成品家具
                </span>
                {readyToPlaceCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                    可立即触发
                  </span>
                )}
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
                {readyToPlaceCount}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                背包里已有成品，摆进烤森即可触发新对话
              </div>
            </div>
          </div>

          {/* Live Visitor Quick Jump Banner */}
          {detectedVisit.hasLiveVisitData && (
            <button
              type="button"
              onClick={() => setSubTab('visitor')}
              className="mt-3 w-full rounded-[14px] px-3.5 py-2.5 bg-[var(--lg-jade-wash)]/70 hover:bg-[var(--lg-jade-wash)] flex flex-wrap items-center justify-between gap-2 text-left lg-interactive cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Radio className="w-4 h-4 text-[var(--lg-jade)] shrink-0" />
                <span className="text-xs font-semibold text-[var(--lg-ink)] truncate">
                  检测到当前来访：{detectedVisit.visitors.map((v) => v.name).join('、')}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[var(--lg-jade)] shrink-0">
                查看自动配家具方案 →
              </span>
            </button>
          )}
        </div>

        {/* Segmented Liquid Glass Capsule + Compact Filter Strip */}
        <div className="space-y-3">
          <div className="max-w-full">
            <GlassTabs
              aria-label="对话视图切换"
              size={isNarrow ? 'sm' : 'md'}
              value={subTab}
              onValueChange={(next) => {
                setSubTab(next);
                setLimit(PAGE_SIZE);
              }}
              options={[
                {
                  value: 'recommend',
                  label: <span data-talktab="recommend">{isNarrow ? '推荐' : '优先推荐'}</span>,
                  icon: isNarrow ? undefined : <Sparkles />,
                },
                {
                  value: 'visitor',
                  label: (
                    <span data-talktab="visitor">
                      {isNarrow ? '配家具' : '到访配家具'}
                      {detectedVisit.hasLiveVisitData ? ` (${detectedVisit.visitors.length})` : ''}
                    </span>
                  ),
                  icon: isNarrow ? undefined : <Wand2 />,
                },
                {
                  value: 'unread',
                  label: <span data-talktab="unread">{isNarrow ? '未读' : '未读对话'}</span>,
                },
                {
                  value: 'characters',
                  label: <span data-talktab="characters">{isNarrow ? '角色' : '角色进度'}</span>,
                  icon: isNarrow ? undefined : <Users />,
                },
                {
                  value: 'all',
                  label: <span data-talktab="all">{isNarrow ? '全部' : '全部对话'}</span>,
                },
              ]}
            />
          </div>

          {subTab !== 'characters' && subTab !== 'visitor' && (
            <div className="space-y-2.5">
              {subTab === 'recommend' && (
                <div className="max-w-full">
                  <GlassTabs
                    aria-label="推荐家具持有状态筛选"
                    size="sm"
                    value={recFilter}
                    onValueChange={(next) => {
                      setRecFilter(next);
                      setLimit(PAGE_SIZE);
                    }}
                    options={[
                      { value: 'all', label: isNarrow ? '全部' : '全部家具' },
                      { value: 'crafted', label: isNarrow ? '未摆' : '已制作未摆' },
                      { value: 'blueprint_only', label: isNarrow ? '蓝图' : '已有蓝图可做' },
                      { value: 'placed', label: isNarrow ? '已摆' : '已摆放' },
                      { value: 'missing', label: isNarrow ? '未持' : '未持有' },
                    ]}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-end gap-2.5">
                {subTab === 'all' && (
                  <GlassSelect
                    label={<span className="text-xs text-[var(--lg-titanium)]">阅读状态</span>}
                    placeholder="全部阅读状态"
                    tempo="quick"
                    value={statusFilter}
                    onValueChange={(next) => {
                      setStatusFilter((next ?? 'all') as typeof statusFilter);
                      setLimit(PAGE_SIZE);
                    }}
                    className="w-[calc(50%-0.3125rem)] sm:w-44"
                    options={talkStatusOptions}
                  />
                )}

                <GlassSelect
                  label={<span className="text-xs text-[var(--lg-titanium)]">按角色筛选</span>}
                  placeholder="全部角色"
                  tempo="quick"
                  value={charFilter}
                  onValueChange={(next) => {
                    setCharFilter(next ?? 'all');
                    setLimit(PAGE_SIZE);
                  }}
                  className={
                    subTab === 'all'
                      ? 'w-[calc(50%-0.3125rem)] sm:w-52'
                      : 'w-full sm:w-52'
                  }
                  options={charFilterOptions}
                />

                {!isMikuFilterActive && progress.mikuWorldProgress.length > 0 && (
                  <button
                    type="button"
                    data-miku-shortcut="true"
                    onClick={() => {
                      setCharFilter('初音未来');
                      setLimit(PAGE_SIZE);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 h-12 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-xs font-medium text-[var(--lg-ink)] hover:bg-[var(--lg-tile)] lg-interactive cursor-pointer shrink-0"
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-[#33ccbb]" />
                    <span>初音分世界</span>
                  </button>
                )}

                {subTab !== 'recommend' && (
                  <div className="inline-flex items-center px-3.5 h-12 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] shrink-0">
                    <Switch
                      size="sm"
                      color={activeSeed.color}
                      checked={onlyHidden}
                      onChange={(checked) => {
                        setOnlyHidden(checked);
                        setLimit(PAGE_SIZE);
                      }}
                      label="仅含隐藏对话"
                    />
                  </div>
                )}

                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--lg-titanium-2)]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setLimit(PAGE_SIZE);
                    }}
                    placeholder="搜索角色、世界或关联家具…"
                    className="w-full h-12 pl-10 pr-4 rounded-full text-sm bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] outline-none focus:border-[var(--lg-ink)]/30"
                  />
                </div>
              </div>

              {/* Quick Sekai Switcher Bar for Hatsune Miku */}
              {isMikuFilterActive && progress.mikuWorldProgress.length > 0 && (
                <div className="lg-card rounded-2xl p-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--lg-titanium)] px-1.5">
                    初音未来所属世界：
                  </span>
                  <button
                    type="button"
                    data-miku-world="all"
                    onClick={() => {
                      setCharFilter('初音未来');
                      setLimit(PAGE_SIZE);
                    }}
                    className={`px-3 py-1 rounded-full text-xs lg-interactive cursor-pointer border ${
                      charFilter === '初音未来'
                        ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] border-[var(--lg-accent-ring)] font-semibold'
                        : 'bg-[var(--lg-surface)] text-[var(--lg-ink)] border-[var(--lg-hair)] font-medium hover:bg-[var(--lg-tile)]'
                    }`}
                  >
                    全部世界
                  </button>
                  {progress.mikuWorldProgress.map((m) => {
                    const val = `unit:${m.characterUnitId}`;
                    const active = charFilter === val;
                    return (
                      <button
                        key={m.characterUnitId}
                        type="button"
                        data-miku-world={m.characterUnitId}
                        onClick={() => {
                          setCharFilter(val);
                          setLimit(PAGE_SIZE);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs lg-interactive cursor-pointer border ${
                          active
                            ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] border-[var(--lg-accent-ring)] font-semibold'
                            : 'bg-[var(--lg-surface)] text-[var(--lg-ink)] border-[var(--lg-hair)] font-medium hover:bg-[var(--lg-tile)]'
                        }`}
                      >
                        <span>{m.sekaiLabel}</span>
                        {m.unlockedUnread > 0 && (
                          <span
                            className={`text-[10px] tabular-nums ${
                              active ? 'opacity-85' : 'text-[var(--lg-amber)] font-semibold'
                            }`}
                          >
                            {m.unlockedUnread}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Two-Tone Section Heading */}
        <div className="flex items-baseline gap-2.5 pt-1">
          <h2 className="text-[18px] sm:text-[20px] font-semibold tracking-tight text-[var(--lg-ink)]">
            {sectionHeading[0]}
          </h2>
          <span className="text-[14px] sm:text-[15px] font-medium text-[var(--lg-titanium)] tabular-nums">
            {sectionHeading[1]}
          </span>
        </div>

        {/* Visiting Character Optimal Placement Planner */}
        {visitorPlan && (
          <div className="space-y-4">
            {/* Live Visitor Auto-Detection Card */}
            {detectedVisit.hasLiveVisitData ? (
              <div
                data-visitor-detected="true"
                className="lg-card rounded-3xl p-4 sm:p-5 space-y-3 ring-1 ring-[var(--lg-jade)]/35"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[var(--lg-jade-wash)] text-[var(--lg-jade)] inline-flex items-center justify-center shrink-0">
                      <Radio className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--lg-ink)] flex flex-wrap items-center gap-2">
                        <span>自动检测到当前来访角色</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                          已自动计算方案
                        </span>
                      </div>
                      <div className="text-xs text-[var(--lg-titanium)] mt-0.5 tabular-nums">
                        {detectedVisit.gateName || '当前大门'}
                        {detectedVisit.gateLevel != null ? `（Lv.${detectedVisit.gateLevel}）` : ''}
                        {detectedVisit.lastRefreshedAt
                          ? ` · 刷新于 ${formatEpochShort(detectedVisit.lastRefreshedAt)}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  {!matchesDetectedVisitors && (
                    <GlassButton
                      id="restoreDetectedVisitorsBtn"
                      size="sm"
                      material="tinted"
                      onClick={() => setSelectedVisitorIds(detectedUnitIds)}
                      className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>恢复当前来访角色</span>
                    </GlassButton>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {detectedVisit.visitors.map((v) => (
                    <span
                      key={v.characterUnitId}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold lg-tile text-[var(--lg-ink)]"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: v.colorCode }}
                      />
                      <span>{v.name}</span>
                      {v.isReservation && (
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]">
                          预约
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div
                data-visitor-detected="fallback"
                className="lg-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[var(--lg-ink)]">
                    暂未检测到实时来访名单
                  </div>
                  <div className="text-xs text-[var(--lg-titanium)] leading-relaxed">
                    {detectedVisit.activeHomeGateName
                      ? `当前庭院安放：${detectedVisit.activeHomeGateName}${
                          detectedVisit.activeHomeGateLevel != null
                            ? `（Lv.${detectedVisit.activeHomeGateLevel}）`
                            : ''
                        }。重新进入一次烤森后同步数据即可自动识别本次到访角色，也可先手动点选下方角色。`
                      : '同步包含实时进门信息的游戏数据后，即可自动勾选当前来访角色并计算摆放方案。'}
                  </div>
                </div>
                {detectedVisit.activeHomeGatePossibleUnitIds.length > 0 && (
                  <GlassButton
                    id="selectGatePoolBtn"
                    size="sm"
                    material="tinted"
                    onClick={() => setSelectedVisitorIds(detectedVisit.activeHomeGatePossibleUnitIds)}
                    className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white shrink-0"
                  >
                    选中当前大门全部候选角色
                  </GlassButton>
                )}
              </div>
            )}

            {/* Character Picker Card */}
            <div className="lg-card rounded-3xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  id="visitorPickerToggle"
                  aria-expanded={pickerOpen}
                  aria-controls="visitorPickerOptions"
                  onClick={() => setPickerExpanded(!pickerOpen)}
                  className="flex flex-1 min-w-0 items-center gap-2 text-left cursor-pointer text-[var(--lg-ink)]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">选择本次来访角色</span>
                    {!pickerOpen && selectedVisitorIds.length > 0 && (
                      <span className="block truncate text-xs text-[var(--lg-titanium)] mt-0.5">
                        {visitorPickerUnits.flatMap((u) => u.options)
                          .filter((ch) => selectedVisitorIds.includes(ch.selectId))
                          .map((ch) => ch.name).join('、')}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums lg-tile">
                    已选 {selectedVisitorIds.length} 位
                  </span>
                  {pickerOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
                {selectedVisitorIds.length > 0 && (
                  <GlassButton
                    id="clearVisitorCharsBtn"
                    size="sm"
                    material="tinted"
                    onClick={() => {
                      setSelectedVisitorIds([]);
                      setPickerExpanded(true);
                    }}
                    className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white"
                  >
                    清空已选
                  </GlassButton>
                )}
              </div>

              <div id="visitorPickerOptions" hidden={!pickerOpen} className="space-y-2.5">
                <div className="text-xs text-[var(--lg-titanium)]">
                  支持按不同世界精准选择初音未来；多人联动对话仅在全员到齐时计入推荐
                </div>
                {visitorPickerUnits.map((u) => (
                  <div key={u.unit} className="lg-tile rounded-[16px] p-3">
                    <div className="text-[11px] font-semibold text-[var(--lg-titanium)] mb-2">
                      {u.unitName}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {u.options.map((ch) => {
                        const active = selectedVisitorIds.includes(ch.selectId);
                        return (
                          <button
                            key={ch.selectId}
                            type="button"
                            data-visitor-char={ch.selectId}
                            aria-pressed={active}
                            onClick={() => toggleVisitorChar(ch.selectId)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs lg-interactive cursor-pointer border ${
                              active
                                ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] border-[var(--lg-accent-ring)] font-semibold'
                                : 'bg-[var(--lg-surface)] text-[var(--lg-ink)] border-[var(--lg-hair)] font-medium hover:bg-[var(--lg-tile-hover)]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/10"
                              style={{ backgroundColor: ch.colorCode }}
                            />
                            <span>{ch.name}</span>
                            {ch.unlockedUnread > 0 && (
                              <span
                                className={`text-[10px] tabular-nums ${
                                  active ? 'opacity-80' : 'text-[var(--lg-amber)] font-semibold'
                                }`}
                              >
                                {ch.unlockedUnread}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setPickerExpanded(false)}
                  className="flex w-full items-center justify-center gap-1 py-2 text-sm font-semibold cursor-pointer text-[var(--lg-ink)]"
                >
                  完成选择 <ChevronUp size={16} />
                </button>
              </div>

              {/* Scope & Locked Options */}
              <div className="pt-3 border-t border-[var(--lg-hair)] flex flex-wrap items-center justify-between gap-2.5">
                <div className="max-w-full">
                  <GlassTabs
                    aria-label="家具拥有范围"
                    size="sm"
                    value={visitorScope}
                    onValueChange={setVisitorScope}
                    options={[
                      {
                        value: 'crafted',
                        label: (
                          <span data-visitor-scope="crafted">
                            {isNarrow ? '仅成品' : '仅已有成品（立刻可摆）'}
                          </span>
                        ),
                      },
                      {
                        value: 'craftable',
                        label: (
                          <span data-visitor-scope="craftable">
                            {isNarrow ? '含蓝图' : '含已有蓝图（可制作）'}
                          </span>
                        ),
                      },
                      {
                        value: 'all',
                        label: (
                          <span data-visitor-scope="all">
                            {isNarrow ? '全部家具' : '全部家具（含未持有）'}
                          </span>
                        ),
                      },
                    ]}
                  />
                </div>

                {progress.hasTalkState && (
                  <div className="inline-flex items-center px-3 h-9 rounded-full lg-tile shrink-0">
                    <Switch
                      size="sm"
                      color={activeSeed.color}
                      checked={visitorIncludeLocked}
                      onChange={setVisitorIncludeLocked}
                      label="包含尚未解锁对话"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Empty Prompt when no character selected */}
            {selectedVisitorIds.length === 0 ? (
              <div className="lg-card rounded-3xl p-8 text-center space-y-2">
                <div className="text-sm font-semibold text-[var(--lg-ink)]">
                  点选上方来访角色，立即算出最优家具搭配
                </div>
                <p className="text-xs text-[var(--lg-titanium)] max-w-lg mx-auto leading-relaxed">
                  系统会自动识别所选角色的单人与多人联动未读对话，剔除已摆放家具已覆盖的重复对话，再按每件家具能新增解锁的对话数从多到少推荐。
                </p>
              </div>
            ) : (
              <>
                {/* Plan Summary Card */}
                <div className="lg-card rounded-3xl p-4 sm:p-5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="lg-tile rounded-[14px] p-3.5">
                      <div className="text-xs font-medium text-[var(--lg-titanium)]">
                        推荐新摆家具
                      </div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums text-[var(--lg-ink)]">
                        {visitorPlan.steps.length}
                        <span className="text-xs font-medium text-[var(--lg-titanium)] ml-1">件</span>
                      </div>
                      <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                        已按覆盖去重精简数量
                      </div>
                    </div>

                    <div className="lg-tile rounded-[14px] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--lg-titanium)]">
                          本次可新增触发
                        </span>
                        {visitorPlan.newlyCoveredCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                            净增量
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums text-[var(--lg-ink)]">
                        +{visitorPlan.newlyCoveredCount}
                        <span className="text-xs font-medium text-[var(--lg-titanium)] ml-1">组</span>
                      </div>
                      <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                        不含已摆放家具重复项
                      </div>
                    </div>

                    <div className="lg-tile rounded-[14px] p-3.5">
                      <div className="text-xs font-medium text-[var(--lg-titanium)]">
                        总计可覆盖未读
                      </div>
                      <div className="mt-1 text-2xl font-semibold tabular-nums text-[var(--lg-ink)]">
                        {visitorPlan.alreadyCoveredTalks.length + visitorPlan.newlyCoveredCount}
                        <span className="text-sm font-medium text-[var(--lg-titanium)] ml-1">
                          / {visitorPlan.totalEligibleCount} 组
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5 tabular-nums">
                        当前已摆放已覆盖 {visitorPlan.alreadyCoveredTalks.length} 组
                      </div>
                    </div>
                  </div>

                  {visitorScope === 'crafted' && visitorPlan.craftableExtraCount > 0 && (
                    <div className="rounded-[14px] px-3.5 py-2.5 bg-[var(--lg-amber-wash)] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--lg-amber)] font-medium">
                        另有 {visitorPlan.craftableExtraCount} 组未读对话对应的家具已有蓝图，制作后即可触发
                      </span>
                      <GlassButton
                        size="sm"
                        material="tinted"
                        onClick={() => setVisitorScope('craftable')}
                        className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)]"
                      >
                        切至「含已有蓝图」查看
                      </GlassButton>
                    </div>
                  )}
                </div>

                {/* Ranked Optimal Placement Steps */}
                {visitorPlan.steps.length === 0 ? (
                  <div className="lg-card rounded-3xl p-8 text-center space-y-1.5">
                    <div className="text-sm font-semibold text-[var(--lg-ink)]">
                      {visitorPlan.alreadyCoveredTalks.length > 0
                        ? '当前已摆放的家具已覆盖所选范围的全部可触发对话'
                        : '当前筛选范围内暂无可新触发的未读对话'}
                    </div>
                    <p className="text-xs text-[var(--lg-titanium)]">
                      {visitorScope === 'crafted' && visitorPlan.craftableExtraCount > 0
                        ? '可以切换上方范围至「含已有蓝图」查看可制作的新家具。'
                        : '可尝试增加更多来访角色，或切换上方的家具拥有范围。'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {visitorPlan.steps.map((step) => {
                      const expanded = expandedStepId === step.fixtureId;
                      const previewTalks = expanded
                        ? step.newTalkGroups
                        : step.newTalkGroups.slice(0, 3);
                      return (
                        <div
                          key={step.fixtureId}
                          data-visitor-step={step.rank}
                          className="lg-card rounded-3xl p-4 flex flex-col gap-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--lg-accent)] text-[var(--lg-on-accent)] shrink-0 mt-0.5">
                                #{step.rank}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-[15px] leading-snug truncate text-[var(--lg-ink)]">
                                  {step.fixtureName}
                                </div>
                                <div className="text-xs text-[var(--lg-titanium)] mt-0.5 tabular-nums">
                                  {LAYOUT_TYPE_CN[step.layoutType] || '其他'}
                                  {step.craftedQty > 0 ? ` · 库存 ×${step.craftedQty}` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <StatusPill status={step.status} />
                              {step.status === 'blueprint_only' && step.canCraftWithMaterials && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                                  <PackageCheck className="w-3 h-3" />
                                  <span>材料齐全可做</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="lg-tile rounded-[12px] px-3 py-2 flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                                新增 +{step.newCount} 组
                              </span>
                              {step.multiCharTalkCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]">
                                  含 {step.multiCharTalkCount} 组联动
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-[var(--lg-titanium)] tabular-nums">
                              累计 {step.cumulativeCoveredCount} 组
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {previewTalks.map((tg) => (
                              <div
                                key={tg.id}
                                className="rounded-[10px] px-2.5 py-1.5 lg-tile flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-1 min-w-0">
                                  {tg.characters.map((ch) => (
                                    <span
                                      key={ch.characterUnitId}
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--lg-ink)]"
                                    >
                                      <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{ backgroundColor: ch.colorCode }}
                                      />
                                      {ch.name}
                                    </span>
                                  ))}
                                  {tg.hasHiddenTalks && (
                                    <span className="text-[10px] text-[var(--lg-titanium)]">(隐藏)</span>
                                  )}
                                </div>
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                                    tg.status === 'unlocked_unread'
                                      ? 'bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]'
                                      : 'bg-[var(--lg-surface)] text-[var(--lg-titanium)]'
                                  }`}
                                >
                                  {tg.status === 'unlocked_unread' ? '未读' : '未解锁'}
                                </span>
                              </div>
                            ))}
                          </div>

                          {step.newTalkGroups.length > 3 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStepId(expanded ? null : step.fixtureId)
                              }
                              className="mt-auto pt-2 border-t border-[var(--lg-hair)] flex items-center justify-between text-xs font-medium text-[var(--lg-ink)] cursor-pointer"
                            >
                              <span>
                                {expanded
                                  ? '收起部分对话组'
                                  : `展开全部 ${step.newTalkGroups.length} 组对话`}
                              </span>
                              {expanded ? (
                                <ChevronUp className="w-4 h-4 text-[var(--lg-titanium)]" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-[var(--lg-titanium)]" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Collapsible: Already Covered by Placed Fixtures */}
                {visitorPlan.alreadyCoveredTalks.length > 0 && (
                  <div className="lg-card rounded-3xl p-4">
                    <button
                      type="button"
                      onClick={() => setShowAlreadyCovered((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-[var(--lg-ink)] cursor-pointer"
                    >
                      <span>
                        当前已摆放家具即可触发（{visitorPlan.alreadyCoveredTalks.length} 组，无需重复摆放）
                      </span>
                      {showAlreadyCovered ? (
                        <ChevronUp className="w-4 h-4 text-[var(--lg-titanium)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--lg-titanium)]" />
                      )}
                    </button>
                    {showAlreadyCovered && (
                      <div className="mt-3 pt-3 border-t border-[var(--lg-hair)] grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                        {visitorPlan.alreadyCoveredTalks.map((tg) => (
                          <div
                            key={tg.id}
                            className="lg-tile rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium text-[var(--lg-ink)]">
                              {tg.characters.map((c) => c.name).join(' · ')}
                            </span>
                            <span className="text-[11px] text-[var(--lg-jade)] truncate shrink-0 max-w-[48%]">
                              {tg.fixtures
                                .filter((f) => f.status === 'placed')
                                .map((f) => f.name)
                                .join(' / ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Collapsible: Unmatched Talks */}
                {visitorPlan.unmatchedTalks.length > 0 && (
                  <div className="lg-card rounded-3xl p-4">
                    <button
                      type="button"
                      onClick={() => setShowUnmatched((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-[var(--lg-titanium)] hover:text-[var(--lg-ink)] cursor-pointer"
                    >
                      <span>
                        暂未覆盖的未读对话（{visitorPlan.unmatchedTalks.length} 组，缺少对应成品或未持蓝图）
                      </span>
                      {showUnmatched ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    {showUnmatched && (
                      <div className="mt-3 pt-3 border-t border-[var(--lg-hair)] grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                        {visitorPlan.unmatchedTalks.map((tg) => (
                          <div
                            key={tg.id}
                            className="lg-tile rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium text-[var(--lg-ink)]">
                              {tg.characters.map((c) => c.name).join(' · ')}
                            </span>
                            <span className="text-[11px] text-[var(--lg-titanium)] truncate shrink-0 max-w-[52%]">
                              {tg.fixtures.map((f) => `${f.name}(${STATUS_LABELS[f.status]})`).join(' / ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Character Progress Overview (Must preserve exactly 6 <section> elements) */}
        {subTab === 'characters' && (
          <div className="space-y-4">
            {progress.unitProgress.map((u) => (
              <section key={u.unit} className="lg-card rounded-3xl p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="text-base font-semibold text-[var(--lg-ink)]">{u.unitName}</h3>
                    <span className="text-xs font-medium text-[var(--lg-titanium)] tabular-nums">
                      团队进度 {u.read} / {u.total}（{u.pct}%）
                    </span>
                  </div>
                  {u.unlockedUnread > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]">
                      可看未读 {u.unlockedUnread}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {u.characters.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setCharFilter(ch.name);
                        setSubTab('unread');
                        setLimit(PAGE_SIZE);
                      }}
                      className="text-left lg-tile hover:bg-[var(--lg-tile-hover)] rounded-[14px] p-3.5 lg-interactive cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/10"
                            style={{ backgroundColor: ch.colorCode }}
                          />
                          <span className="font-semibold text-[13px] truncate text-[var(--lg-ink)]">
                            {ch.name}
                          </span>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-[var(--lg-ink)]">
                          {ch.pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden mb-2">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, ch.pct)}%`, backgroundColor: ch.colorCode }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--lg-titanium)] tabular-nums">
                        <span>
                          已读 {ch.read}/{ch.total}
                        </span>
                        {ch.unlockedUnread > 0 && (
                          <span className="text-[var(--lg-amber)] font-semibold">
                            未读 {ch.unlockedUnread}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                {/* 5-World Hatsune Miku Breakdown inside the 6th <section> */}
                {u.unit === 'piapro' && progress.mikuWorldProgress.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[var(--lg-hair)]">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                      <span className="text-xs font-semibold text-[var(--lg-ink)]">
                        不同世界的初音未来
                      </span>
                      <span className="text-[11px] text-[var(--lg-titanium)]">
                        点击对应世界即可直接筛选该世界的初音未来对话
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                      {progress.mikuWorldProgress.map((m) => (
                        <button
                          key={m.characterUnitId}
                          type="button"
                          data-miku-overview={m.characterUnitId}
                          onClick={() => {
                            setCharFilter(`unit:${m.characterUnitId}`);
                            setSubTab('unread');
                            setLimit(PAGE_SIZE);
                          }}
                          className="text-left lg-tile hover:bg-[var(--lg-tile-hover)] rounded-[14px] p-3 lg-interactive cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-semibold text-xs truncate text-[var(--lg-ink)]">
                              {m.sekaiLabel}
                            </span>
                            <span className="text-[11px] font-semibold tabular-nums text-[var(--lg-ink)]">
                              {m.pct}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden mb-1.5">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, m.pct)}%`,
                                backgroundColor: m.colorCode,
                              }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[var(--lg-titanium)] tabular-nums">
                            <span>
                              已读 {m.read}/{m.total}
                            </span>
                            {m.unlockedUnread > 0 && (
                              <span className="text-[var(--lg-amber)] font-semibold">
                                未读 {m.unlockedUnread}
                              </span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            ))}
          </div>
        )}

        {/* Placement Recommender List */}
        {subTab === 'recommend' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredRecs.slice(0, visibleCount).map((rec) => {
              const expanded = expandedRecId === rec.fixtureId;
              return (
                <div
                  key={rec.fixtureId}
                  className="lg-card rounded-3xl p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] leading-snug truncate text-[var(--lg-ink)]">
                        {rec.fixtureName}
                      </div>
                      <div className="text-xs text-[var(--lg-titanium)] mt-0.5 tabular-nums">
                        摆放位置：{LAYOUT_TYPE_CN[rec.layoutType] || '其他'}
                        {rec.craftedQty > 0 ? ` · 库存 ×${rec.craftedQty}` : ''}
                      </div>
                    </div>
                    <StatusPill status={rec.status} />
                  </div>

                  <div className="lg-tile rounded-[12px] px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[11px] text-[var(--lg-titanium)]">全部未读</span>
                      <span className="text-base font-semibold tabular-nums text-[var(--lg-ink)]">
                        {rec.totalUnreadCount}
                      </span>
                      <span className="text-[11px] text-[var(--lg-titanium-2)]">组</span>
                    </div>
                    {rec.unlockedUnreadCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                        摆放可看 {rec.unlockedUnreadCount} 组
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {rec.characters.slice(0, 6).map((ch) => (
                      <span
                        key={ch.characterUnitId}
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium lg-tile text-[var(--lg-ink)]"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: ch.colorCode }}
                        />
                        {ch.name}
                      </span>
                    ))}
                    {rec.characters.length > 6 && (
                      <span className="text-[11px] text-[var(--lg-titanium-2)] px-1 tabular-nums">
                        +{rec.characters.length - 6}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedRecId(expanded ? null : rec.fixtureId)}
                    className="mt-auto pt-2.5 border-t border-[var(--lg-hair)] flex items-center justify-between text-xs font-medium text-[var(--lg-ink)] hover:opacity-80 cursor-pointer"
                  >
                    <span>
                      {expanded ? '收起相关对话组' : `查看 ${rec.talkGroups.length} 组对话详情`}
                    </span>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-[var(--lg-titanium)]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--lg-titanium)]" />
                    )}
                  </button>

                  {expanded && (
                    <div className="space-y-1.5 pt-0.5 max-h-48 overflow-y-auto">
                      {rec.talkGroups.map((tg) => (
                        <div
                          key={tg.id}
                          className="rounded-[12px] px-3 py-2 lg-tile flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="truncate text-[var(--lg-ink)]">
                            {tg.characters.map((c) => c.name).join(' · ') || `对话组 #${tg.id}`}
                            {tg.hasHiddenTalks ? ' (含隐藏)' : ''}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                              tg.status === 'unlocked_unread'
                                ? 'bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]'
                                : 'bg-[var(--lg-surface)] text-[var(--lg-titanium)]'
                            }`}
                          >
                            {tg.status === 'unlocked_unread' ? '已解锁未读' : '尚未解锁'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Unread / All Talk Groups Grid */}
        {(subTab === 'unread' || subTab === 'all') && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredTalks.slice(0, visibleCount).map((tg) => {
              const badgeCls =
                tg.status === 'read'
                  ? 'bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]'
                  : tg.status === 'unlocked_unread'
                    ? 'bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]'
                    : 'bg-[var(--lg-tile)] text-[var(--lg-titanium)]';
              const badgeTxt =
                tg.status === 'read' ? '已读' : tg.status === 'unlocked_unread' ? '已解锁未读' : '尚未解锁';

              return (
                <div key={tg.id} className="lg-card rounded-3xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {tg.characters.length ? (
                        tg.characters.map((ch) => (
                          <span
                            key={ch.characterUnitId}
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold lg-tile text-[var(--lg-ink)]"
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: ch.colorCode }}
                            />
                            {ch.name}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm font-semibold">对话组 #{tg.id}</span>
                      )}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${badgeCls}`}>
                      {badgeTxt}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--lg-titanium)] space-y-1.5 pt-2 border-t border-[var(--lg-hair)]">
                    {tg.fixtures.map((f) => (
                      <div key={f.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[var(--lg-ink)]">{f.name}</span>
                        <StatusPill status={f.status} />
                      </div>
                    ))}
                    {tg.hasHiddenTalks && (
                      <div className="text-[11px] text-[var(--lg-jade)] font-semibold">
                        含隐藏触发对话
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Empty + Pagination */}
        {subTab !== 'characters' && subTab !== 'visitor' && listItems.length === 0 && (
          <div className="lg-card rounded-3xl p-10 text-center text-sm text-[var(--lg-titanium)]">
            没有符合条件的记录，可尝试清空搜索词或切换筛选
          </div>
        )}

        {subTab !== 'characters' && subTab !== 'visitor' && listItems.length > visibleCount && (
          <div className="flex items-center justify-center pt-2">
            <GlassButton
              id="talksLoadMoreBtn"
              size="md"
              material="tinted"
              onClick={() => setLimit((n) => n + PAGE_SIZE)}
              className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)] tabular-nums"
            >
              加载更多（已显示 {visibleCount} / {listItems.length} 条）
            </GlassButton>
          </div>
        )}
      </div>
    </div>
  );
}
