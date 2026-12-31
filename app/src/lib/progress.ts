import { buildGatePlan, validRecipe, type GatePlan } from './gatePlan';
import type {
  CatalogData,
  CatalogFixture,
  MasterData,
  MasterGate,
  MasterGateLevel,
  ServerRegion,
  MasterGateMaterialGroup,
  MasterMaterial,
  MySekaiResources,
  MySekaiState,
} from '../types/mysekai';

export type FixtureOwnershipStatus = 'placed' | 'crafted' | 'blueprint_only' | 'missing';
export type TalkGroupStatus = 'read' | 'unlocked_unread' | 'locked';

export const MIKU_CHARACTER_ID = 21;

export const SEKAI_SHORT_LABELS: Record<string, string> = {
  light_sound: '教室世界',
  idol: '舞台世界',
  street: '街头世界',
  theme_park: '奇幻乐园',
  school_refusal: '无人世界',
};

export const DEFAULT_GATE_NAMES: Record<number, { unit: string; name: string }> = {
  1: { unit: 'light_sound', name: '连接教室「世界」的大门' },
  2: { unit: 'idol', name: '连接舞台「世界」的大门' },
  3: { unit: 'street', name: '连接街头「世界」的大门' },
  4: { unit: 'theme_park', name: '连接奇幻乐园「世界」的大门' },
  5: { unit: 'school_refusal', name: '连接无人「世界」的大门' },
};

export function formatCharacterUnitDisplayName(
  baseName: string,
  characterId: number,
  unit: string,
): { displayName: string; sekaiLabel?: string } {
  const sekaiLabel = characterId === MIKU_CHARACTER_ID ? SEKAI_SHORT_LABELS[unit] : undefined;
  return sekaiLabel ? { displayName: `${baseName}（${sekaiLabel}）`, sekaiLabel } : { displayName: baseName };
}

export interface CharacterBadgeInfo {
  id: number;
  characterUnitId: number;
  name: string;
  baseName: string;
  baseNameJp?: string;
  unit: string;
  sekaiUnit: string;
  sekaiLabel?: string;
  colorCode: string;
}

export function matchesCharacterFilter(
  characters: CharacterBadgeInfo[],
  filterValue: string,
): boolean {
  if (!filterValue || filterValue === 'all') return true;
  if (filterValue.startsWith('unit:')) {
    const unitId = Number(filterValue.slice(5));
    return Number.isFinite(unitId) && characters.some((c) => c.characterUnitId === unitId);
  }
  return characters.some((c) => c.baseName === filterValue || c.name === filterValue);
}

export interface MaterialRequirementCheck {
  materialId: number;
  materialName: string;
  materialNameJp?: string;
  iconAssetbundleName?: string;
  required: number;
  owned: number;
  missing: number;
  sufficient: boolean;
}

export type BlueprintMaterialRequirement = MaterialRequirementCheck;
export type GateMaterialCheck = MaterialRequirementCheck;

export interface EnrichedTalkGroup {
  id: number;
  hasHiddenTalks: boolean;
  status: TalkGroupStatus;
  characters: CharacterBadgeInfo[];
  fixtures: Array<{
    id: number;
    nameJp?: string;
    name: string;
    status: FixtureOwnershipStatus;
    craftedQty: number;
  }>;
  talkCount: number;
}

export interface EnrichedBlueprintFixture {
  blueprintId: number | null;
  fixtureId: number;
  fixtureName: string;
  fixtureNameJp?: string;
  nameJp?: string;
  status: FixtureOwnershipStatus;
  craftedQty: number;
  isPlaced: boolean;
  blueprintOwned: boolean;
  isEnableSketch: boolean;
  isObtainedByConvert: boolean;
  mainGenreId: number;
  mainGenreName: string;
  subGenreId: number;
  subGenreName: string;
  layoutType: string;
  isDoll: boolean;
  materials: BlueprintMaterialRequirement[];
  hasMaterialCost: boolean;
  canCraftWithMaterials: boolean;
  maxCraftableCount: number;
  missingMaterialCount: number;
  unreadTalkCount: number;
  unlockedUnreadTalkCount: number;
  totalTalkCount: number;
}

export interface CharacterProgressItem {
  id: number;
  name: string;
  unit: string;
  colorCode: string;
  total: number;
  read: number;
  unlockedUnread: number;
  locked: number;
  pct: number;
}

export interface MikuWorldProgressItem {
  characterUnitId: number;
  unit: string;
  sekaiLabel: string;
  unitName: string;
  displayName: string;
  colorCode: string;
  total: number;
  read: number;
  unlockedUnread: number;
  locked: number;
  pct: number;
}

export interface UnitProgressItem {
  unit: string;
  unitName: string;
  total: number;
  read: number;
  unlockedUnread: number;
  pct: number;
  characters: CharacterProgressItem[];
}

export interface FixtureRecommendation {
  fixtureId: number;
  fixtureName: string;
  fixtureNameJp?: string;
  status: FixtureOwnershipStatus;
  craftedQty: number;
  blueprintOwned: boolean;
  layoutType: string;
  unlockedUnreadCount: number;
  totalUnreadCount: number;
  characters: CharacterBadgeInfo[];
  talkGroups: EnrichedTalkGroup[];
}

export interface GateUpgradeItem {
  gateId: number;
  unit: string;
  unitName: string;
  gateName: string;
  currentLevel: number | null;
  maxLevel: number;
  nextLevel: number | null;
  isMaxLevel: boolean;
  isSettingAtHomeSite: boolean;
  visitCount: number;
  lastRefreshedAt?: number;
  canUpgrade: boolean;
  consecutiveUpgradableLevels: number;
  readinessPct: number;
  missingKindCount: number;
  missingTotalQty: number;
  materials: GateMaterialCheck[];
}

export interface GateUpgradeSummary {
  plan: GatePlan;
  hasUserGateState: boolean;
  hasMaterialInventory: boolean;
  upgradableCount: number;
  gates: GateUpgradeItem[];
}

export interface DetectedVisitorCharacter {
  characterUnitId: number;
  characterId: number;
  name: string;
  baseName: string;
  unit: string;
  sekaiLabel?: string;
  colorCode: string;
  isReservation: boolean;
  visitCount: number;
}

export interface DetectedVisitInfo {
  hasLiveVisitData: boolean;
  gateId: number | null;
  gateName: string | null;
  gateLevel: number | null;
  lastRefreshedAt: number | null;
  visitors: DetectedVisitorCharacter[];
  activeHomeGateId: number | null;
  activeHomeGateName: string | null;
  activeHomeGateLevel: number | null;
  activeHomeGateLastRefreshedAt: number | null;
  activeHomeGatePossibleUnitIds: number[];
}

export interface ProgressSnapshot {
  ownedBlueprintCount: number;
  totalBlueprintCount: number;
  craftedFixtureKindCount: number;
  placedFixtureKindCount: number;
  hasMaterialInventory: boolean;
  craftableOwnedBlueprintCount: number;
  craftableUncraftedBlueprintCount: number;
  craftableDollCount: number;
  craftableUncraftedDollCount: number;
  totalTalkGroups: number;
  readTalkGroups: number;
  unlockedUnreadTalkGroups: number;
  lockedTalkGroups: number;
  hasTalkState: boolean;
  talkGroups: EnrichedTalkGroup[];
  blueprintFixtures: EnrichedBlueprintFixture[];
  characterProgress: CharacterProgressItem[];
  mikuWorldProgress: MikuWorldProgressItem[];
  unitProgress: UnitProgressItem[];
  recommendations: FixtureRecommendation[];
  gateUpgrade: GateUpgradeSummary;
  detectedVisit: DetectedVisitInfo;
}

