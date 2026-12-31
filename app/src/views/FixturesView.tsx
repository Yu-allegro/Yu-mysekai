import { useMemo, useState } from 'react';
import { CheckCircle2, DoorOpen, Hammer, PackageCheck } from 'lucide-react';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import {
  KpiTile,
  LoadMoreButton,
  ProgressHeroCard,
  FilterPills,
  SearchPillInput,
  SectionHeading,
  StatusPill,
  SwitchPill,
} from '../components/ui';
import { GateMaterialPlan } from '../components/GateMaterialPlan';
import { useApp } from '../context/AppContext';
import { assetUrl } from '../lib/platform';
import {
  getSearchText,
  LAYOUT_TYPE_CN,
  type FixtureOwnershipStatus,
  type MaterialRequirementCheck,
} from '../lib/progress';
import { useIsNarrow } from '../lib/useIsNarrow';

type FixtureSubTab = 'catalog' | 'craftable' | 'gates';
type CraftCategory = 'dolls' | 'all' | 'other';

const PAGE_SIZE = 60;

function MaterialRow({
  m,
  hasInventory,
  compact,
}: {
  m: MaterialRequirementCheck;
  hasInventory: boolean;
  compact?: boolean;
}) {
  const lacking = hasInventory && !m.sufficient;
  const imgSize = compact ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div
      className={`${
        compact ? 'rounded-xl px-2.5 py-1.5 text-[11px]' : 'rounded-xl px-3 py-2 text-xs'
      } flex items-center justify-between gap-2 ${
        lacking
          ? compact
            ? 'bg-[var(--lg-amber-wash)] text-[var(--lg-ink)]'
            : 'bg-[var(--lg-amber-wash)]/70'
          : 'lg-tile text-[var(--lg-ink)]'
      }`}
    >
      <div className={`flex items-center ${compact ? 'gap-1.5' : 'gap-2'} min-w-0`}>
        {m.iconAssetbundleName && (
          <img
            src={assetUrl(`icons/material/${m.iconAssetbundleName}.png`)}
            alt={m.materialName}
            className={`${imgSize} rounded object-contain shrink-0`}
          />
        )}
        <span className="truncate font-medium text-[var(--lg-ink)]">{m.materialName}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0 tabular-nums">
        <span
          className={`font-semibold ${
            hasInventory
              ? m.sufficient
                ? 'text-[var(--lg-jade)]'
                : compact
                  ? 'text-[var(--lg-amber)]'
                  : 'text-[var(--lg-ink)]'
              : 'text-[var(--lg-titanium)]'
          }`}
        >
          {hasInventory ? `${m.owned} / ${m.required}` : `需 ${m.required}`}
        </span>
        {!compact && lacking && (
          <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--lg-surface)] text-[var(--lg-amber)]">
            缺 {m.missing}
          </span>
        )}
      </div>
    </div>
  );
}

