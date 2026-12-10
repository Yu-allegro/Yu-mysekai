import { useMemo, useState } from 'react';
import { CheckCircle2, DoorOpen, Hammer, PackageCheck, Search } from 'lucide-react';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { useApp } from '../context/AppContext';
import { assetUrl } from '../lib/platform';
import { LAYOUT_TYPE_CN, type FixtureOwnershipStatus } from '../lib/progress';
import { useIsNarrow } from '../lib/useIsNarrow';
import { findThemeSeed } from '../theme/seeds';
import { StatusPill } from './TalksView';

type FixtureSubTab = 'catalog' | 'craftable' | 'gates';
type CraftCategory = 'dolls' | 'all' | 'other';

const PAGE_SIZE = 60;

export function FixturesView() {
  const { progress, catalog, seedId } = useApp();
  const isNarrow = useIsNarrow();
  const activeSeed = findThemeSeed(seedId);

  const [subTab, setSubTab] = useState<FixtureSubTab>('catalog');
  const [statusFilter, setStatusFilter] = useState<'all' | FixtureOwnershipStatus>('all');
  const [mainGenreId, setMainGenreId] = useState<string>('all');
  const [subGenreId, setSubGenreId] = useState<string>('all');
  const [onlyWithUnreadTalk, setOnlyWithUnreadTalk] = useState(false);
  const [onlyDolls, setOnlyDolls] = useState(false);
  const [onlyCraftable, setOnlyCraftable] = useState(false);

  const [craftCategory, setCraftCategory] = useState<CraftCategory>('dolls');
  const [onlyUncraftedCraftable, setOnlyUncraftedCraftable] = useState(false);

  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const filteredCatalog = useMemo(() => {
    if (!progress) return [];
    const q = query.trim().toLowerCase();
    return progress.blueprintFixtures.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (mainGenreId !== 'all' && String(item.mainGenreId) !== mainGenreId) return false;
      if (subGenreId !== 'all' && String(item.subGenreId) !== subGenreId) return false;
      if (onlyWithUnreadTalk && item.unreadTalkCount === 0) return false;
      if (onlyDolls && !item.isDoll) return false;
      if (onlyCraftable && !item.canCraftWithMaterials) return false;
      if (q) {
        const hay = `${item.fixtureName} ${item.materials.map((m) => m.materialName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    progress,
    statusFilter,
    mainGenreId,
    subGenreId,
    onlyWithUnreadTalk,
    onlyDolls,
    onlyCraftable,
    query,
  ]);

  const allCraftable = useMemo(() => {
    if (!progress) return [];
    return progress.blueprintFixtures
      .filter((item) => item.canCraftWithMaterials)
      .sort((a, b) => {
        const aUncrafted = a.status === 'blueprint_only' ? 1 : 0;
        const bUncrafted = b.status === 'blueprint_only' ? 1 : 0;
        if (bUncrafted !== aUncrafted) return bUncrafted - aUncrafted;
        if (b.unreadTalkCount !== a.unreadTalkCount) return b.unreadTalkCount - a.unreadTalkCount;
        if (b.maxCraftableCount !== a.maxCraftableCount) {
          return b.maxCraftableCount - a.maxCraftableCount;
        }
        return a.fixtureId - b.fixtureId;
      });
  }, [progress]);

  const filteredCraftable = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allCraftable.filter((item) => {
      if (craftCategory === 'dolls' && !item.isDoll) return false;
      if (craftCategory === 'other' && item.isDoll) return false;
      if (onlyUncraftedCraftable && item.status !== 'blueprint_only') return false;
      if (onlyWithUnreadTalk && item.unreadTalkCount === 0) return false;
      if (q) {
        const hay = `${item.fixtureName} ${item.materials.map((m) => m.materialName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allCraftable, craftCategory, onlyUncraftedCraftable, onlyWithUnreadTalk, query]);

  const mainGenreOptions = useMemo(
    () => [
      { value: 'all', label: '全部主分类' },
      ...(catalog?.genres?.main || [])
        .filter((g) => g.id !== 1)
        .map((g) => ({ value: String(g.id), label: g.name })),
    ],
    [catalog],
  );

  const subGenreOptions = useMemo(
    () => [
      { value: 'all', label: '全部子分类' },
      ...(catalog?.genres?.sub || [])
        .filter((g) => g.id !== 1)
        .map((g) => ({ value: String(g.id), label: g.name })),
    ],
    [catalog],
  );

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
  const craftAllCount = allCraftable.length;
  const craftDollsCount = allCraftable.filter((x) => x.isDoll).length;
  const craftOtherCount = craftAllCount - craftDollsCount;
  const activeList = subTab === 'craftable' ? filteredCraftable : filteredCatalog;
  const visibleCount = Math.min(limit, activeList.length);
  const { gateUpgrade } = progress;

  const sectionHeading =
    subTab === 'catalog'
      ? ['蓝图与家具目录', `共 ${filteredCatalog.length} 件`]
      : subTab === 'craftable'
        ? ['材料齐全可做清单', `共 ${filteredCraftable.length} 件`]
        : ['烤森大门升级检查', `共 ${gateUpgrade.gates.length} 座大门`];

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

          {/* Concentric 4-Tile Stat Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
            <button
              type="button"
              onClick={() => {
                setSubTab('craftable');
                setCraftCategory('dolls');
                setLimit(PAGE_SIZE);
              }}
              className="text-left lg-tile hover:bg-[var(--lg-tile-hover)] rounded-[14px] p-3.5 lg-interactive cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-medium text-[var(--lg-titanium)]">材料齐全玩偶</span>
                {progress.craftableUncraftedDollCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                    未做 {progress.craftableUncraftedDollCount}
                  </span>
                )}
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
                {progress.hasMaterialInventory ? progress.craftableDollCount : '—'}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                {progress.hasMaterialInventory
                  ? `全部可做家具共 ${progress.craftableOwnedBlueprintCount} 件`
                  : '同步材料库存后自动对比'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('gates')}
              className="text-left lg-tile hover:bg-[var(--lg-tile-hover)] rounded-[14px] p-3.5 lg-interactive cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-medium text-[var(--lg-titanium)]">大门升级</span>
                {gateUpgrade.upgradableCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
                    可立即升级
                  </span>
                )}
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
                {gateUpgrade.hasUserGateState
                  ? `${gateUpgrade.upgradableCount} / ${gateUpgrade.gates.length}`
                  : '—'}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5">
                {!gateUpgrade.hasUserGateState || !gateUpgrade.hasMaterialInventory
                  ? '同步大门与材料后自动检查'
                  : gateUpgrade.upgradableCount > 0
                    ? '点此查看可升级大门与材料'
                    : '暂未凑齐下一级材料'}
              </div>
            </button>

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
          </div>
        </div>

        {/* Sub-view Switcher & Filters */}
        <div className="space-y-3">
          <div className="max-w-full">
            <GlassTabs
              aria-label="家具功能视图切换"
              size={isNarrow ? 'sm' : 'md'}
              value={subTab}
              onValueChange={(next) => {
                setSubTab(next);
                setLimit(PAGE_SIZE);
              }}
              options={[
                {
                  value: 'catalog',
                  label: <span data-fixtab="catalog">{isNarrow ? '目录' : '蓝图目录'}</span>,
                },
                {
                  value: 'craftable',
                  label: (
                    <span data-fixtab="craftable">
                      {isNarrow ? '可做' : '可做清单'}
                      {progress.hasMaterialInventory ? ` (${craftAllCount})` : ''}
                    </span>
                  ),
                  icon: isNarrow ? undefined : <Hammer />,
                },
                {
                  value: 'gates',
                  label: (
                    <span data-fixtab="gates">
                      {isNarrow ? '大门' : '大门升级'}
                      {gateUpgrade.upgradableCount > 0
                        ? ` (${gateUpgrade.upgradableCount}可升)`
                        : ''}
                    </span>
                  ),
                  icon: isNarrow ? undefined : <DoorOpen />,
                },
              ]}
            />
          </div>

          {subTab === 'catalog' && (
            <div className="space-y-2.5">
              <div className="max-w-full">
                <GlassTabs
                  aria-label="家具持有状态筛选"
                  size="sm"
                  value={statusFilter}
                  onValueChange={(next) => {
                    setStatusFilter(next);
                    setLimit(PAGE_SIZE);
                  }}
                  options={[
                    { value: 'all', label: <span data-fixstatus="all">{isNarrow ? '全部' : '全部状态'}</span> },
                    { value: 'placed', label: <span data-fixstatus="placed">{isNarrow ? '已摆' : '已摆放'}</span> },
                    { value: 'crafted', label: <span data-fixstatus="crafted">{isNarrow ? '未摆' : '已制作未摆'}</span> },
                    {
                      value: 'blueprint_only',
                      label: <span data-fixstatus="blueprint_only">{isNarrow ? '蓝图' : '仅持有蓝图'}</span>,
                    },
                    { value: 'missing', label: <span data-fixstatus="missing">{isNarrow ? '未持' : '未持有'}</span> },
                  ]}
                />
              </div>

              <div className="flex flex-wrap items-end gap-2.5">
                <GlassSelect
                  label={<span className="text-xs text-[var(--lg-titanium)]">主分类</span>}
                  placeholder="全部主分类"
                  tempo="quick"
                  value={mainGenreId}
                  onValueChange={(next) => {
                    setMainGenreId(next ?? 'all');
                    setLimit(PAGE_SIZE);
                  }}
                  className="w-[calc(50%-0.3125rem)] sm:w-44"
                  options={mainGenreOptions}
                />

                <GlassSelect
                  label={<span className="text-xs text-[var(--lg-titanium)]">子分类</span>}
                  placeholder="全部子分类"
                  tempo="quick"
                  value={subGenreId}
                  onValueChange={(next) => {
                    setSubGenreId(next ?? 'all');
                    setLimit(PAGE_SIZE);
                  }}
                  className="w-[calc(50%-0.3125rem)] sm:w-44"
                  options={subGenreOptions}
                />

                <div className="inline-flex items-center px-3.5 h-12 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] shrink-0">
                  <Switch
                    size="sm"
                    color={activeSeed.color}
                    checked={onlyDolls}
                    onChange={(checked) => {
                      setOnlyDolls(checked);
                      setLimit(PAGE_SIZE);
                    }}
                    label="仅看玩偶"
                  />
                </div>

                {progress.hasMaterialInventory && (
                  <div className="inline-flex items-center px-3.5 h-12 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] shrink-0">
                    <Switch
                      size="sm"
                      color={activeSeed.color}
                      checked={onlyCraftable}
                      onChange={(checked) => {
                        setOnlyCraftable(checked);
                        setLimit(PAGE_SIZE);
                      }}
                      label="材料齐全可做"
                    />
                  </div>
                )}

                <div className="inline-flex items-center px-3.5 h-12 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] shrink-0">
                  <Switch
                    size="sm"
                    color={activeSeed.color}
                    checked={onlyWithUnreadTalk}
                    onChange={(checked) => {
                      setOnlyWithUnreadTalk(checked);
                      setLimit(PAGE_SIZE);
                    }}
                    label="含未读对话"
                  />
                </div>

                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--lg-titanium-2)]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setLimit(PAGE_SIZE);
                    }}
                    placeholder="搜索家具名称或所需材料…"
                    className="w-full h-12 pl-10 pr-4 rounded-full text-sm bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] outline-none focus:border-[var(--lg-ink)]/30"
                  />
                </div>
              </div>
            </div>
          )}

          {subTab === 'craftable' && (
            <div className="space-y-2.5">
              <div className="max-w-full">
                <GlassTabs
                  aria-label="可做家具分类筛选"
                  size="sm"
                  value={craftCategory}
                  onValueChange={(next) => {
                    setCraftCategory(next);
                    setLimit(PAGE_SIZE);
                  }}
                  options={[
                    { value: 'dolls', label: `玩偶优先 (${craftDollsCount})` },
                    { value: 'all', label: `全部可做 (${craftAllCount})` },
                    { value: 'other', label: `其他家具 (${craftOtherCount})` },
                  ]}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center px-3.5 h-12 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] shrink-0">
                  <Switch
                    size="sm"
                    color={activeSeed.color}
                    checked={onlyUncraftedCraftable}
                    onChange={(checked) => {
                      setOnlyUncraftedCraftable(checked);
                      setLimit(PAGE_SIZE);
                    }}
                    label="仅看尚未制作"
                  />
                </div>

                <div className="inline-flex items-center px-3.5 h-12 rounded-full bg-[var(--lg-surface)] border border-[var(--lg-hair)] shrink-0">
                  <Switch
                    size="sm"
                    color={activeSeed.color}
                    checked={onlyWithUnreadTalk}
                    onChange={(checked) => {
                      setOnlyWithUnreadTalk(checked);
                      setLimit(PAGE_SIZE);
                    }}
                    label="含未读对话"
                  />
                </div>

                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--lg-titanium-2)]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setLimit(PAGE_SIZE);
                    }}
                    placeholder="搜索可做家具名称或材料…"
                    className="w-full h-12 pl-10 pr-4 rounded-full text-sm bg-[var(--lg-surface)] border border-[var(--lg-hair)] text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] outline-none focus:border-[var(--lg-ink)]/30"
                  />
                </div>
              </div>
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

        {/* Sub-tab: Catalog & Craftable Lists */}
        {subTab !== 'gates' && (
          <>
            {subTab === 'craftable' && !progress.hasMaterialInventory ? (
              <div className="lg-card rounded-3xl p-8 text-center space-y-2">
                <div className="text-sm font-semibold text-[var(--lg-ink)]">
                  尚未同步材料库存
                </div>
                <p className="text-xs text-[var(--lg-titanium)] max-w-md mx-auto leading-relaxed">
                  请先在「同步与更新」页同步最新游戏数据，工具会自动比对您已拥有的蓝图与背包原材料，筛选出可直接制作的新家具与玩偶。
                </p>
              </div>
            ) : activeList.length === 0 ? (
              <div className="lg-card rounded-3xl p-10 text-center text-sm text-[var(--lg-titanium)]">
                {subTab === 'craftable'
                  ? '当前筛选条件下没有原材料齐全的已有蓝图家具'
                  : '没有匹配的家具蓝图'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {activeList.slice(0, visibleCount).map((item) => (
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

                    {item.canCraftWithMaterials && (
                      <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)] tabular-nums">
                        <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>材料齐全 · 最多可做 ×{item.maxCraftableCount}</span>
                      </div>
                    )}

                    {item.materials.length > 0 && (
                      <div className="space-y-1 pt-0.5">
                        {item.materials.map((m) => (
                          <div
                            key={m.materialId}
                            className={`rounded-[10px] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
                              progress.hasMaterialInventory && !m.sufficient
                                ? 'bg-[var(--lg-amber-wash)] text-[var(--lg-ink)]'
                                : 'lg-tile text-[var(--lg-ink)]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {m.iconAssetbundleName && (
                                <img
                                  src={assetUrl(`icons/material/${m.iconAssetbundleName}.png`)}
                                  alt={m.materialName}
                                  className="w-4 h-4 rounded object-contain shrink-0"
                                />
                              )}
                              <span className="truncate font-medium">{m.materialName}</span>
                            </div>
                            <span
                              className={`tabular-nums font-semibold shrink-0 ${
                                progress.hasMaterialInventory
                                  ? m.sufficient
                                    ? 'text-[var(--lg-jade)]'
                                    : 'text-[var(--lg-amber)]'
                                  : 'text-[var(--lg-titanium)]'
                              }`}
                            >
                              {progress.hasMaterialInventory
                                ? `${m.owned} / ${m.required}`
                                : `需 ${m.required}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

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

            {activeList.length > visibleCount && (
              <div className="flex items-center justify-center pt-2">
                <GlassButton
                  id="fixturesLoadMoreBtn"
                  size="md"
                  material="tinted"
                  onClick={() => setLimit((n) => n + PAGE_SIZE)}
                  className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)] tabular-nums"
                >
                  加载更多（已显示 {visibleCount} / {activeList.length} 条）
                </GlassButton>
              </div>
            )}
          </>
        )}

        {/* Sub-tab: Gate Upgrade Checker */}
        {subTab === 'gates' && (
          <div className="space-y-4">
            {!gateUpgrade.hasUserGateState || !gateUpgrade.hasMaterialInventory ? (
              <div className="lg-card rounded-3xl p-5 text-xs text-[var(--lg-titanium)] leading-relaxed">
                当前尚未同步完整的大门等级与材料库存数据。请先在「同步与更新」页同步最新数据，即可自动检测 5 座烤森大门的升级材料满足情况。
              </div>
            ) : gateUpgrade.upgradableCount > 0 ? (
              <div className="lg-card rounded-3xl p-4 sm:p-5 bg-[var(--lg-jade-wash)]/55 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-[var(--lg-jade)] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>已有 {gateUpgrade.upgradableCount} 座烤森大门满足升级条件</span>
                  </div>
                  <div className="text-xs text-[var(--lg-ink)]">
                    {gateUpgrade.gates
                      .filter((g) => g.canUpgrade)
                      .map((g) => `${g.gateName}（Lv.${g.currentLevel} → Lv.${g.nextLevel}）`)
                      .join(' · ')}
                  </div>
                </div>
              </div>
            ) : (
              <div className="lg-card rounded-3xl p-4 sm:p-5 text-xs text-[var(--lg-titanium)]">
                当前 5 座大门均暂未满足下一级所需全部材料，下方已为您列出每座大门的材料进度与具体缺口。
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {gateUpgrade.gates.map((gate) => (
                <div
                  key={gate.gateId}
                  data-gate-card={gate.gateId}
                  className={`lg-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3.5 ${
                    gate.canUpgrade ? 'ring-1 ring-[var(--lg-jade)]/45' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-semibold text-[15px] text-[var(--lg-ink)]">
                          {gate.gateName}
                        </h3>
                        {gate.isSettingAtHomeSite && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]">
                            当前安放
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--lg-titanium)] mt-0.5 flex flex-wrap items-center gap-2 tabular-nums">
                        <span>{gate.unitName}</span>
                        <span>·</span>
                        <span>
                          {gate.isMaxLevel
                            ? `已满级 Lv.${gate.currentLevel}`
                            : `Lv.${gate.currentLevel} → Lv.${gate.nextLevel}（上限 Lv.${gate.maxLevel}）`}
                        </span>
                        {gate.visitCount > 0 && (
                          <>
                            <span>·</span>
                            <span>累计来访 {gate.visitCount} 次</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                          gate.isMaxLevel
                            ? 'bg-[var(--lg-tile)] text-[var(--lg-titanium)]'
                            : gate.canUpgrade
                              ? 'bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]'
                              : 'bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]'
                        }`}
                      >
                        {gate.isMaxLevel
                          ? '已满级'
                          : gate.canUpgrade
                            ? '可立即升级'
                            : `缺 ${gate.missingKindCount} 项材料`}
                      </span>
                      {gate.consecutiveUpgradableLevels >= 2 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)] tabular-nums">
                          可连升 {gate.consecutiveUpgradableLevels} 级
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Readiness Progress */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--lg-titanium)] mb-1 tabular-nums">
                      <span>下一级材料齐备度</span>
                      <span className="font-semibold text-[var(--lg-ink)]">{gate.readinessPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--lg-tile)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          gate.canUpgrade || gate.isMaxLevel
                            ? 'bg-[var(--lg-jade)]'
                            : 'bg-[var(--lg-accent)]'
                        }`}
                        style={{ width: `${Math.min(100, gate.readinessPct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Material Checklist */}
                  {!gate.isMaxLevel && gate.materials.length > 0 && (
                    <div className="space-y-1.5">
                      {gate.materials.map((m) => (
                        <div
                          key={m.materialId}
                          className={`rounded-[12px] px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                            gateUpgrade.hasMaterialInventory && !m.sufficient
                              ? 'bg-[var(--lg-amber-wash)]/70'
                              : 'lg-tile'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {m.iconAssetbundleName && (
                              <img
                                src={assetUrl(`icons/material/${m.iconAssetbundleName}.png`)}
                                alt={m.materialName}
                                className="w-5 h-5 rounded object-contain shrink-0"
                              />
                            )}
                            <span className="truncate font-medium text-[var(--lg-ink)]">
                              {m.materialName}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span
                              className={`font-semibold ${
                                gateUpgrade.hasMaterialInventory
                                  ? m.sufficient
                                    ? 'text-[var(--lg-jade)]'
                                    : 'text-[var(--lg-ink)]'
                                  : 'text-[var(--lg-titanium)]'
                              }`}
                            >
                              {gateUpgrade.hasMaterialInventory
                                ? `${m.owned} / ${m.required}`
                                : `需 ${m.required}`}
                            </span>
                            {gateUpgrade.hasMaterialInventory && !m.sufficient && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--lg-surface)] text-[var(--lg-amber)]">
                                缺 {m.missing}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