export const UNIT_DISPLAY_ORDER = [
  'light_sound',
  'idol',
  'street',
  'theme_park',
  'school_refusal',
  'piapro',
];

export const STATUS_LABELS: Record<FixtureOwnershipStatus, string> = {
  placed: '已摆放',
  crafted: '已制作未摆',
  blueprint_only: '仅持有蓝图',
  missing: '未持有',
};

export const LAYOUT_TYPE_CN: Record<string, string> = {
  floor: '地面摆放',
  wall: '墙面悬挂',
  wall_appearance: '墙纸外观',
  floor_appearance: '地板外观',
  rug: '地毯铺设',
  road: '道路铺设',
};

function pctOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function bumpTalkStat(
  stat: { total: number; read: number; unlockedUnread: number; locked: number } | undefined,
  status: TalkGroupStatus,
) {
  if (!stat) return;
  stat.total++;
  if (status === 'read') stat.read++;
  else if (status === 'unlocked_unread') stat.unlockedUnread++;
  else stat.locked++;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

export function unwrapResources(state: MySekaiState | null | undefined): MySekaiResources {
  if (!isPlainObject(state)) return {};
  return (isPlainObject(state.updatedResources) ? state.updatedResources : state) as MySekaiResources;
}

export function extractStateSets(state: MySekaiState | null) {
  const src = unwrapResources(state);

  const ownedBlueprints = new Set<number>();
  if (Array.isArray(src.userMysekaiBlueprints)) {
    for (const b of src.userMysekaiBlueprints) {
      const id = b?.mysekaiBlueprintId ?? b?.id;
      if (id != null) ownedBlueprints.add(Number(id));
    }
  }

  const craftedQtyByFixture = new Map<number, number>();
  if (Array.isArray(src.userMysekaiFixtures)) {
    for (const f of src.userMysekaiFixtures) {
      const id = f?.mysekaiFixtureId ?? f?.id;
      if (id == null) continue;
      const qty = typeof f.quantity === 'number' && Number.isFinite(f.quantity) ? f.quantity : 1;
      const fid = Number(id);
      craftedQtyByFixture.set(fid, (craftedQtyByFixture.get(fid) || 0) + Math.max(0, qty));
    }
  }

  const placedFixtures = new Set<number>();
  if (Array.isArray(src.userMysekaiSiteHousingLayouts)) {
    for (const siteLayout of src.userMysekaiSiteHousingLayouts) {
      if (!Array.isArray(siteLayout?.mysekaiSiteHousingLayouts)) continue;
      for (const layer of siteLayout.mysekaiSiteHousingLayouts) {
        if (!Array.isArray(layer?.mysekaiFixtures)) continue;
        for (const item of layer.mysekaiFixtures) {
          if (item?.mysekaiFixtureId != null) placedFixtures.add(Number(item.mysekaiFixtureId));
        }
      }
    }
  }

  const talkReadMap = new Map<number, boolean>();
  if (Array.isArray(src.userMysekaiCharacterTalks)) {
    for (const t of src.userMysekaiCharacterTalks) {
      if (Array.isArray(t)) {
        talkReadMap.set(Number(t[0]), Boolean(t[1]));
      } else if (t && (t.mysekaiCharacterTalkId != null || t.id != null)) {
        talkReadMap.set(Number(t.mysekaiCharacterTalkId ?? t.id), Boolean(t.isRead ?? t.isDisplayed ?? true));
      }
    }
  }

  const hasMaterialInventory = Array.isArray(src.userMysekaiMaterials);
  const materialQtyById = new Map<number, number>();
  if (hasMaterialInventory) {
    for (const m of src.userMysekaiMaterials!) {
      const id = m?.mysekaiMaterialId ?? m?.id;
      if (id == null) continue;
      const qty = typeof m.quantity === 'number' && Number.isFinite(m.quantity) ? m.quantity : 0;
      const mid = Number(id);
      materialQtyById.set(mid, (materialQtyById.get(mid) || 0) + Math.max(0, qty));
    }
  }

  return {
    ownedBlueprints,
    craftedQtyByFixture,
    placedFixtures,
    talkReadMap,
    hasMaterialInventory,
    materialQtyById,
  };
}

export function resolveFixtureStatus(
  fixtureId: number,
  blueprintId: number | null,
  ownedBlueprints: Set<number>,
  craftedQtyByFixture: Map<number, number>,
  placedFixtures: Set<number>,
): FixtureOwnershipStatus {
  if (placedFixtures.has(fixtureId)) return 'placed';
  if ((craftedQtyByFixture.get(fixtureId) || 0) > 0) return 'crafted';
  if (blueprintId != null && ownedBlueprints.has(blueprintId)) return 'blueprint_only';
  return 'missing';
}

export interface MasterIndex {
  materialMetaById: Map<number, MasterMaterial>;
  costsByBlueprintId: Map<number, NonNullable<MasterData['mysekaiBlueprintMysekaiMaterialCosts']>>;
  sortedGates: MasterGate[];
  maxLevelByGateId: Map<number, number>;
  levelRowByGateAndLevel: Map<number, Map<number, MasterGateLevel>>;
  matGroupById: Map<number, MasterGateMaterialGroup[]>;
  gateNameById: Map<number, string>;
}

const masterIndexCache = new WeakMap<MasterData, MasterIndex>();

function buildMasterIndex(master: MasterData | null | undefined): MasterIndex {
  const materialMetaById = new Map<number, MasterMaterial>();
  for (const m of master?.mysekaiMaterials || []) materialMetaById.set(m.id, m);

  const costsByBlueprintId = new Map<number, NonNullable<MasterData['mysekaiBlueprintMysekaiMaterialCosts']>>();
  for (const c of master?.mysekaiBlueprintMysekaiMaterialCosts || []) {
    let list = costsByBlueprintId.get(c.mysekaiBlueprintId);
    if (!list) costsByBlueprintId.set(c.mysekaiBlueprintId, (list = []));
    list.push(c);
  }
  for (const list of costsByBlueprintId.values()) {
    list.sort((a, b) => (a.seq ?? a.id) - (b.seq ?? b.id));
  }

  const maxLevelByGateId = new Map<number, number>();
  const levelRowByGateAndLevel = new Map<number, Map<number, MasterGateLevel>>();
  for (const lv of master?.mysekaiGateLevels || []) {
    if (!Number.isSafeInteger(lv?.level) || lv.level <= 0) continue;
    const prevMax = maxLevelByGateId.get(lv.mysekaiGateId) || 0;
    if (lv.level > prevMax) maxLevelByGateId.set(lv.mysekaiGateId, lv.level);
    let byLevel = levelRowByGateAndLevel.get(lv.mysekaiGateId);
    if (!byLevel) levelRowByGateAndLevel.set(lv.mysekaiGateId, (byLevel = new Map()));
    if (!byLevel.has(lv.level)) byLevel.set(lv.level, lv);
  }

  const matGroupById = new Map<number, MasterGateMaterialGroup[]>();
  for (const row of master?.mysekaiGateMaterialGroups || []) {
    let list = matGroupById.get(row.groupId);
    if (!list) matGroupById.set(row.groupId, (list = []));
    list.push(row);
  }

  const sortedGates = [...(master?.mysekaiGates || [])].sort((a, b) => a.id - b.id);
  const gateNameById = new Map<number, string>();
  for (const [idStr, info] of Object.entries(DEFAULT_GATE_NAMES)) {
    gateNameById.set(Number(idStr), info.name);
  }
  for (const g of sortedGates) gateNameById.set(g.id, g.name);

  return {
    materialMetaById,
    costsByBlueprintId,
    sortedGates,
    maxLevelByGateId,
    levelRowByGateAndLevel,
    matGroupById,
    gateNameById,
  };
}

const EMPTY_MASTER_INDEX = buildMasterIndex(null);

function getMasterIndex(master: MasterData | null | undefined): MasterIndex {
  if (!isPlainObject(master)) return EMPTY_MASTER_INDEX;
  let idx = masterIndexCache.get(master);
  if (!idx) {
    idx = buildMasterIndex(master);
    masterIndexCache.set(master, idx);
  }
  return idx;
}

function buildMaterialChecks(
  rows: ReadonlyArray<{ mysekaiMaterialId: number; quantity: number }>,
  materialMetaById: Map<number, MasterMaterial>,
  materialQtyById: Map<number, number>,
): MaterialRequirementCheck[] {
  const agg = new Map<number, number>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const qty = typeof row.quantity === 'number' && Number.isFinite(row.quantity) ? Math.max(0, row.quantity) : 0;
    agg.set(row.mysekaiMaterialId, (agg.get(row.mysekaiMaterialId) || 0) + qty);
  }
  const out: MaterialRequirementCheck[] = [];
  for (const [materialId, required] of agg.entries()) {
    const meta = materialMetaById.get(materialId);
    const owned = materialQtyById.get(materialId) || 0;
    out.push({
      materialId,
      materialNameJp: meta?.nameJp,
      materialName: meta?.name || '未知材料',
      iconAssetbundleName: meta?.iconAssetbundleName,
      required,
      owned,
      missing: owned >= required ? 0 : required - owned,
      sufficient: owned >= required,
    });
  }
  return out;
}