export function FixturesView() {
  const { region, progress, catalog, setNavTab, showGatePlan } = useApp();
  const isNarrow = useIsNarrow();

  const [subTab, selectTab] = useState<FixtureSubTab>(showGatePlan ? 'gates' : 'catalog');
  const [openOnEntry, setOpenOnEntry] = useState(showGatePlan);
  const setSubTab = (tab: FixtureSubTab) => {
    setOpenOnEntry(false);
    selectTab(tab);
  };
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

  const updateQuery = (next: string) => {
    setQuery(next);
    setLimit(PAGE_SIZE);
  };

  const allCraftable = useMemo(() => {
    if (!progress) return [];
    return progress.blueprintFixtures
      .filter((item) => item.canCraftWithMaterials)
      .sort((a, b) => {
        const aUncrafted = a.status === 'blueprint_only' ? 1 : 0;
        const bUncrafted = b.status === 'blueprint_only' ? 1 : 0;
        return (
          bUncrafted - aUncrafted ||
          b.unreadTalkCount - a.unreadTalkCount ||
          b.maxCraftableCount - a.maxCraftableCount ||
          a.fixtureId - b.fixtureId
        );
      });
  }, [progress]);

  const activeList = useMemo(() => {
    if (!progress || subTab === 'gates') return [];
    const q = query.trim().toLowerCase();
    const items = subTab === 'craftable' ? allCraftable : progress.blueprintFixtures;
    return items.filter((item) => {
      if (onlyWithUnreadTalk && item.unreadTalkCount === 0) return false;
      if (subTab === 'craftable') {
        if (craftCategory === 'dolls' && !item.isDoll) return false;
        if (craftCategory === 'other' && item.isDoll) return false;
        if (onlyUncraftedCraftable && item.status !== 'blueprint_only') return false;
      } else {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (mainGenreId !== 'all' && String(item.mainGenreId) !== mainGenreId) return false;
        if (subGenreId !== 'all' && String(item.subGenreId) !== subGenreId) return false;
        if (onlyDolls && !item.isDoll) return false;
        if (onlyCraftable && !item.canCraftWithMaterials) return false;
      }
      return !q || getSearchText(item).includes(q);
    });
  }, [
    progress,
    subTab,
    allCraftable,
    onlyWithUnreadTalk,
    craftCategory,
    onlyUncraftedCraftable,
    statusFilter,
    mainGenreId,
    subGenreId,
    onlyDolls,
    onlyCraftable,
    query,
  ]);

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
  const visibleCount = Math.min(limit, activeList.length);
  const { gateUpgrade } = progress;

  const sectionHeading =
    subTab === 'catalog'
      ? ['蓝图与家具目录', `共 ${activeList.length} 件`]
      : subTab === 'craftable'
        ? ['材料齐全可做清单', `共 ${activeList.length} 件`]
        : ['烤森大门升级检查', `共 ${gateUpgrade.gates.length} 座大门`];

  return (
    <div data-fixture-scroll className="h-full overflow-y-auto px-4 sm:px-6 safe-scroll-view">
      <div className="max-w-7xl mx-auto space-y-5">
        <ProgressHeroCard
          label="蓝图持有率"
          badgeText={`已持有 ${bpPct}%`}
          value={progress.ownedBlueprintCount}
          totalLabel={`/ ${progress.totalBlueprintCount} 种`}
          pct={bpPct}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
            <KpiTile
              label="材料齐全玩偶"
              badge={
                progress.craftableUncraftedDollCount > 0
                  ? `未做 ${progress.craftableUncraftedDollCount}`
                  : null
              }
              value={progress.hasMaterialInventory ? progress.craftableDollCount : '—'}
              hint={
                progress.hasMaterialInventory
                  ? `全部可做家具共 ${progress.craftableOwnedBlueprintCount} 件`
                  : '同步材料库存后自动对比'
              }
              onClick={() => {
                setSubTab('craftable');
                setCraftCategory('dolls');
                setLimit(PAGE_SIZE);
              }}
            />
            <KpiTile
              label="大门升级"
              badge={gateUpgrade.plan.status !== 'incomplete' && gateUpgrade.upgradableCount > 0 ? '可立即升级' : null}
              value={
                gateUpgrade.plan.status === 'maxed' ? '全部满级'
                  : gateUpgrade.plan.status === 'incomplete' ? '—'
                  : gateUpgrade.hasUserGateState
                  ? `${gateUpgrade.upgradableCount} 座可升`
                  : '—'
              }
              hint={`共 ${gateUpgrade.gates.length} 座大门 · ${
                gateUpgrade.plan.status === 'maxed' ? '所有大门已升至最高级'
                  : gateUpgrade.plan.status === 'incomplete' ? '点此查看缺少的资料'
                  : !gateUpgrade.hasUserGateState || !gateUpgrade.hasMaterialInventory
                  ? '同步大门与材料后自动检查'
                  : gateUpgrade.upgradableCount > 0
                    ? '点此查看可升级大门与材料'
                    : '暂未凑齐下一级材料'
              }`}
              onClick={() => setSubTab('gates')}
            />
            <KpiTile
              label="已制作家具种类"
              value={progress.craftedFixtureKindCount}
              hint="当前背包中已制作好的家具"
            />
            <KpiTile
              label="当前已摆放种类"
              value={progress.placedFixtureKindCount}
              hint="已在房间或庭院中摆出的家具"
            />
          </div>
        </ProgressHeroCard>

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
                <FilterPills
                  aria-label="家具持有状态筛选"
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

                <SwitchPill
                  checked={onlyDolls}
                  onChange={(checked) => {
                    setOnlyDolls(checked);
                    setLimit(PAGE_SIZE);
                  }}
                  label="仅看玩偶"
                />

                {progress.hasMaterialInventory && (
                  <SwitchPill
                    checked={onlyCraftable}
                    onChange={(checked) => {
                      setOnlyCraftable(checked);
                      setLimit(PAGE_SIZE);
                    }}
                    label="材料齐全可做"
                  />
                )}

                <SwitchPill
                  checked={onlyWithUnreadTalk}
                  onChange={(checked) => {
                    setOnlyWithUnreadTalk(checked);
                    setLimit(PAGE_SIZE);
                  }}
                  label="含未读对话"
                />

                <SearchPillInput
                  value={query}
                  onChange={updateQuery}
                  placeholder={region === 'jp' ? '搜索家具或材料（支持中日文）…' : '搜索家具名称或所需材料…'}
                />
              </div>
            </div>
          )}

          {subTab === 'craftable' && (
            <div className="space-y-2.5">
              <div className="max-w-full">
                <FilterPills
                  aria-label="可做家具分类筛选"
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
                <SwitchPill
                  checked={onlyUncraftedCraftable}
                  onChange={(checked) => {
                    setOnlyUncraftedCraftable(checked);
                    setLimit(PAGE_SIZE);
                  }}
                  label="仅看尚未制作"
                />

                <SwitchPill
                  checked={onlyWithUnreadTalk}
                  onChange={(checked) => {
                    setOnlyWithUnreadTalk(checked);
                    setLimit(PAGE_SIZE);
                  }}
                  label="含未读对话"
                />

                <SearchPillInput
                  value={query}
                  onChange={updateQuery}
                  placeholder={region === 'jp' ? '搜索家具或材料（支持中日文）…' : '搜索可做家具名称或材料…'}
                />
              </div>
            </div>
          )}
        </div>

        <SectionHeading title={sectionHeading[0]} subtitle={sectionHeading[1]} />

        {subTab !== 'gates' && (
          <>
            {subTab === 'craftable' && !progress.hasMaterialInventory ? (
              <div className="lg-card rounded-3xl p-8 text-center space-y-2">
                <div className="text-sm font-semibold text-[var(--lg-ink)]">尚未同步材料库存</div>
                <p className="text-xs text-[var(--lg-titanium)] max-w-md mx-auto leading-relaxed">
                  请先在「同步与更新」页同步最新游戏数据，工具会自动比对您已拥有的蓝图与背包原材料，筛选出可直接制作的新家具与玩偶。
                </p>
                <button
                  type="button"
                  onClick={() => setNavTab('sync')}
                  className="lg-btn-primary lg-interactive h-10 px-5 rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  前往同步
                </button>
              </div>
            ) : activeList.length === 0 ? (
              <div className="lg-card rounded-3xl p-10 text-center text-sm text-[var(--lg-titanium)]">
                {subTab === 'craftable'
                  ? '当前筛选条件下没有原材料齐全的已有蓝图家具'
                  : '没有匹配的家具蓝图'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {activeList.slice(0, visibleCount).map((item, idx) => (
                  <div
                    key={`${item.blueprintId}-${item.fixtureId}`}
                    className={`lg-card rounded-3xl p-4 flex flex-col gap-2.5${idx >= 12 ? ' lg-cv-card' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-base leading-snug text-[var(--lg-ink)]">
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
                          <MaterialRow
                            key={m.materialId}
                            m={m}
                            hasInventory={progress.hasMaterialInventory}
                            compact
                          />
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

            <LoadMoreButton
              id="fixturesLoadMoreBtn"
              visibleCount={visibleCount}
              totalCount={activeList.length}
              onClick={() => setLimit((n) => n + PAGE_SIZE)}
            />
          </>
        )}

        {subTab === 'gates' && (
          <div className="space-y-4">
            <GateMaterialPlan plan={gateUpgrade.plan} initialOpen={openOnEntry} />
            {gateUpgrade.upgradableCount > 0 && (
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
                <p className="text-xs text-[var(--lg-titanium)]">按当前背包单独判断，升级一座会消耗共用材料。</p>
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
                        <h3 className="font-semibold text-base text-[var(--lg-ink)]">
                          {gate.gateName}
                        </h3>
                        {gate.isSettingAtHomeSite && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]">
                            当前安放
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--lg-titanium)] mt-0.5 flex flex-wrap items-center gap-2 tabular-nums">
                        <span>{gate.unitName}</span>
                        <span>·</span>
                        <span>
                          {gate.currentLevel == null ? '等级未同步'
                            : !gate.maxLevel || gate.currentLevel > gate.maxLevel ? '等级资料不全'
                            : gate.isMaxLevel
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
                          gate.isMaxLevel || gateUpgrade.plan.status === 'unsynced'
                            ? 'bg-[var(--lg-tile)] text-[var(--lg-titanium)]'
                            : gate.canUpgrade
                              ? 'bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]'
                              : 'bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]'
                        }`}
                      >
                        {gate.isMaxLevel
                          ? '已满级'
                          : gateUpgrade.plan.status === 'unsynced' ? '未同步'
                          : !gate.materials.length || !gateUpgrade.hasMaterialInventory ? '资料待更新'
                          : gate.canUpgrade
                            ? '可立即升级'
                            : `缺 ${gate.missingKindCount} 项材料`}
                      </span>
                      {gate.consecutiveUpgradableLevels >= 2 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)] tabular-nums">
                          可连升 {gate.consecutiveUpgradableLevels} 级
                        </span>
                      )}
                    </div>
                  </div>

                  {!gate.isMaxLevel && gate.materials.length > 0 && gateUpgrade.hasMaterialInventory && <div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--lg-titanium)] mb-1 tabular-nums">
                      <span>下一级材料齐备度</span>
                      <span className="font-semibold text-[var(--lg-ink)]">{gate.readinessPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--lg-tile)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${
                          gate.canUpgrade || gate.isMaxLevel
                            ? 'bg-[var(--lg-jade)]'
                            : 'bg-[var(--lg-accent)]'
                        }`}
                        style={{ width: `${Math.min(100, gate.readinessPct)}%` }}
                      />
                    </div>
                  </div>}

                  {!gate.isMaxLevel && gate.materials.length > 0 && (
                    <div className="space-y-1.5">
                      {gate.materials.map((m) => (
                        <MaterialRow
                          key={m.materialId}
                          m={m}
                          hasInventory={gateUpgrade.hasMaterialInventory}
                        />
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
