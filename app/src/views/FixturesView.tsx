import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { FixtureOwnershipStatus } from '../lib/progress';
import { StatusPill } from './TalksView';

const PAGE_SIZE = 60;

export function FixturesView() {
  const { progress, catalog } = useApp();
  const [statusFilter, setStatusFilter] = useState<'all' | FixtureOwnershipStatus>('all');
  const [mainGenreId, setMainGenreId] = useState<string>('all');
  const [subGenreId, setSubGenreId] = useState<string>('all');
  const [onlyWithUnreadTalk, setOnlyWithUnreadTalk] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    if (!progress) return [];
    const q = query.trim().toLowerCase();
    return progress.blueprintFixtures.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (mainGenreId !== 'all' && String(item.mainGenreId) !== mainGenreId) return false;
      if (subGenreId !== 'all' && String(item.subGenreId) !== subGenreId) return false;
      if (onlyWithUnreadTalk && item.unreadTalkCount === 0) return false;
      if (q && !item.fixtureName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [progress, statusFilter, mainGenreId, subGenreId, onlyWithUnreadTalk, query]);

  if (!progress || !catalog) {
    return (
      <div className="p-8 text-center text-sm text-[var(--md-on-surface-variant)]">
        正在加载蓝图与家具目录…
      </div>
    );
  }

  const bpPct = progress.totalBlueprintCount
    ? Math.round((progress.ownedBlueprintCount / progress.totalBlueprintCount) * 1000) / 10
    : 0;
  const withUnreadCount = progress.blueprintFixtures.filter((f) => f.unreadTalkCount > 0).length;
  const visibleCount = Math.min(limit, filtered.length);

  return (
    <div className="h-full overflow-y-auto px-3 sm:px-6 safe-scroll-view pt-2">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs">
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                蓝图持有率
              </span>
              <span className="text-xs font-bold text-[var(--md-primary)]">{bpPct}%</span>
            </div>
            <div className="text-2xl font-black tabular-nums">
              {progress.ownedBlueprintCount}{' '}
              <span className="text-sm font-medium text-[var(--md-on-surface-variant)]">
                / {progress.totalBlueprintCount}
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--md-primary)]"
                style={{ width: `${Math.min(100, bpPct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs">
            <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
              已制作家具种类
            </div>
            <div className="text-2xl font-black tabular-nums text-[var(--md-warn)]">
              {progress.craftedFixtureKindCount}
            </div>
            <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-1">
              来自抓包背包 `userMysekaiFixtures`
            </div>
          </div>

          <div className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs">
            <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
              当前已摆放种类
            </div>
            <div className="text-2xl font-black tabular-nums text-[var(--md-ok)]">
              {progress.placedFixtureKindCount}
            </div>
            <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-1">
              来自房间/庭院布局数据
            </div>
          </div>

          <div className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs">
            <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
              关联未读对话家具
            </div>
            <div className="text-2xl font-black tabular-nums text-[var(--md-info)]">
              {withUnreadCount}
            </div>
            <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-1">
              制作并摆放后可收集更多对话
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-3xl p-3 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', '全部状态'],
                ['placed', '已摆放'],
                ['crafted', '已制作未摆'],
                ['blueprint_only', '仅持有蓝图'],
                ['missing', '未持有'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                data-fixstatus={k}
                onClick={() => {
                  setStatusFilter(k);
                  setLimit(PAGE_SIZE);
                }}
                className={`px-3 py-1.5 rounded-2xl text-xs font-bold transition cursor-pointer ${
                  statusFilter === k
                    ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] shadow-xs'
                    : 'bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface-variant)] border border-[var(--md-outline-variant)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mainGenreId}
              onChange={(e) => {
                setMainGenreId(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              aria-label="主分类"
              className="h-9 px-3 rounded-xl text-xs bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)]"
            >
              <option value="all">全部主分类</option>
              {(catalog.genres?.main || [])
                .filter((g) => g.id !== 1)
                .map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
            </select>

            <select
              value={subGenreId}
              onChange={(e) => {
                setSubGenreId(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              aria-label="子分类"
              className="h-9 px-3 rounded-xl text-xs bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)]"
            >
              <option value="all">全部子分类</option>
              {(catalog.genres?.sub || [])
                .filter((g) => g.id !== 1)
                .map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs px-2.5 h-9 rounded-xl bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithUnreadTalk}
                onChange={(e) => {
                  setOnlyWithUnreadTalk(e.target.checked);
                  setLimit(PAGE_SIZE);
                }}
              />
              <span>含未读对话</span>
            </label>

            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--md-on-surface-variant)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(PAGE_SIZE);
                }}
                placeholder="搜索家具名称…"
                className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
            </div>
          </div>
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-3xl p-10 text-center text-sm text-[var(--md-on-surface-variant)] border border-dashed border-[var(--md-outline-variant)]">
            没有匹配的家具蓝图
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filtered.slice(0, visibleCount).map((item) => (
              <div
                key={`${item.blueprintId}-${item.fixtureId}`}
                className="rounded-3xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm leading-snug">{item.fixtureName}</div>
                  <StatusPill status={item.status} />
                </div>

                <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                  {item.mainGenreName} / {item.subGenreName} · 布局 {item.layoutType}
                </div>

                <div className="flex flex-wrap gap-1.5 mt-auto pt-1">
                  <span className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]">
                    蓝图 #{item.blueprintId}
                  </span>
                  {item.craftedQty > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                      库存 ×{item.craftedQty}
                    </span>
                  )}
                  {item.unreadTalkCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--md-warn-container)] text-[var(--md-warn)]">
                      未读对话 {item.unreadTalkCount}
                    </span>
                  )}
                  {item.isEnableSketch && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]">
                      可素描
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {filtered.length > visibleCount && (
          <div className="flex items-center justify-center pt-2">
            <button
              type="button"
              id="fixturesLoadMoreBtn"
              onClick={() => setLimit((n) => n + PAGE_SIZE)}
              className="px-5 py-2.5 rounded-full text-xs font-bold bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] hover:brightness-95 transition cursor-pointer"
            >
              加载更多（已显示 {visibleCount} / {filtered.length} 条）
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
