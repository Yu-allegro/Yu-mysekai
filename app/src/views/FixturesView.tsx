import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LAYOUT_TYPE_CN, type FixtureOwnershipStatus } from '../lib/progress';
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
      <div className="h-full flex items-center justify-center p-8 text-sm text-[var(--lg-titanium)]">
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
    <div className="h-full overflow-y-auto px-4 sm:px-6 safe-scroll-view">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Data Hero Card */}
        <div className="lg-card rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[var(--lg-titanium)]">蓝图持有率</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]">
              已持有 {bpPct}%
            </span>
          </div>

          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[40px] sm:text-[44px] font-semibold tracking-tight leading-none tabular-nums text-[var(--lg-ink)]">
              {progress.ownedBlueprintCount}
            </span>
            <span className="text-base font-medium text-[var(--lg-titanium)] tabular-nums">
              / {progress.totalBlueprintCount} 种
            </span>
          </div>

          <div className="mt-3.5 h-1.5 rounded-full bg-[var(--lg-tile)] relative overflow-visible">
            <div
              className="h-full rounded-full bg-[var(--lg-accent)] relative transition-all duration-300"
              style={{ width: `${Math.min(100, bpPct)}%` }}
            >
              {bpPct > 0 && (
                <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--lg-accent)] ring-4 ring-[var(--lg-accent-soft)]" />
              )}
            </div>
          </div>

          {/* Concentric 3-Tile Stat Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-4">
            <div className="lg-tile rounded-[14px] p-3.5">
              <div className="text-xs font-medium text-[var(--lg-titanium)]">已制作家具种类</div>
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
                {progress.craftedFixtureKindCount}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                当前背包中已制作好的家具
              </div>
            </div>

            <div className="lg-tile rounded-[14px] p-3.5">
              <div className="text-xs font-medium text-[var(--lg-titanium)]">当前已摆放种类</div>
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
                {progress.placedFixtureKindCount}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                已在房间或庭院中摆出的家具
              </div>
            </div>

            <div className="lg-tile rounded-[14px] p-3.5">
              <div className="text-xs font-medium text-[var(--lg-titanium)]">关联未读对话家具</div>
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
                {withUnreadCount}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                制作并摆放后可收集更多对话
              </div>
            </div>
          </div>
        </div>

        {/* Segmented Status Capsule + Secondary Filters */}
        <div className="space-y-2.5">
          <div
            className="lg-glass rounded-full p-1 flex items-center gap-0.5 overflow-x-auto no-scrollbar max-w-full"
            role="tablist"
            aria-label="家具持有状态筛选"
          >
            {(
              [
                ['all', '全部状态'],
                ['placed', '已摆放'],
                ['crafted', '已制作未摆'],
                ['blueprint_only', '仅持有蓝图'],
                ['missing', '未持有'],
              ] as const
            ).map(([k, lbl]) => {
              const active = statusFilter === k;
              return (
                <button
                  key={k}
                  type="button"
                  data-fixstatus={k}
                  onClick={() => {
                    setStatusFilter(k);
                    setLimit(PAGE_SIZE);
                  }}
                  className={`px-3 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] whitespace-nowrap lg-interactive cursor-pointer ${
                    active
                      ? 'bg-[var(--lg-accent)] text-[var(--lg-on-accent)] font-semibold'
                      : 'font-medium text-[var(--lg-titanium)] hover:text-[var(--lg-ink)]'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mainGenreId}
              onChange={(e) => {
                setMainGenreId(e.target.value);
                setLimit(PAGE_SIZE);
              }}
              aria-label="主分类"
              className="h-9 px-3.5 rounded-full text-xs font-medium bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-[var(--lg-ink)] outline-none cursor-pointer"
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
              className="h-9 px-3.5 rounded-full text-xs font-medium bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-[var(--lg-ink)] outline-none cursor-pointer"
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

            <label className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 h-9 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-[var(--lg-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithUnreadTalk}
                onChange={(e) => {
                  setOnlyWithUnreadTalk(e.target.checked);
                  setLimit(PAGE_SIZE);
                }}
                className="accent-[var(--lg-accent)]"
              />
              <span>含未读对话</span>
            </label>

            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--lg-titanium-2)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(PAGE_SIZE);
                }}
                placeholder="搜索家具名称…"
                className="w-full h-9 pl-9 pr-3.5 rounded-full text-xs bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] outline-none focus:border-[var(--lg-ink)]/30"
              />
            </div>
          </div>
        </div>

        {/* Two-Tone Section Heading */}
        <div className="flex items-baseline gap-2.5 pt-1">
          <h2 className="text-[18px] sm:text-[20px] font-semibold tracking-tight text-[var(--lg-ink)]">
            蓝图与家具目录
          </h2>
          <span className="text-[14px] sm:text-[15px] font-medium text-[var(--lg-titanium)] tabular-nums">
            共 {filtered.length} 件
          </span>
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="lg-card rounded-3xl p-10 text-center text-sm text-[var(--lg-titanium)]">
            没有匹配的家具蓝图
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filtered.slice(0, visibleCount).map((item) => (
              <div
                key={`${item.blueprintId}-${item.fixtureId}`}
                className="lg-card rounded-3xl p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[15px] leading-snug text-[var(--lg-ink)]">
                    {item.fixtureName}
                  </div>
                  <StatusPill status={item.status} />
                </div>

                <div className="text-xs text-[var(--lg-titanium)]">
                  {item.mainGenreName} / {item.subGenreName} ·{' '}
                  {LAYOUT_TYPE_CN[item.layoutType] || '其他'}
                </div>

                <div className="flex flex-wrap gap-1.5 mt-auto pt-1">
                  {item.craftedQty > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums lg-tile text-[var(--lg-ink)]">
                      库存 ×{item.craftedQty}
                    </span>
                  )}
                  {item.unreadTalkCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]">
                      未读对话 {item.unreadTalkCount}
                    </span>
                  )}
                  {item.isEnableSketch && (
                    <span
                      title="可在他人烤森中素描获取该家具蓝图"
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-medium lg-tile text-[var(--lg-titanium)]"
                    >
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
              className="lg-glass-accent lg-interactive px-6 py-2.5 rounded-full text-xs font-semibold tabular-nums whitespace-nowrap cursor-pointer"
            >
              加载更多（已显示 {visibleCount} / {filtered.length} 条）
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
