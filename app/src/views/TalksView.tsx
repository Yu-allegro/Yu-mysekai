import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search, Sparkles, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LAYOUT_TYPE_CN, STATUS_LABELS, type FixtureOwnershipStatus } from '../lib/progress';

type TalkSubTab = 'recommend' | 'unread' | 'characters' | 'all';

const PAGE_SIZE = 60;

export function StatusPill({ status }: { status: FixtureOwnershipStatus }) {
  const styles: Record<FixtureOwnershipStatus, string> = {
    placed: 'bg-[var(--md-ok-container)] text-[var(--md-ok)]',
    crafted: 'bg-[var(--md-warn-container)] text-[var(--md-warn)]',
    blueprint_only: 'bg-[var(--md-info-container)] text-[var(--md-info)]',
    missing: 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${styles[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function TalksView() {
  const { progress, catalog, talksFilterChar, setTalksFilterChar } = useApp();
  const [subTab, setSubTab] = useState<TalkSubTab>('recommend');
  const [recFilter, setRecFilter] = useState<'all' | FixtureOwnershipStatus>('all');
  const [charFilter, setCharFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked_unread' | 'read' | 'locked'>('all');
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [expandedRecId, setExpandedRecId] = useState<number | null>(null);

  useEffect(() => {
    if (talksFilterChar) {
      setCharFilter(talksFilterChar);
      setSubTab('unread');
      setLimit(PAGE_SIZE);
      setTalksFilterChar(null);
    }
  }, [talksFilterChar, setTalksFilterChar]);

  const filteredRecs = useMemo(() => {
    if (!progress) return [];
    const q = query.trim().toLowerCase();
    return progress.recommendations.filter((r) => {
      if (recFilter !== 'all' && r.status !== recFilter) return false;
      if (charFilter !== 'all' && !r.characters.some((c) => c.name === charFilter)) return false;
      if (q) {
        const hay = `${r.fixtureName} ${r.characters.map((c) => c.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [progress, recFilter, charFilter, query]);

  const filteredTalks = useMemo(() => {
    if (!progress) return [];
    const q = query.trim().toLowerCase();
    return progress.talkGroups.filter((t) => {
      if (subTab === 'unread') {
        if (t.status === 'read') return false;
        if (progress.hasTalkState && t.status !== 'unlocked_unread') return false;
      } else if (subTab === 'all' && statusFilter !== 'all') {
        if (t.status !== statusFilter) return false;
      }
      if (onlyHidden && !t.hasHiddenTalks) return false;
      if (charFilter !== 'all' && !t.characters.some((c) => c.name === charFilter)) return false;
      if (q) {
        const hay = `${t.characters.map((c) => c.name).join(' ')} ${t.fixtures.map((f) => f.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [progress, subTab, statusFilter, onlyHidden, charFilter, query]);

  if (!progress || !catalog) {
    return (
      <div className="p-8 text-center text-sm text-[var(--md-on-surface-variant)]">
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

  const listItems = subTab === 'recommend' ? filteredRecs : filteredTalks;
  const visibleCount = Math.min(limit, listItems.length);

  return (
    <div className="h-full overflow-y-auto px-3 sm:px-6 safe-scroll-view pt-2">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs">
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                对话组已读进度
              </span>
              <span className="text-xs font-bold text-[var(--md-primary)]">{readPct}%</span>
            </div>
            <div className="text-2xl font-black tabular-nums">
              {progress.readTalkGroups}{' '}
              <span className="text-sm font-medium text-[var(--md-on-surface-variant)]">
                / {progress.totalTalkGroups}
              </span>
            </div>
            <div className="mt-2.5 h-2 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                style={{ width: `${Math.min(100, readPct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs">
            <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
              已解锁未读对话组
            </div>
            <div className="text-2xl font-black tabular-nums text-[var(--md-warn)]">
              {progress.hasTalkState ? progress.unlockedUnreadTalkGroups : '—'}
            </div>
            <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-1">
              {progress.hasTalkState
                ? `另有 ${progress.lockedTalkGroups} 组尚未解锁`
                : '同步游戏数据后即可查看每组对话的已读与解锁状态'}
            </div>
          </div>

          <div className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs">
            <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
              待摆放的成品家具
            </div>
            <div className="text-2xl font-black tabular-nums text-[var(--md-ok)]">
              {readyToPlaceCount}
            </div>
            <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-1">
              背包里已有成品，摆进烤森即可触发新对话
            </div>
          </div>
        </div>

        {/* Sub-tab & Filter Capsule */}
        <div className="rounded-3xl p-3 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['recommend', '优先摆放推荐', Sparkles],
                ['unread', '未读角色对话', null],
                ['characters', '角色进度总览', Users],
                ['all', '全部对话组', null],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                data-talktab={k}
                onClick={() => {
                  setSubTab(k);
                  setLimit(PAGE_SIZE);
                }}
                className={`px-3.5 py-1.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  subTab === k
                    ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] shadow-xs'
                    : 'bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] border border-[var(--md-outline-variant)]'
                }`}
              >
                {Icon && <Icon className="w-3.5 h-3.5" />}
                <span>{label}</span>
              </button>
            ))}
          </div>

          {subTab !== 'characters' && (
            <div className="flex flex-wrap items-center gap-2">
              {subTab === 'recommend' && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', '全部家具'],
                      ['crafted', '已制作未摆 (推荐)'],
                      ['blueprint_only', '已有蓝图可做'],
                      ['placed', '已摆放'],
                      ['missing', '未持有'],
                    ] as const
                  ).map(([st, lbl]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setRecFilter(st);
                        setLimit(PAGE_SIZE);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                        recFilter === st
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}

              {subTab === 'all' && (
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as typeof statusFilter);
                    setLimit(PAGE_SIZE);
                  }}
                  className="h-9 px-3 rounded-xl text-xs bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)]"
                >
                  <option value="all">全部阅读状态</option>
                  <option value="unlocked_unread">已解锁未读</option>
                  <option value="read">已读</option>
                  <option value="locked">尚未解锁</option>
                </select>
              )}

              <select
                value={charFilter}
                onChange={(e) => {
                  setCharFilter(e.target.value);
                  setLimit(PAGE_SIZE);
                }}
                aria-label="按角色筛选"
                className="h-9 px-3 rounded-xl text-xs bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)]"
              >
                <option value="all">全部 26 角色</option>
                {catalog.characters.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              {subTab !== 'recommend' && (
                <label className="inline-flex items-center gap-1.5 text-xs px-2.5 h-9 rounded-xl bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyHidden}
                    onChange={(e) => {
                      setOnlyHidden(e.target.checked);
                      setLimit(PAGE_SIZE);
                    }}
                  />
                  <span>仅含隐藏对话</span>
                </label>
              )}

              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--md-on-surface-variant)]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE_SIZE);
                  }}
                  placeholder="搜索角色或关联家具…"
                  className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Character Progress Overview */}
        {subTab === 'characters' && (
          <div className="space-y-4">
            {progress.unitProgress.map((u) => (
              <section
                key={u.unit}
                className="rounded-3xl p-4 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]"
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-bold">{u.unitName}</h3>
                    <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                      团队总进度 {u.read} / {u.total}（{u.pct}%）
                    </p>
                  </div>
                  {u.unlockedUnread > 0 && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--md-warn-container)] text-[var(--md-warn)]">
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
                      className="text-left rounded-2xl p-3 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] hover:border-[var(--md-primary)] transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                            style={{ backgroundColor: ch.colorCode }}
                          />
                          <span className="font-bold text-xs truncate">{ch.name}</span>
                        </div>
                        <span className="text-xs font-bold tabular-nums">{ch.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden mb-1.5">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, ch.pct)}%`, backgroundColor: ch.colorCode }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                        <span>
                          已读 {ch.read}/{ch.total}
                        </span>
                        {ch.unlockedUnread > 0 && (
                          <span className="text-[var(--md-warn)] font-semibold">
                            未读 {ch.unlockedUnread}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* Placement Recommender List */}
        {subTab === 'recommend' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredRecs.slice(0, visibleCount).map((rec) => {
                const expanded = expandedRecId === rec.fixtureId;
                return (
                  <div
                    key={rec.fixtureId}
                    className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{rec.fixtureName}</div>
                        <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-0.5">
                          摆放位置：{LAYOUT_TYPE_CN[rec.layoutType] || '其他'}
                          {rec.craftedQty > 0 ? ` · 库存 ×${rec.craftedQty}` : ''}
                        </div>
                      </div>
                      <StatusPill status={rec.status} />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {rec.unlockedUnreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--md-warn-container)] text-[var(--md-warn)]">
                          摆放可看 {rec.unlockedUnreadCount} 组
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]">
                        全部未读 {rec.totalUnreadCount} 组（含未解锁）
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {rec.characters.slice(0, 6).map((ch) => (
                        <span
                          key={ch.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: ch.colorCode }}
                          />
                          {ch.name}
                        </span>
                      ))}
                      {rec.characters.length > 6 && (
                        <span className="text-[11px] text-[var(--md-on-surface-variant)] px-1">
                          +{rec.characters.length - 6}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedRecId(expanded ? null : rec.fixtureId)}
                      className="mt-auto pt-2 border-t border-[var(--md-outline-variant)] flex items-center justify-between text-xs font-semibold text-[var(--md-primary)] cursor-pointer"
                    >
                      <span>{expanded ? '收起相关对话组' : `查看 ${rec.talkGroups.length} 组对话详情`}</span>
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>

                    {expanded && (
                      <div className="space-y-1.5 pt-1 max-h-48 overflow-y-auto">
                        {rec.talkGroups.map((tg) => (
                          <div
                            key={tg.id}
                            className="rounded-xl px-2.5 py-1.5 bg-[var(--md-surface-container-low)] flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate">
                              {tg.characters.map((c) => c.name).join(' · ') || `对话组 #${tg.id}`}
                              {tg.hasHiddenTalks ? ' (含隐藏)' : ''}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                                tg.status === 'unlocked_unread'
                                  ? 'bg-[var(--md-warn-container)] text-[var(--md-warn)]'
                                  : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]'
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
          </div>
        )}

        {/* Unread / All Talk Groups Grid */}
        {(subTab === 'unread' || subTab === 'all') && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredTalks.slice(0, visibleCount).map((tg) => {
              const badgeCls =
                tg.status === 'read'
                  ? 'bg-[var(--md-ok-container)] text-[var(--md-ok)]'
                  : tg.status === 'unlocked_unread'
                    ? 'bg-[var(--md-warn-container)] text-[var(--md-warn)]'
                    : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]';
              const badgeTxt =
                tg.status === 'read' ? '已读' : tg.status === 'unlocked_unread' ? '已解锁未读' : '尚未解锁';

              return (
                <div
                  key={tg.id}
                  className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {tg.characters.length ? (
                        tg.characters.map((ch) => (
                          <span
                            key={ch.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--md-surface-container-low)]"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: ch.colorCode }}
                            />
                            {ch.name}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm font-bold">对话组 #{tg.id}</span>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${badgeCls}`}>
                      {badgeTxt}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--md-on-surface-variant)] space-y-1">
                    {tg.fixtures.map((f) => (
                      <div key={f.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{f.name}</span>
                        <StatusPill status={f.status} />
                      </div>
                    ))}
                    {tg.hasHiddenTalks && (
                      <div className="text-[11px] text-[var(--md-primary)] font-semibold">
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
        {subTab !== 'characters' && listItems.length === 0 && (
          <div className="rounded-3xl p-10 text-center text-sm text-[var(--md-on-surface-variant)] border border-dashed border-[var(--md-outline-variant)]">
            没有符合条件的记录，可尝试清空搜索词或切换筛选
          </div>
        )}

        {subTab !== 'characters' && listItems.length > visibleCount && (
          <div className="flex items-center justify-center pt-2">
            <button
              type="button"
              id="talksLoadMoreBtn"
              onClick={() => setLimit((n) => n + PAGE_SIZE)}
              className="px-5 py-2.5 rounded-full text-xs font-bold bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] hover:brightness-95 transition cursor-pointer"
            >
              加载更多（已显示 {visibleCount} / {listItems.length} 条）
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