export function computeGateUpgradeSummary(
  master: MasterData | null | undefined,
  state: MySekaiState | null,
  unitNamesMap: Record<string, string>,
  preExtracted?: { hasMaterialInventory: boolean; materialQtyById: Map<number, number> },
  region: ServerRegion = 'cn',
): GateUpgradeSummary {
  const src = unwrapResources(state);
  const inventory = preExtracted ?? extractStateSets(state);
  const { materialQtyById } = inventory;
  const hasMaterialInventory = inventory.hasMaterialInventory && Array.isArray(src.userMysekaiMaterials) && src.userMysekaiMaterials.every(
    m => isPlainObject(m) && Number.isSafeInteger(m.mysekaiMaterialId ?? m.id) &&
      typeof m.quantity === 'number' && Number.isSafeInteger(m.quantity) && m.quantity >= 0,
  );
  const mIdx = getMasterIndex(master);
  const userGates = Array.isArray(src.userMysekaiGates) ? src.userMysekaiGates : [];
  const hasUserGateState = userGates.length > 0;
  const userGateById = new Map<number, (typeof userGates)[number]>();
  const duplicateGateIds = new Set<number>();
  for (const g of userGates) {
    if (!isPlainObject(g) || !Number.isSafeInteger(g.mysekaiGateId)) continue;
    const id = g.mysekaiGateId as number;
    if (userGateById.has(id)) duplicateGateIds.add(id);
    else userGateById.set(id, g as (typeof userGates)[number]);
  }

  let upgradableCount = 0;
  const gates: GateUpgradeItem[] = mIdx.sortedGates.filter((gate) => {
    if (gate.mysekaiGateType === 'shuffle') return false;
    if (gate.id === 6 && gate.unit === 'none' && !mIdx.maxLevelByGateId.has(gate.id)) return false;
    return true;
  }).map((gate) => {
    const userGate = duplicateGateIds.has(gate.id) ? undefined : userGateById.get(gate.id);
    const level = userGate?.mysekaiGateLevel;
    const currentLevel = level != null && Number.isSafeInteger(level) && level >= 0 ? level : null;
    const maxLevel = mIdx.maxLevelByGateId.get(gate.id) || 0;
    const isMaxLevel = maxLevel > 0 && currentLevel === maxLevel;
    const nextLevel = currentLevel != null && currentLevel < maxLevel ? currentLevel + 1 : null;
    const levelMap = mIdx.levelRowByGateAndLevel.get(gate.id);
    const nextLevelRow = nextLevel != null ? levelMap?.get(nextLevel) : undefined;
    const rawMats = nextLevelRow ? mIdx.matGroupById.get(nextLevelRow.mysekaiGateMaterialGroupId) || [] : [];

    const materials = validRecipe(rawMats) ? buildMaterialChecks(rawMats, mIdx.materialMetaById, materialQtyById) : [];
    let totalReq = 0;
    let totalCovered = 0;
    let missingKindCount = 0;
    let missingTotalQty = 0;
    for (let i = 0; i < materials.length; i++) {
      const m = materials[i];
      totalReq += m.required;
      totalCovered += Math.min(m.owned, m.required);
      if (!m.sufficient) {
        missingKindCount++;
        missingTotalQty += m.missing;
      }
    }

    const canUpgrade =
      !isMaxLevel &&
      hasUserGateState &&
      hasMaterialInventory &&
      materials.length > 0 &&
      missingKindCount === 0;

    let consecutiveUpgradableLevels = 0;
    if (canUpgrade && nextLevel != null && levelMap) {
      const simQty = new Map(materialQtyById);
      for (let lv = nextLevel; lv <= maxLevel; lv++) {
        const row = levelMap.get(lv);
        const reqs = row ? mIdx.matGroupById.get(row.mysekaiGateMaterialGroupId) || [] : [];
        if (!validRecipe(reqs)) break;
        const aggReqs = new Map<number, number>();
        for (let i = 0; i < reqs.length; i++) {
          aggReqs.set(reqs[i].mysekaiMaterialId, (aggReqs.get(reqs[i].mysekaiMaterialId) || 0) + reqs[i].quantity);
        }
        let ok = true;
        for (const [mid, reqQty] of aggReqs.entries()) {
          if ((simQty.get(mid) || 0) < reqQty) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
        for (const [mid, reqQty] of aggReqs.entries()) {
          simQty.set(mid, (simQty.get(mid) || 0) - reqQty);
        }
        consecutiveUpgradableLevels++;
      }
    }

    const readinessPct = isMaxLevel
      ? 100
      : materials.length > 0 && hasMaterialInventory && totalReq > 0
        ? Math.round((totalCovered / totalReq) * 1000) / 10
        : 0;

    if (canUpgrade) upgradableCount++;

    return {
      gateId: gate.id,
      unit: gate.unit,
      unitName: unitNamesMap[gate.unit] || gate.unit,
      gateName: gate.name || DEFAULT_GATE_NAMES[gate.id]?.name || `大门 ${gate.id}`,
      currentLevel,
      maxLevel,
      nextLevel,
      isMaxLevel,
      isSettingAtHomeSite: Boolean(userGate?.isSettingAtHomeSite),
      visitCount: userGate?.visitCount ?? 0,
      lastRefreshedAt: userGate?.lastRefreshedAt,
      canUpgrade,
      consecutiveUpgradableLevels,
      readinessPct,
      missingKindCount,
      missingTotalQty,
      materials,
    };
  });

  return {
    plan: buildGatePlan(master ?? null, state, mIdx, gates, hasMaterialInventory ? materialQtyById : null, region),
    hasUserGateState,
    hasMaterialInventory,
    upgradableCount,
    gates,
  };
}

interface PreTalkGroup {
  id: number;
  hasHiddenTalks: boolean;
  talkIds: number[];
  fixtureIds: number[];
  characters: CharacterBadgeInfo[];
  uniqueCharIds: number[];
  mikuUnitIds: number[];
}

interface CatalogIndex {
  fixtureById: Map<number, CatalogFixture>;
  blueprintByFixtureId: Map<number, number>;
  charById: Map<number, NonNullable<CatalogData['characters']>[number]>;
  charUnitById: Map<number, NonNullable<CatalogData['characterUnits']>[number]>;
  mainGenreById: Map<number, string>;
  subGenreById: Map<number, string>;
  unitNamesMap: Record<string, string>;
  mikuUnitsOrdered: Array<{ id: number; unit: string; colorCode: string }>;
  preTalks: PreTalkGroup[];
}

const catalogIndexCache = new WeakMap<CatalogData, CatalogIndex>();

function getCatalogIndex(catalog: CatalogData): CatalogIndex {
  let idx = catalogIndexCache.get(catalog);
  if (idx) return idx;

  const fixtureById = new Map<number, CatalogFixture>();
  for (const f of catalog.fixtures || []) fixtureById.set(f.id, f);

  const blueprintByFixtureId = new Map<number, number>();
  for (const b of catalog.blueprints || []) {
    if (!blueprintByFixtureId.has(b.fixtureId)) blueprintByFixtureId.set(b.fixtureId, b.id);
  }

  const charById = new Map((catalog.characters || []).map((c) => [c.id, c]));
  const charUnitById = new Map((catalog.characterUnits || []).map((cu) => [cu.id, cu]));
  const mainGenreById = new Map((catalog.genres?.main || []).map((g) => [g.id, g.name]));
  const subGenreById = new Map((catalog.genres?.sub || []).map((g) => [g.id, g.name]));
  const unitNamesMap: Record<string, string> = {
    ...(catalog.unitNames || {}),
    piapro: catalog.unitNames?.piapro || '虚拟歌手',
  };

  const mikuUnitsMap = new Map<number, { id: number; unit: string; colorCode: string }>();
  for (const cu of catalog.characterUnits || []) {
    if (cu.gameCharacterId === MIKU_CHARACTER_ID && cu.unit !== 'piapro') {
      mikuUnitsMap.set(cu.id, { id: cu.id, unit: cu.unit, colorCode: cu.colorCode });
    }
  }
  for (const v of charById.get(MIKU_CHARACTER_ID)?.unitVariants || []) {
    if (v.unit !== 'piapro' && !mikuUnitsMap.has(v.id)) {
      mikuUnitsMap.set(v.id, { id: v.id, unit: v.unit, colorCode: v.colorCode });
    }
  }
  const mikuUnitsOrdered = [...mikuUnitsMap.values()].sort(
    (a, b) => UNIT_DISPLAY_ORDER.indexOf(a.unit) - UNIT_DISPLAY_ORDER.indexOf(b.unit),
  );

  const badgeByCharUnitId = new Map<number, CharacterBadgeInfo>();
  for (const cu of charUnitById.values()) {
    const ch = charById.get(cu.gameCharacterId);
    if (!ch) continue;
    const { displayName, sekaiLabel } = formatCharacterUnitDisplayName(ch.name, ch.id, cu.unit);
    badgeByCharUnitId.set(cu.id, {
      id: ch.id,
      characterUnitId: cu.id,
      name: displayName,
      baseName: ch.name,
      baseNameJp: ch.nameJp,
      unit: ch.id >= MIKU_CHARACTER_ID ? 'piapro' : cu.unit,
      sekaiUnit: cu.unit,
      sekaiLabel,
      colorCode: cu.colorCode || '#33ccbb',
    });
  }

  const preTalks: PreTalkGroup[] = (catalog.talkGroups || []).map((g) => {
    const seenCu = new Set<number>();
    const seenChar = new Set<number>();
    const characters: CharacterBadgeInfo[] = [];
    const uniqueCharIds: number[] = [];
    const mikuUnitIds: number[] = [];

    for (const cuid of g.characterUnitIds || []) {
      if (seenCu.has(cuid)) continue;
      seenCu.add(cuid);
      const badge = badgeByCharUnitId.get(cuid);
      if (!badge) continue;
      characters.push(badge);
      if (!seenChar.has(badge.id)) {
        seenChar.add(badge.id);
        uniqueCharIds.push(badge.id);
      }
      if (mikuUnitsMap.has(cuid)) mikuUnitIds.push(cuid);
    }

    return {
      id: g.id,
      hasHiddenTalks: Boolean(g.hasHiddenTalks),
      talkIds: g.talkIds || [],
      fixtureIds: g.fixtureIds || [],
      characters,
      uniqueCharIds,
      mikuUnitIds,
    };
  });

  idx = {
    fixtureById,
    blueprintByFixtureId,
    charById,
    charUnitById,
    mainGenreById,
    subGenreById,
    unitNamesMap,
    mikuUnitsOrdered,
    preTalks,
  };
  catalogIndexCache.set(catalog, idx);
  return idx;
}

const searchTextCache = new WeakMap<object, string>();

export function getSearchText(item: EnrichedTalkGroup | EnrichedBlueprintFixture | FixtureRecommendation): string {
  let cached = searchTextCache.get(item);
  if (cached !== undefined) return cached;
  if ('talkCount' in item) {
    cached = `${item.characters.map((c) => `${c.name} ${c.baseName} ${c.baseNameJp || ''} ${c.sekaiLabel || ''}`).join(' ')} ${item.fixtures.map((f) => [f.name, f.nameJp].join(' ')).join(' ')}`.toLowerCase();
  } else if ('materials' in item) {
    cached = `${item.fixtureName} ${item.fixtureNameJp || ''} ${item.nameJp || ''} ${item.materials.map((m) => [m.materialName, m.materialNameJp].join(' ')).join(' ')}`.toLowerCase();
  } else {
    cached = `${item.fixtureName} ${item.fixtureNameJp || ''} ${item.characters.map((c) => `${c.name} ${c.baseName} ${c.baseNameJp || ''} ${c.sekaiLabel || ''}`).join(' ')}`.toLowerCase();
  }
  searchTextCache.set(item, cached);
  return cached;
}

export function computeProgressSnapshot(
  catalog: CatalogData,
  state: MySekaiState | null,
  master?: MasterData | null,
  region: ServerRegion = 'cn',
): ProgressSnapshot {
  const sets = extractStateSets(state);
  const {
    ownedBlueprints,
    craftedQtyByFixture,
    placedFixtures,
    talkReadMap,
    hasMaterialInventory,
    materialQtyById,
  } = sets;

  const src = unwrapResources(state);
  const cIdx = getCatalogIndex(catalog);
  const mIdx = getMasterIndex(master);

  const fixtureStatusCache = new Map<number, FixtureOwnershipStatus>();
  const getStatusForFixture = (fixtureId: number): FixtureOwnershipStatus => {
    let st = fixtureStatusCache.get(fixtureId);
    if (st !== undefined) return st;
    const bpId = cIdx.blueprintByFixtureId.get(fixtureId) ?? null;
    st = resolveFixtureStatus(fixtureId, bpId, ownedBlueprints, craftedQtyByFixture, placedFixtures);
    fixtureStatusCache.set(fixtureId, st);
    return st;
  };

  let readTalkGroups = 0;
  let unlockedUnreadTalkGroups = 0;
  let lockedTalkGroups = 0;

  const unreadByFixture = new Map<number, EnrichedTalkGroup[]>();
  const unlockedUnreadCountByFixture = new Map<number, number>();
  const charStats = new Map<number, CharacterProgressItem>();

  for (const c of catalog.characters || []) {
    const firstVariant = c.unitVariants?.[0];
    const unit = c.id >= MIKU_CHARACTER_ID ? 'piapro' : firstVariant?.unit || 'piapro';
    charStats.set(c.id, {
      id: c.id,
      name: c.name,
      unit,
      colorCode: firstVariant?.colorCode || '#33ccbb',
      total: 0,
      read: 0,
      unlockedUnread: 0,
      locked: 0,
      pct: 0,
    });
  }

  const mikuBaseName = cIdx.charById.get(MIKU_CHARACTER_ID)?.name || '初音未来';
  const mikuWorldStats = new Map<number, MikuWorldProgressItem>();
  for (const mu of cIdx.mikuUnitsOrdered) {
    const sekaiLabel = SEKAI_SHORT_LABELS[mu.unit] || cIdx.unitNamesMap[mu.unit] || mu.unit;
    mikuWorldStats.set(mu.id, {
      characterUnitId: mu.id,
      unit: mu.unit,
      sekaiLabel,
      unitName: cIdx.unitNamesMap[mu.unit] || mu.unit,
      displayName: `${mikuBaseName}（${sekaiLabel}）`,
      colorCode: mu.colorCode || '#33ccbb',
      total: 0,
      read: 0,
      unlockedUnread: 0,
      locked: 0,
      pct: 0,
    });
  }

  const talkGroups: EnrichedTalkGroup[] = new Array(cIdx.preTalks.length);
  const totalTalkCountByFixture = new Map<number, number>();
  for (let i = 0; i < cIdx.preTalks.length; i++) {
    const g = cIdx.preTalks[i];
    const tids = g.talkIds;
    let known = false;
    let isRead = false;
    for (let j = 0; j < tids.length; j++) {
      const val = talkReadMap.get(tids[j]);
      if (val !== undefined) {
        known = true;
        if (val) {
          isRead = true;
          break;
        }
      }
    }
    const status: TalkGroupStatus = isRead ? 'read' : known ? 'unlocked_unread' : 'locked';

    if (status === 'read') readTalkGroups++;
    else if (status === 'unlocked_unread') unlockedUnreadTalkGroups++;
    else lockedTalkGroups++;

    const isUnlocked = status === 'unlocked_unread';
    for (let j = 0; j < g.uniqueCharIds.length; j++) {
      bumpTalkStat(charStats.get(g.uniqueCharIds[j]), status);
    }
    for (let j = 0; j < g.mikuUnitIds.length; j++) {
      bumpTalkStat(mikuWorldStats.get(g.mikuUnitIds[j]), status);
    }

    const fixtures = new Array<EnrichedTalkGroup['fixtures'][number]>(g.fixtureIds.length);
    for (let j = 0; j < g.fixtureIds.length; j++) {
      const fid = g.fixtureIds[j];
      totalTalkCountByFixture.set(fid, (totalTalkCountByFixture.get(fid) || 0) + 1);
      fixtures[j] = {
        id: fid,
        nameJp: cIdx.fixtureById.get(fid)?.nameJp,
        name: cIdx.fixtureById.get(fid)?.name || `家具 #${fid}`,
        status: getStatusForFixture(fid),
        craftedQty: craftedQtyByFixture.get(fid) || 0,
      };
    }

    const enriched: EnrichedTalkGroup = {
      id: g.id,
      hasHiddenTalks: g.hasHiddenTalks,
      status,
      characters: g.characters,
      fixtures,
      talkCount: tids.length,
    };
    talkGroups[i] = enriched;

    if (status !== 'read') {
      for (let j = 0; j < g.fixtureIds.length; j++) {
        const fid = g.fixtureIds[j];
        let list = unreadByFixture.get(fid);
        if (!list) unreadByFixture.set(fid, (list = []));
        list.push(enriched);
        if (isUnlocked) {
          unlockedUnreadCountByFixture.set(fid, (unlockedUnreadCountByFixture.get(fid) || 0) + 1);
        }
      }
    }
  }

  let ownedBlueprintCount = 0;
  let craftableOwnedBlueprintCount = 0;
  let craftableUncraftedBlueprintCount = 0;
  let craftableDollCount = 0;
  let craftableUncraftedDollCount = 0;

  const blueprints = catalog.blueprints || [];
  const blueprintFixtures: EnrichedBlueprintFixture[] = new Array(blueprints.length);
  for (let i = 0; i < blueprints.length; i++) {
    const b = blueprints[i];
    const fix = cIdx.fixtureById.get(b.fixtureId);
    const blueprintOwned = ownedBlueprints.has(b.id);
    if (blueprintOwned) ownedBlueprintCount++;

    const status = getStatusForFixture(b.fixtureId);
    const unreadList = unreadByFixture.get(b.fixtureId);
    const unreadTalkCount = unreadList ? unreadList.length : 0;
    const unlockedUnreadTalkCount = unlockedUnreadCountByFixture.get(b.fixtureId) || 0;
    const mainId = fix?.mysekaiFixtureMainGenreId ?? 0;
    const subId = fix?.mysekaiFixtureSubGenreId ?? 0;
    const isDoll = mainId === 29 || subId === 10;

    const rawCosts = mIdx.costsByBlueprintId.get(b.id);
    const materials = rawCosts
      ? buildMaterialChecks(rawCosts, mIdx.materialMetaById, materialQtyById)
      : [];
    let missingMaterialCount = 0;
    let minCraftable = Infinity;
    for (let j = 0; j < materials.length; j++) {
      const m = materials[j];
      if (!m.sufficient) {
        missingMaterialCount++;
      } else {
        const possible = Math.floor(m.owned / Math.max(1, m.required));
        if (possible < minCraftable) minCraftable = possible;
      }
    }

    const hasMaterialCost = materials.length > 0;
    const canCraftWithMaterials =
      blueprintOwned && hasMaterialInventory && hasMaterialCost && missingMaterialCount === 0;
    const maxCraftableCount = canCraftWithMaterials && minCraftable !== Infinity ? minCraftable : 0;

    if (canCraftWithMaterials) {
      craftableOwnedBlueprintCount++;
      if (status === 'blueprint_only') craftableUncraftedBlueprintCount++;
      if (isDoll) {
        craftableDollCount++;
        if (status === 'blueprint_only') craftableUncraftedDollCount++;
      }
    }

    blueprintFixtures[i] = {
      blueprintId: b.id,
      fixtureId: b.fixtureId,
      fixtureNameJp: b.fixtureNameJp,
      nameJp: fix?.nameJp,
      fixtureName: b.fixtureName || fix?.name || `家具 #${b.fixtureId}`,
      status,
      craftedQty: craftedQtyByFixture.get(b.fixtureId) || 0,
      isPlaced: placedFixtures.has(b.fixtureId),
      blueprintOwned,
      isEnableSketch: Boolean(b.isEnableSketch),
      isObtainedByConvert: Boolean(b.isObtainedByConvert),
      mainGenreId: mainId,
      mainGenreName: cIdx.mainGenreById.get(mainId) || '其他',
      subGenreId: subId,
      subGenreName: cIdx.subGenreById.get(subId) || '-',
      layoutType: fix?.mysekaiSettableLayoutType || '-',
      isDoll,
      materials,
      hasMaterialCost,
      canCraftWithMaterials,
      maxCraftableCount,
      missingMaterialCount,
      unreadTalkCount,
      unlockedUnreadTalkCount,
      totalTalkCount: totalTalkCountByFixture.get(b.fixtureId) || 0,
    };
  }

  const recommendations: FixtureRecommendation[] = [];
  for (const [fid, groups] of unreadByFixture.entries()) {
    const fix = cIdx.fixtureById.get(fid);
    const bpId = cIdx.blueprintByFixtureId.get(fid) ?? null;
    const charMap = new Map<number, CharacterBadgeInfo>();
    for (let i = 0; i < groups.length; i++) {
      const chars = groups[i].characters;
      for (let j = 0; j < chars.length; j++) {
        const ch = chars[j];
        if (!charMap.has(ch.characterUnitId)) charMap.set(ch.characterUnitId, ch);
      }
    }
    recommendations.push({
      fixtureId: fid,
      fixtureNameJp: fix?.nameJp,
      fixtureName: fix?.name || `家具 #${fid}`,
      status: getStatusForFixture(fid),
      craftedQty: craftedQtyByFixture.get(fid) || 0,
      blueprintOwned: bpId != null ? ownedBlueprints.has(bpId) : false,
      layoutType: fix?.mysekaiSettableLayoutType || '-',
      unlockedUnreadCount: unlockedUnreadCountByFixture.get(fid) || 0,
      totalUnreadCount: groups.length,
      characters: [...charMap.values()],
      talkGroups: groups,
    });
  }

  recommendations.sort((a, b) =>
    b.unlockedUnreadCount - a.unlockedUnreadCount ||
    b.totalUnreadCount - a.totalUnreadCount ||
    a.fixtureId - b.fixtureId,
  );

  const characterProgress: CharacterProgressItem[] = [];
  const charsByUnit = new Map<string, CharacterProgressItem[]>();
  for (const c of charStats.values()) {
    c.pct = pctOf(c.read, c.total);
    characterProgress.push(c);
    let list = charsByUnit.get(c.unit);
    if (!list) charsByUnit.set(c.unit, (list = []));
    list.push(c);
  }

  const mikuWorldProgress: MikuWorldProgressItem[] = [];
  for (const m of mikuWorldStats.values()) {
    m.pct = pctOf(m.read, m.total);
    mikuWorldProgress.push(m);
  }

  const unitProgress: UnitProgressItem[] = [];
  for (const unit of UNIT_DISPLAY_ORDER) {
    const chars = charsByUnit.get(unit);
    if (!chars || chars.length === 0) continue;
    let total = 0;
    let read = 0;
    let unlockedUnread = 0;
    for (let i = 0; i < chars.length; i++) {
      total += chars[i].total;
      read += chars[i].read;
      unlockedUnread += chars[i].unlockedUnread;
    }
    unitProgress.push({
      unit,
      unitName: cIdx.unitNamesMap[unit] || unit,
      total,
      read,
      unlockedUnread,
      pct: pctOf(read, total),
      characters: chars,
    });
  }

  const gateUpgrade = computeGateUpgradeSummary(master, state, cIdx.unitNamesMap, {
    hasMaterialInventory,
    materialQtyById,
  }, region);

  const rawVisit = (isPlainObject(state) ? state.userMysekaiGateCharacterVisit : undefined) ?? src.userMysekaiGateCharacterVisit;
  const visit = isPlainObject(rawVisit) ? (rawVisit as MySekaiState['userMysekaiGateCharacterVisit']) : undefined;
  const userGates = Array.isArray(src.userMysekaiGates) ? src.userMysekaiGates : [];
  const activeHomeGate = userGates.find((g) => g?.isSettingAtHomeSite) ?? visit?.userMysekaiGate ?? null;
  const activeHomeGateId = activeHomeGate?.mysekaiGateId ?? null;

  const seenVisitorUnitIds = new Set<number>();
  const visitors: DetectedVisitorCharacter[] = [];
  const visitChars = Array.isArray(visit?.userMysekaiGateCharacters) ? visit.userMysekaiGateCharacters : [];
  for (const entry of visitChars) {
    const cuid = entry?.mysekaiGameCharacterUnitGroupId;
    if (cuid == null || seenVisitorUnitIds.has(cuid)) continue;
    const cu = cIdx.charUnitById.get(cuid);
    if (!cu) continue;
    seenVisitorUnitIds.add(cuid);
    const ch = cIdx.charById.get(cu.gameCharacterId);
    const baseName = ch?.name || '未知角色';
    const { displayName, sekaiLabel } = formatCharacterUnitDisplayName(baseName, cu.gameCharacterId, cu.unit);
    visitors.push({
      characterUnitId: cu.id,
      characterId: cu.gameCharacterId,
      name: displayName,
      baseName,
      unit: cu.unit,
      sekaiLabel,
      colorCode: cu.colorCode || '#33ccbb',
      isReservation: Boolean(entry.isReservation),
      visitCount: entry.visitCount ?? 0,
    });
  }

  const activeHomeGatePossibleUnitIds: number[] = [];
  if (activeHomeGateId != null) {
    const seenPossible = new Set<number>();
    const gateChars = Array.isArray(src.userMysekaiGateCharacters) ? src.userMysekaiGateCharacters : [];
    for (const entry of gateChars) {
      if (entry?.mysekaiGateId !== activeHomeGateId) continue;
      const cuid = entry.mysekaiGameCharacterUnitGroupId;
      if (cuid == null || seenPossible.has(cuid) || !cIdx.charUnitById.has(cuid)) continue;
      seenPossible.add(cuid);
      activeHomeGatePossibleUnitIds.push(cuid);
    }
  }

  const visitGateId = visit?.userMysekaiGate?.mysekaiGateId ?? activeHomeGateId;
  const detectedVisit: DetectedVisitInfo = {
    hasLiveVisitData: Boolean(visit && visitors.length > 0),
    gateId: visitGateId,
    gateName: visitGateId != null ? mIdx.gateNameById.get(visitGateId) || `大门 ${visitGateId}` : null,
    gateLevel: visit?.userMysekaiGate?.mysekaiGateLevel ?? activeHomeGate?.mysekaiGateLevel ?? null,
    lastRefreshedAt: visit?.userMysekaiGate?.lastRefreshedAt ?? activeHomeGate?.lastRefreshedAt ?? null,
    visitors,
    activeHomeGateId,
    activeHomeGateName: activeHomeGateId != null ? mIdx.gateNameById.get(activeHomeGateId) || `大门 ${activeHomeGateId}` : null,
    activeHomeGateLevel: activeHomeGate?.mysekaiGateLevel ?? null,
    activeHomeGateLastRefreshedAt: activeHomeGate?.lastRefreshedAt ?? null,
    activeHomeGatePossibleUnitIds,
  };

  let craftedFixtureKindCount = 0;
  for (const q of craftedQtyByFixture.values()) if (q > 0) craftedFixtureKindCount++;

  return {
    ownedBlueprintCount,
    totalBlueprintCount: blueprints.length,
    craftedFixtureKindCount,
    placedFixtureKindCount: placedFixtures.size,
    hasMaterialInventory,
    craftableOwnedBlueprintCount,
    craftableUncraftedBlueprintCount,
    craftableDollCount,
    craftableUncraftedDollCount,
    totalTalkGroups: talkGroups.length,
    readTalkGroups,
    unlockedUnreadTalkGroups,
    lockedTalkGroups,
    hasTalkState: talkReadMap.size > 0,
    talkGroups,
    blueprintFixtures,
    characterProgress,
    mikuWorldProgress,
    unitProgress,
    recommendations,
    gateUpgrade,
    detectedVisit,
  };
}

export type VisitorFixtureScope = 'crafted' | 'craftable' | 'all';

export interface VisitorPlanStep {
  rank: number;
  fixtureId: number;
  fixtureName: string;
  status: FixtureOwnershipStatus;
  craftedQty: number;
  canCraftWithMaterials: boolean;
  layoutType: string;
  newTalkGroups: EnrichedTalkGroup[];
  newCount: number;
  multiCharTalkCount: number;
  cumulativeCoveredCount: number;
  characters: CharacterBadgeInfo[];
}

export interface VisitorPlacementPlan {
  selectedCharIds: number[];
  scope: VisitorFixtureScope;
  includeLocked: boolean;
  totalEligibleCount: number;
  alreadyCoveredTalks: EnrichedTalkGroup[];
  steps: VisitorPlanStep[];
  newlyCoveredCount: number;
  unmatchedTalks: EnrichedTalkGroup[];
  craftableExtraCount: number;
}

const OWNERSHIP_PRIORITY: Record<FixtureOwnershipStatus, number> = {
  placed: 3,
  crafted: 2,
  blueprint_only: 1,
  missing: 0,
};

function isFixtureInScope(status: FixtureOwnershipStatus, scope: VisitorFixtureScope): boolean {
  if (status === 'placed') return false;
  if (scope === 'crafted') return status === 'crafted';
  if (scope === 'craftable') return status === 'crafted' || status === 'blueprint_only';
  return true;
}

function popcount32(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

interface PlanIndex {
  talkCount: number;
  talkGroups: EnrichedTalkGroup[];
  tgLo: Uint32Array;
  tgHi: Uint32Array;
  tgFlags: Uint8Array; // bit0: unread, bit1: unlockedUnread, bit2: placed, bit3: bpOnly, bit4: multiChar
  unitBitMap: Map<number, number>;
  baseCharMasks: Map<number, [number, number]>;
  recByFixture: Map<number, FixtureRecommendation>;
  craftableByFixture: Set<number>;
}

const planIndexCache = new WeakMap<ProgressSnapshot, PlanIndex>();

function getPlanIndex(progress: ProgressSnapshot): PlanIndex {
  let idx = planIndexCache.get(progress);
  if (idx) return idx;

  const talkGroups = progress.talkGroups;
  const talkCount = talkGroups.length;
  const tgLo = new Uint32Array(talkCount);
  const tgHi = new Uint32Array(talkCount);
  const tgFlags = new Uint8Array(talkCount);
  const unitBitMap = new Map<number, number>();
  const unitsByBaseChar = new Map<number, Set<number>>();
  const baseCharMasks = new Map<number, [number, number]>();
  let nextBit = 0;

  const bitForUnit = (cuid: number, baseId: number): number => {
    let bit = unitBitMap.get(cuid);
    if (bit === undefined) {
      bit = nextBit++;
      unitBitMap.set(cuid, bit);
    }
    let uSet = unitsByBaseChar.get(baseId);
    if (!uSet) unitsByBaseChar.set(baseId, (uSet = new Set()));
    uSet.add(cuid);
    return bit;
  };

  for (let i = 0; i < talkCount; i++) {
    const tg = talkGroups[i];
    if (tg.status === 'read' || tg.characters.length === 0 || tg.fixtures.length === 0) continue;

    let flags = 1; // unread & non-empty
    if (tg.status === 'unlocked_unread') flags |= 2;
    if (tg.characters.length >= 2) flags |= 16;

    for (let j = 0; j < tg.fixtures.length; j++) {
      const st = tg.fixtures[j].status;
      if (st === 'placed') flags |= 4;
      else if (st === 'blueprint_only') flags |= 8;
    }

    let lo = 0;
    let hi = 0;
    let overflow = false;
    for (let j = 0; j < tg.characters.length; j++) {
      const c = tg.characters[j];
      const bit = bitForUnit(c.characterUnitId, c.id);
      if (bit < 30) lo |= 1 << bit;
      else if (bit < 60) hi |= 1 << (bit - 30);
      else overflow = true;
    }
    if (overflow) flags |= 32; // fallback slow path if >60 distinct characterUnits

    tgLo[i] = lo;
    tgHi[i] = hi;
    tgFlags[i] = flags;
  }

  // Only alias a base character ID -> unit bit when that character has a single unambiguous unit in talkGroups.
  for (const [baseId, uSet] of unitsByBaseChar.entries()) {
    if (uSet.size !== 1) continue;
    const onlyUnitId = uSet.values().next().value!;
    const bit = unitBitMap.get(onlyUnitId);
    if (bit !== undefined) {
      const bm: [number, number] = [0, 0];
      if (bit < 30) bm[0] |= 1 << bit;
      else if (bit < 60) bm[1] |= 1 << (bit - 30);
      baseCharMasks.set(baseId, bm);
    }
  }

  const recByFixture = new Map<number, FixtureRecommendation>();
  for (const r of progress.recommendations) recByFixture.set(r.fixtureId, r);

  const craftableByFixture = new Set<number>();
  for (const bp of progress.blueprintFixtures) {
    if (bp.canCraftWithMaterials) craftableByFixture.add(bp.fixtureId);
  }

  idx = {
    talkCount,
    talkGroups,
    tgLo,
    tgHi,
    tgFlags,
    unitBitMap,
    baseCharMasks,
    recByFixture,
    craftableByFixture,
  };
  planIndexCache.set(progress, idx);
  return idx;
}

export function computeVisitorPlacementPlan(
  progress: ProgressSnapshot,
  selectedCharIds: number[],
  options?: { scope?: VisitorFixtureScope; includeLocked?: boolean },
): VisitorPlacementPlan {
  const uniqueIds = [...new Set(selectedCharIds)];
  const scope: VisitorFixtureScope = options?.scope ?? 'crafted';
  const includeLocked = options?.includeLocked ?? !progress.hasTalkState;

  if (uniqueIds.length === 0) {
    return {
      selectedCharIds: [],
      scope,
      includeLocked,
      totalEligibleCount: 0,
      alreadyCoveredTalks: [],
      steps: [],
      newlyCoveredCount: 0,
      unmatchedTalks: [],
      craftableExtraCount: 0,
    };
  }

  const pIdx = getPlanIndex(progress);
  const selectedSet = new Set(uniqueIds);
  let selLo = 0;
  let selHi = 0;
  for (let i = 0; i < uniqueIds.length; i++) {
    const id = uniqueIds[i];
    const uBit = pIdx.unitBitMap.get(id);
    if (uBit !== undefined) {
      if (uBit < 30) selLo |= 1 << uBit;
      else if (uBit < 60) selHi |= 1 << (uBit - 30);
    }
    const bm = pIdx.baseCharMasks.get(id);
    if (bm) {
      selLo |= bm[0];
      selHi |= bm[1];
    }
  }

  const requireUnlocked = !includeLocked && progress.hasTalkState;
  const alreadyCoveredTalks: EnrichedTalkGroup[] = [];
  const uncoveredIndices: number[] = [];

  for (let i = 0; i < pIdx.talkCount; i++) {
    const flags = pIdx.tgFlags[i];
    if ((flags & 1) === 0) continue;
    if (requireUnlocked && (flags & 2) === 0) continue;

    if ((flags & 32) === 0) {
      const lo = pIdx.tgLo[i];
      const hi = pIdx.tgHi[i];
      if ((lo & selLo) !== lo || (hi & selHi) !== hi) continue;
    } else {
      const chars = pIdx.talkGroups[i].characters;
      if (
        !chars.every(
          (c) =>
            selectedSet.has(c.characterUnitId) ||
            (pIdx.baseCharMasks.has(c.id) && selectedSet.has(c.id)),
        )
      ) {
        continue;
      }
    }

    if ((flags & 4) !== 0) {
      alreadyCoveredTalks.push(pIdx.talkGroups[i]);
    } else {
      uncoveredIndices.push(i);
    }
  }

  interface CandidateFixture {
    fixtureId: number;
    fixtureName: string;
    status: FixtureOwnershipStatus;
    priority: number;
    craftedQty: number;
    canCraftWithMaterials: boolean;
    layoutType: string;
    talkIndices: number[];
    len: number;
  }

  const candMap = new Map<number, CandidateFixture>();
  const candidates: CandidateFixture[] = [];

  for (let u = 0; u < uncoveredIndices.length; u++) {
    const tIdx = uncoveredIndices[u];
    const tg = pIdx.talkGroups[tIdx];
    for (let j = 0; j < tg.fixtures.length; j++) {
      const f = tg.fixtures[j];
      if (!isFixtureInScope(f.status, scope)) continue;
      let cand = candMap.get(f.id);
      if (!cand) {
        const rec = pIdx.recByFixture.get(f.id);
        cand = {
          fixtureId: f.id,
          fixtureName: rec?.fixtureName || f.name,
          status: f.status,
          priority: OWNERSHIP_PRIORITY[f.status],
          craftedQty: rec?.craftedQty ?? f.craftedQty,
          canCraftWithMaterials: pIdx.craftableByFixture.has(f.id),
          layoutType: rec?.layoutType || '-',
          talkIndices: [],
          len: 0,
        };
        candMap.set(f.id, cand);
        candidates.push(cand);
      }
      // Guard against duplicate fixture references inside a single talk group
      if (cand.len === 0 || cand.talkIndices[cand.len - 1] !== tIdx) {
        cand.talkIndices[cand.len++] = tIdx;
      }
    }
  }

  const remaining = new Uint8Array(pIdx.talkCount);
  for (let u = 0; u < uncoveredIndices.length; u++) remaining[uncoveredIndices[u]] = 1;
  let remainingCount = uncoveredIndices.length;

  const steps: VisitorPlanStep[] = [];
  let newlyCoveredCount = 0;
  let activeLen = candidates.length;

  while (remainingCount > 0 && activeLen > 0) {
    let bestPos = -1;
    let bestCand: CandidateFixture | null = null;
    let bestCount = 0;
    let bestUnlocked = -1;
    let bestPriority = -1;
    let bestMulti = -1;
    let bestCharCount = -1;

    let writeCand = 0;
    for (let c = 0; c < activeLen; c++) {
      const cand = candidates[c];
      if (cand.len < bestCount) {
        candidates[writeCand++] = cand;
        continue;
      }

      // Prune already-covered talk indices in-place while preserving catalog order
      const arr = cand.talkIndices;
      let writeTalk = 0;
      for (let k = 0; k < cand.len; k++) {
        const tIdx = arr[k];
        if (remaining[tIdx] === 1) arr[writeTalk++] = tIdx;
      }
      cand.len = writeTalk;
      if (writeTalk === 0) continue;

      const curPos = writeCand;
      candidates[writeCand++] = cand;
      if (writeTalk < bestCount) continue;

      let unlocked = 0;
      let multi = 0;
      let maskLo = 0;
      let maskHi = 0;
      let hasOverflow = false;
      for (let k = 0; k < writeTalk; k++) {
        const tIdx = arr[k];
        const fl = pIdx.tgFlags[tIdx];
        if ((fl & 2) !== 0) unlocked++;
        if ((fl & 16) !== 0) multi++;
        if ((fl & 32) !== 0) hasOverflow = true;
        maskLo |= pIdx.tgLo[tIdx];
        maskHi |= pIdx.tgHi[tIdx];
      }

      let charCount: number;
      if (!hasOverflow) {
        charCount = popcount32(maskLo) + popcount32(maskHi);
      } else {
        const charIds = new Set<number>();
        for (let k = 0; k < writeTalk; k++) {
          const chars = pIdx.talkGroups[arr[k]].characters;
          for (let m = 0; m < chars.length; m++) charIds.add(chars[m].characterUnitId);
        }
        charCount = charIds.size;
      }

      let better = false;
      if (!bestCand || writeTalk !== bestCount) {
        better = writeTalk > bestCount;
      } else if (unlocked !== bestUnlocked) {
        better = unlocked > bestUnlocked;
      } else if (cand.priority !== bestPriority) {
        better = cand.priority > bestPriority;
      } else if (multi !== bestMulti) {
        better = multi > bestMulti;
      } else if (charCount !== bestCharCount) {
        better = charCount > bestCharCount;
      } else {
        better = cand.fixtureId < bestCand.fixtureId;
      }

      if (better) {
        bestPos = curPos;
        bestCand = cand;
        bestCount = writeTalk;
        bestUnlocked = unlocked;
        bestPriority = cand.priority;
        bestMulti = multi;
        bestCharCount = charCount;
      }
    }
    activeLen = writeCand;

    if (!bestCand || bestCount === 0) break;

    // Remove chosen candidate from active pool
    if (bestPos >= 0 && bestPos < activeLen - 1) {
      candidates[bestPos] = candidates[activeLen - 1];
    }
    activeLen--;

    const bestNewTalks: EnrichedTalkGroup[] = new Array(bestCount);
    const stepCharMap = new Map<number, CharacterBadgeInfo>();
    for (let k = 0; k < bestCount; k++) {
      const tIdx = bestCand.talkIndices[k];
      remaining[tIdx] = 0;
      const tg = pIdx.talkGroups[tIdx];
      bestNewTalks[k] = tg;
      for (let m = 0; m < tg.characters.length; m++) {
        const ch = tg.characters[m];
        if (!stepCharMap.has(ch.characterUnitId)) stepCharMap.set(ch.characterUnitId, ch);
      }
    }
    remainingCount -= bestCount;
    newlyCoveredCount += bestCount;

    steps.push({
      rank: steps.length + 1,
      fixtureId: bestCand.fixtureId,
      fixtureName: bestCand.fixtureName,
      status: bestCand.status,
      craftedQty: bestCand.craftedQty,
      canCraftWithMaterials: bestCand.canCraftWithMaterials,
      layoutType: bestCand.layoutType,
      newTalkGroups: bestNewTalks,
      newCount: bestCount,
      multiCharTalkCount: bestMulti,
      cumulativeCoveredCount: alreadyCoveredTalks.length + newlyCoveredCount,
      characters: [...stepCharMap.values()],
    });
  }

  const unmatchedTalks: EnrichedTalkGroup[] = [];
  let craftableExtraCount = 0;
  for (let u = 0; u < uncoveredIndices.length; u++) {
    const tIdx = uncoveredIndices[u];
    if (remaining[tIdx] === 1) {
      unmatchedTalks.push(pIdx.talkGroups[tIdx]);
      if ((pIdx.tgFlags[tIdx] & 8) !== 0) craftableExtraCount++;
    }
  }

  return {
    selectedCharIds: uniqueIds,
    scope,
    includeLocked,
    totalEligibleCount: alreadyCoveredTalks.length + uncoveredIndices.length,
    alreadyCoveredTalks,
    steps,
    newlyCoveredCount,
    unmatchedTalks,
    craftableExtraCount,
  };
}
