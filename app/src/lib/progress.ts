import type {
  CatalogData,
  CatalogFixture,
  MasterData,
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
  if (sekaiLabel) {
    return { displayName: `${baseName}（${sekaiLabel}）`, sekaiLabel };
  }
  return { displayName: baseName };
}

export interface CharacterBadgeInfo {
  id: number;
  characterUnitId: number;
  name: string;
  baseName: string;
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
    if (!Number.isFinite(unitId)) return false;
    return characters.some((c) => c.characterUnitId === unitId);
  }
  return characters.some((c) => c.baseName === filterValue || c.name === filterValue);
}

export interface BlueprintMaterialRequirement {
  materialId: number;
  materialName: string;
  iconAssetbundleName?: string;
  required: number;
  owned: number;
  missing: number;
  sufficient: boolean;
}

export interface EnrichedTalkGroup {
  id: number;
  hasHiddenTalks: boolean;
  status: TalkGroupStatus;
  characters: CharacterBadgeInfo[];
  fixtures: Array<{
    id: number;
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
  status: FixtureOwnershipStatus;
  craftedQty: number;
  blueprintOwned: boolean;
  layoutType: string;
  unlockedUnreadCount: number;
  totalUnreadCount: number;
  characters: CharacterBadgeInfo[];
  talkGroups: EnrichedTalkGroup[];
}

export interface GateMaterialCheck {
  materialId: number;
  materialName: string;
  iconAssetbundleName?: string;
  required: number;
  owned: number;
  missing: number;
  sufficient: boolean;
}

export interface GateUpgradeItem {
  gateId: number;
  unit: string;
  unitName: string;
  gateName: string;
  currentLevel: number;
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

function unwrapResources(state: MySekaiState | null): MySekaiResources {
  if (!state) return {};
  return (state.updatedResources || state) as MySekaiResources;
}

export function extractStateSets(state: MySekaiState | null) {
  const src = unwrapResources(state);

  const ownedBlueprints = new Set<number>();
  for (const b of src.userMysekaiBlueprints || []) {
    const id = b?.mysekaiBlueprintId ?? b?.id;
    if (id != null) ownedBlueprints.add(Number(id));
  }

  const craftedQtyByFixture = new Map<number, number>();
  for (const f of src.userMysekaiFixtures || []) {
    const id = f?.mysekaiFixtureId ?? f?.id;
    if (id == null) continue;
    const qty = typeof f.quantity === 'number' && Number.isFinite(f.quantity) ? f.quantity : 1;
    const fid = Number(id);
    craftedQtyByFixture.set(fid, (craftedQtyByFixture.get(fid) || 0) + Math.max(0, qty));
  }

  const placedFixtures = new Set<number>();
  for (const siteLayout of src.userMysekaiSiteHousingLayouts || []) {
    for (const layer of siteLayout?.mysekaiSiteHousingLayouts || []) {
      for (const item of layer?.mysekaiFixtures || []) {
        if (item?.mysekaiFixtureId != null) {
          placedFixtures.add(Number(item.mysekaiFixtureId));
        }
      }
    }
  }

  const talkReadMap = new Map<number, boolean>();
  for (const t of src.userMysekaiCharacterTalks || []) {
    if (Array.isArray(t)) {
      talkReadMap.set(Number(t[0]), Boolean(t[1]));
    } else if (t && (t.mysekaiCharacterTalkId != null || t.id != null)) {
      const tid = Number(t.mysekaiCharacterTalkId ?? t.id);
      talkReadMap.set(tid, Boolean(t.isRead ?? t.isDisplayed ?? true));
    }
  }

  const hasMaterialInventory = Array.isArray(src.userMysekaiMaterials);
  const materialQtyById = new Map<number, number>();
  for (const m of src.userMysekaiMaterials || []) {
    const id = m?.mysekaiMaterialId ?? m?.id;
    if (id == null) continue;
    const qty = typeof m.quantity === 'number' && Number.isFinite(m.quantity) ? m.quantity : 0;
    const mid = Number(id);
    materialQtyById.set(mid, (materialQtyById.get(mid) || 0) + Math.max(0, qty));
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

export function computeGateUpgradeSummary(
  master: MasterData | null | undefined,
  state: MySekaiState | null,
  unitNamesMap: Record<string, string>,
): GateUpgradeSummary {
  const src = unwrapResources(state);
  const { hasMaterialInventory, materialQtyById } = extractStateSets(state);
  const userGates = Array.isArray(src.userMysekaiGates) ? src.userMysekaiGates : [];
  const hasUserGateState = userGates.length > 0;

  const userGateById = new Map(userGates.map((g) => [g.mysekaiGateId, g]));
  const materialMetaById = new Map<number, MasterMaterial>();
  for (const m of master?.mysekaiMaterials || []) {
    materialMetaById.set(m.id, m);
  }

  const levelsByGateId = new Map<number, NonNullable<MasterData['mysekaiGateLevels']>>();
  for (const lv of master?.mysekaiGateLevels || []) {
    const list = levelsByGateId.get(lv.mysekaiGateId) || [];
    list.push(lv);
    levelsByGateId.set(lv.mysekaiGateId, list);
  }
  for (const list of levelsByGateId.values()) {
    list.sort((a, b) => a.level - b.level);
  }

  const matGroupById = new Map<number, NonNullable<MasterData['mysekaiGateMaterialGroups']>>();
  for (const row of master?.mysekaiGateMaterialGroups || []) {
    const list = matGroupById.get(row.groupId) || [];
    list.push(row);
    matGroupById.set(row.groupId, list);
  }

  const masterGates = [...(master?.mysekaiGates || [])].sort((a, b) => a.id - b.id);
  const gates: GateUpgradeItem[] = masterGates.map((gate) => {
    const userGate = userGateById.get(gate.id);
    const currentLevel = userGate?.mysekaiGateLevel ?? 0;
    const levelsForGate = levelsByGateId.get(gate.id) || [];
    const maxLevel = levelsForGate.reduce((mx, row) => Math.max(mx, row.level), 0);
    const isMaxLevel = maxLevel > 0 && currentLevel >= maxLevel;
    const nextLevel = !isMaxLevel && maxLevel > 0 ? currentLevel + 1 : null;
    const nextLevelRow =
      nextLevel != null ? levelsForGate.find((row) => row.level === nextLevel) : undefined;
    const rawMats = nextLevelRow ? matGroupById.get(nextLevelRow.mysekaiGateMaterialGroupId) || [] : [];

    const materials: GateMaterialCheck[] = rawMats.map((row) => {
      const meta = materialMetaById.get(row.mysekaiMaterialId);
      const owned = materialQtyById.get(row.mysekaiMaterialId) || 0;
      const required = row.quantity;
      const missing = Math.max(0, required - owned);
      return {
        materialId: row.mysekaiMaterialId,
        materialName: meta?.name || '未知材料',
        iconAssetbundleName: meta?.iconAssetbundleName,
        required,
        owned,
        missing,
        sufficient: owned >= required,
      };
    });

    const canUpgrade =
      !isMaxLevel &&
      hasUserGateState &&
      hasMaterialInventory &&
      materials.length > 0 &&
      materials.every((m) => m.sufficient);

    let consecutiveUpgradableLevels = 0;
    if (canUpgrade && nextLevel != null) {
      const simQty = new Map(materialQtyById);
      for (let lv = nextLevel; lv <= maxLevel; lv++) {
        const row = levelsForGate.find((r) => r.level === lv);
        const reqs = row ? matGroupById.get(row.mysekaiGateMaterialGroupId) || [] : [];
        if (reqs.length === 0) break;
        const ok = reqs.every((r) => (simQty.get(r.mysekaiMaterialId) || 0) >= r.quantity);
        if (!ok) break;
        for (const r of reqs) {
          simQty.set(r.mysekaiMaterialId, (simQty.get(r.mysekaiMaterialId) || 0) - r.quantity);
        }
        consecutiveUpgradableLevels++;
      }
    }

    let readinessPct = 0;
    if (isMaxLevel) {
      readinessPct = 100;
    } else if (materials.length > 0 && hasMaterialInventory) {
      const totalReq = materials.reduce((acc, m) => acc + m.required, 0);
      const totalCovered = materials.reduce((acc, m) => acc + Math.min(m.owned, m.required), 0);
      readinessPct = totalReq > 0 ? Math.round((totalCovered / totalReq) * 1000) / 10 : 0;
    }

    const missingKindCount = materials.filter((m) => !m.sufficient).length;
    const missingTotalQty = materials.reduce((acc, m) => acc + m.missing, 0);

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

  const upgradableCount = gates.filter((g) => g.canUpgrade).length;
  return {
    hasUserGateState,
    hasMaterialInventory,
    upgradableCount,
    gates,
  };
}

export function computeProgressSnapshot(
  catalog: CatalogData,
  state: MySekaiState | null,
  master?: MasterData | null,
): ProgressSnapshot {
  const {
    ownedBlueprints,
    craftedQtyByFixture,
    placedFixtures,
    talkReadMap,
    hasMaterialInventory,
    materialQtyById,
  } = extractStateSets(state);

  const src = unwrapResources(state);

  const fixtureById = new Map<number, CatalogFixture>();
  for (const f of catalog.fixtures || []) fixtureById.set(f.id, f);

  const blueprintByFixtureId = new Map<number, number>();
  for (const b of catalog.blueprints || []) {
    if (!blueprintByFixtureId.has(b.fixtureId)) {
      blueprintByFixtureId.set(b.fixtureId, b.id);
    }
  }

  const charById = new Map((catalog.characters || []).map((c) => [c.id, c]));
  const charUnitById = new Map((catalog.characterUnits || []).map((cu) => [cu.id, cu]));
  const mainGenreById = new Map((catalog.genres?.main || []).map((g) => [g.id, g.name]));
  const subGenreById = new Map((catalog.genres?.sub || []).map((g) => [g.id, g.name]));

  const materialMetaById = new Map<number, MasterMaterial>();
  for (const m of master?.mysekaiMaterials || []) {
    materialMetaById.set(m.id, m);
  }

  const costsByBlueprintId = new Map<
    number,
    NonNullable<MasterData['mysekaiBlueprintMysekaiMaterialCosts']>
  >();
  for (const c of master?.mysekaiBlueprintMysekaiMaterialCosts || []) {
    const list = costsByBlueprintId.get(c.mysekaiBlueprintId) || [];
    list.push(c);
    costsByBlueprintId.set(c.mysekaiBlueprintId, list);
  }
  for (const list of costsByBlueprintId.values()) {
    list.sort((a, b) => (a.seq ?? a.id) - (b.seq ?? b.id));
  }

  const getStatusForFixture = (fixtureId: number): FixtureOwnershipStatus => {
    const bpId = blueprintByFixtureId.get(fixtureId) ?? null;
    return resolveFixtureStatus(
      fixtureId,
      bpId,
      ownedBlueprints,
      craftedQtyByFixture,
      placedFixtures,
    );
  };

  // Enrich talk groups
  let readTalkGroups = 0;
  let unlockedUnreadTalkGroups = 0;
  let lockedTalkGroups = 0;

  const unreadByFixture = new Map<number, EnrichedTalkGroup[]>();
  const charStats = new Map<
    number,
    {
      id: number;
      name: string;
      unit: string;
      colorCode: string;
      total: number;
      read: number;
      unlockedUnread: number;
      locked: number;
    }
  >();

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
    });
  }

  const unitNamesMap: Record<string, string> = {
    ...(catalog.unitNames || {}),
    piapro: catalog.unitNames?.piapro || '虚拟歌手',
  };

  // Track Miku's 5 Sekai unit variants separately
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
  const mikuBaseName = charById.get(MIKU_CHARACTER_ID)?.name || '初音未来';
  const mikuWorldStats = new Map<number, MikuWorldProgressItem>();
  const orderedMikuUnits = [...mikuUnitsMap.values()].sort(
    (a, b) => UNIT_DISPLAY_ORDER.indexOf(a.unit) - UNIT_DISPLAY_ORDER.indexOf(b.unit),
  );
  for (const mu of orderedMikuUnits) {
    const sekaiLabel = SEKAI_SHORT_LABELS[mu.unit] || unitNamesMap[mu.unit] || mu.unit;
    mikuWorldStats.set(mu.id, {
      characterUnitId: mu.id,
      unit: mu.unit,
      sekaiLabel,
      unitName: unitNamesMap[mu.unit] || mu.unit,
      displayName: `${mikuBaseName}（${sekaiLabel}）`,
      colorCode: mu.colorCode || '#33ccbb',
      total: 0,
      read: 0,
      unlockedUnread: 0,
      locked: 0,
      pct: 0,
    });
  }

  const talkGroups: EnrichedTalkGroup[] = (catalog.talkGroups || []).map((g) => {
    const tids = g.talkIds || [];
    const known = tids.some((id) => talkReadMap.has(id));
    const isRead = tids.some((id) => talkReadMap.get(id) === true);
    const status: TalkGroupStatus = isRead
      ? 'read'
      : known
        ? 'unlocked_unread'
        : 'locked';

    if (status === 'read') readTalkGroups++;
    else if (status === 'unlocked_unread') unlockedUnreadTalkGroups++;
    else lockedTalkGroups++;

    const seenCharUnitIds = new Set<number>();
    const seenBaseCharIds = new Set<number>();
    const characters: CharacterBadgeInfo[] = [];
    for (const cuid of g.characterUnitIds || []) {
      const cu = charUnitById.get(cuid);
      if (!cu) continue;
      if (seenCharUnitIds.has(cu.id)) continue;
      seenCharUnitIds.add(cu.id);
      const ch = charById.get(cu.gameCharacterId);
      if (!ch) continue;
      const { displayName, sekaiLabel } = formatCharacterUnitDisplayName(
        ch.name,
        ch.id,
        cu.unit,
      );
      characters.push({
        id: ch.id,
        characterUnitId: cu.id,
        name: displayName,
        baseName: ch.name,
        unit: ch.id >= MIKU_CHARACTER_ID ? 'piapro' : cu.unit,
        sekaiUnit: cu.unit,
        sekaiLabel,
        colorCode: cu.colorCode || '#33ccbb',
      });

      if (!seenBaseCharIds.has(ch.id)) {
        seenBaseCharIds.add(ch.id);
        const stat = charStats.get(ch.id);
        if (stat) {
          stat.total++;
          if (status === 'read') stat.read++;
          else if (status === 'unlocked_unread') stat.unlockedUnread++;
          else stat.locked++;
        }
      }

      const mikuStat = mikuWorldStats.get(cu.id);
      if (mikuStat) {
        mikuStat.total++;
        if (status === 'read') mikuStat.read++;
        else if (status === 'unlocked_unread') mikuStat.unlockedUnread++;
        else mikuStat.locked++;
      }
    }

    const fixtures = (g.fixtureIds || []).map((fid) => {
      const f = fixtureById.get(fid);
      return {
        id: fid,
        name: f?.name || `家具 #${fid}`,
        status: getStatusForFixture(fid),
        craftedQty: craftedQtyByFixture.get(fid) || 0,
      };
    });

    const enriched: EnrichedTalkGroup = {
      id: g.id,
      hasHiddenTalks: Boolean(g.hasHiddenTalks),
      status,
      characters,
      fixtures,
      talkCount: tids.length,
    };

    if (status !== 'read') {
      for (const fid of g.fixtureIds || []) {
        const list = unreadByFixture.get(fid) || [];
        list.push(enriched);
        unreadByFixture.set(fid, list);
      }
    }

    return enriched;
  });

  // Build blueprint/fixture catalog entries with material craftability
  let craftableOwnedBlueprintCount = 0;
  let craftableUncraftedBlueprintCount = 0;
  let craftableDollCount = 0;
  let craftableUncraftedDollCount = 0;

  const blueprintFixtures: EnrichedBlueprintFixture[] = (catalog.blueprints || []).map((b) => {
    const fix = fixtureById.get(b.fixtureId);
    const status = resolveFixtureStatus(
      b.fixtureId,
      b.id,
      ownedBlueprints,
      craftedQtyByFixture,
      placedFixtures,
    );
    const unreadList = unreadByFixture.get(b.fixtureId) || [];
    const unlockedUnreadTalkCount = unreadList.filter((t) => t.status === 'unlocked_unread').length;
    const mainId = fix?.mysekaiFixtureMainGenreId ?? 0;
    const subId = fix?.mysekaiFixtureSubGenreId ?? 0;
    const isDoll = mainId === 29 || subId === 10;
    const blueprintOwned = ownedBlueprints.has(b.id);

    const rawCosts = costsByBlueprintId.get(b.id) || [];
    const materials: BlueprintMaterialRequirement[] = rawCosts.map((c) => {
      const meta = materialMetaById.get(c.mysekaiMaterialId);
      const owned = materialQtyById.get(c.mysekaiMaterialId) || 0;
      const required = c.quantity;
      return {
        materialId: c.mysekaiMaterialId,
        materialName: meta?.name || '未知材料',
        iconAssetbundleName: meta?.iconAssetbundleName,
        required,
        owned,
        missing: Math.max(0, required - owned),
        sufficient: owned >= required,
      };
    });

    const hasMaterialCost = materials.length > 0;
    const canCraftWithMaterials =
      blueprintOwned &&
      hasMaterialInventory &&
      hasMaterialCost &&
      materials.every((m) => m.sufficient);
    const maxCraftableCount = canCraftWithMaterials
      ? Math.min(...materials.map((m) => Math.floor(m.owned / Math.max(1, m.required))))
      : 0;
    const missingMaterialCount = materials.filter((m) => !m.sufficient).length;

    if (canCraftWithMaterials) {
      craftableOwnedBlueprintCount++;
      if (status === 'blueprint_only') craftableUncraftedBlueprintCount++;
      if (isDoll) {
        craftableDollCount++;
        if (status === 'blueprint_only') craftableUncraftedDollCount++;
      }
    }

    return {
      blueprintId: b.id,
      fixtureId: b.fixtureId,
      fixtureName: b.fixtureName || fix?.name || `家具 #${b.fixtureId}`,
      status,
      craftedQty: craftedQtyByFixture.get(b.fixtureId) || 0,
      isPlaced: placedFixtures.has(b.fixtureId),
      blueprintOwned,
      isEnableSketch: Boolean(b.isEnableSketch),
      isObtainedByConvert: Boolean(b.isObtainedByConvert),
      mainGenreId: mainId,
      mainGenreName: mainGenreById.get(mainId) || '其他',
      subGenreId: subId,
      subGenreName: subGenreById.get(subId) || '-',
      layoutType: fix?.mysekaiSettableLayoutType || '-',
      isDoll,
      materials,
      hasMaterialCost,
      canCraftWithMaterials,
      maxCraftableCount,
      missingMaterialCount,
      unreadTalkCount: unreadList.length,
      unlockedUnreadTalkCount,
      totalTalkCount: unreadList.length,
    };
  });

  // Placement recommendations ranked by unlocked unread triggerable talks, then total unread
  const recommendations: FixtureRecommendation[] = [];
  for (const [fid, groups] of unreadByFixture.entries()) {
    const fix = fixtureById.get(fid);
    const bpId = blueprintByFixtureId.get(fid) ?? null;
    const status = resolveFixtureStatus(
      fid,
      bpId,
      ownedBlueprints,
      craftedQtyByFixture,
      placedFixtures,
    );
    const unlockedUnreadCount = groups.filter((g) => g.status === 'unlocked_unread').length;
    const charMap = new Map<number, CharacterBadgeInfo>();
    for (const grp of groups) {
      for (const ch of grp.characters) {
        if (!charMap.has(ch.characterUnitId)) charMap.set(ch.characterUnitId, ch);
      }
    }
    recommendations.push({
      fixtureId: fid,
      fixtureName: fix?.name || `家具 #${fid}`,
      status,
      craftedQty: craftedQtyByFixture.get(fid) || 0,
      blueprintOwned: bpId != null ? ownedBlueprints.has(bpId) : false,
      layoutType: fix?.mysekaiSettableLayoutType || '-',
      unlockedUnreadCount,
      totalUnreadCount: groups.length,
      characters: [...charMap.values()],
      talkGroups: groups,
    });
  }

  recommendations.sort((a, b) => {
    if (b.unlockedUnreadCount !== a.unlockedUnreadCount) {
      return b.unlockedUnreadCount - a.unlockedUnreadCount;
    }
    if (b.totalUnreadCount !== a.totalUnreadCount) {
      return b.totalUnreadCount - a.totalUnreadCount;
    }
    return a.fixtureId - b.fixtureId;
  });

  const characterProgress: CharacterProgressItem[] = [...charStats.values()].map((c) => ({
    ...c,
    pct: c.total > 0 ? Math.round((c.read / c.total) * 1000) / 10 : 0,
  }));

  const mikuWorldProgress: MikuWorldProgressItem[] = [...mikuWorldStats.values()].map((m) => ({
    ...m,
    pct: m.total > 0 ? Math.round((m.read / m.total) * 1000) / 10 : 0,
  }));

  const unitProgress: UnitProgressItem[] = UNIT_DISPLAY_ORDER.map((unit) => {
    const chars = characterProgress.filter((c) => c.unit === unit);
    const total = chars.reduce((acc, c) => acc + c.total, 0);
    const read = chars.reduce((acc, c) => acc + c.read, 0);
    const unlockedUnread = chars.reduce((acc, c) => acc + c.unlockedUnread, 0);
    return {
      unit,
      unitName: unitNamesMap[unit] || unit,
      total,
      read,
      unlockedUnread,
      pct: total > 0 ? Math.round((read / total) * 1000) / 10 : 0,
      characters: chars,
    };
  }).filter((u) => u.characters.length > 0);

  const ownedBlueprintCount = (catalog.blueprints || []).filter((b) =>
    ownedBlueprints.has(b.id),
  ).length;

  const gateUpgrade = computeGateUpgradeSummary(master, state, unitNamesMap);

  // Detect live visiting characters from userMysekaiGateCharacterVisit
  const visit = state?.userMysekaiGateCharacterVisit ?? src.userMysekaiGateCharacterVisit;
  const gateNameById = new Map<number, string>();
  for (const [idStr, info] of Object.entries(DEFAULT_GATE_NAMES)) {
    gateNameById.set(Number(idStr), info.name);
  }
  for (const g of master?.mysekaiGates || []) {
    gateNameById.set(g.id, g.name);
  }

  const userGates = Array.isArray(src.userMysekaiGates) ? src.userMysekaiGates : [];
  const activeHomeGate =
    userGates.find((g) => g.isSettingAtHomeSite) ?? visit?.userMysekaiGate ?? null;
  const activeHomeGateId = activeHomeGate?.mysekaiGateId ?? null;

  const seenVisitorUnitIds = new Set<number>();
  const visitors: DetectedVisitorCharacter[] = [];
  for (const entry of visit?.userMysekaiGateCharacters || []) {
    const cuid = entry?.mysekaiGameCharacterUnitGroupId;
    if (cuid == null || seenVisitorUnitIds.has(cuid)) continue;
    const cu = charUnitById.get(cuid);
    // Multi-character combination groups have IDs > 56 and are absent from catalog.characterUnits
    if (!cu) continue;
    seenVisitorUnitIds.add(cuid);
    const ch = charById.get(cu.gameCharacterId);
    const baseName = ch?.name || '未知角色';
    const { displayName, sekaiLabel } = formatCharacterUnitDisplayName(
      baseName,
      cu.gameCharacterId,
      cu.unit,
    );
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
    for (const entry of src.userMysekaiGateCharacters || []) {
      if (entry?.mysekaiGateId !== activeHomeGateId) continue;
      const cuid = entry.mysekaiGameCharacterUnitGroupId;
      if (cuid == null || seenPossible.has(cuid) || !charUnitById.has(cuid)) continue;
      seenPossible.add(cuid);
      activeHomeGatePossibleUnitIds.push(cuid);
    }
  }

  const visitGateId = visit?.userMysekaiGate?.mysekaiGateId ?? activeHomeGateId;
  const detectedVisit: DetectedVisitInfo = {
    hasLiveVisitData: Boolean(visit && visitors.length > 0),
    gateId: visitGateId,
    gateName: visitGateId != null ? gateNameById.get(visitGateId) || `大门 ${visitGateId}` : null,
    gateLevel: visit?.userMysekaiGate?.mysekaiGateLevel ?? activeHomeGate?.mysekaiGateLevel ?? null,
    lastRefreshedAt:
      visit?.userMysekaiGate?.lastRefreshedAt ?? activeHomeGate?.lastRefreshedAt ?? null,
    visitors,
    activeHomeGateId,
    activeHomeGateName:
      activeHomeGateId != null
        ? gateNameById.get(activeHomeGateId) || `大门 ${activeHomeGateId}`
        : null,
    activeHomeGateLevel: activeHomeGate?.mysekaiGateLevel ?? null,
    activeHomeGateLastRefreshedAt: activeHomeGate?.lastRefreshedAt ?? null,
    activeHomeGatePossibleUnitIds,
  };

  return {
    ownedBlueprintCount,
    totalBlueprintCount: (catalog.blueprints || []).length,
    craftedFixtureKindCount: [...craftedQtyByFixture.values()].filter((q) => q > 0).length,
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

/**
 * Compute a greedy set-cover furniture placement plan for a selected set of visiting characters.
 * Accepts either characterUnitId (e.g. 27..31 for Miku Sekai variants, 33/39/42/49/55 for VS)
 * or base gameCharacterId (1..26).
 */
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

  const selectedSet = new Set(uniqueIds);
  const eligible = progress.talkGroups.filter((tg) => {
    if (tg.status === 'read') return false;
    if (!includeLocked && progress.hasTalkState && tg.status !== 'unlocked_unread') return false;
    if (tg.characters.length === 0 || tg.fixtures.length === 0) return false;
    return tg.characters.every(
      (c) => selectedSet.has(c.characterUnitId) || selectedSet.has(c.id),
    );
  });

  const alreadyCoveredTalks: EnrichedTalkGroup[] = [];
  const uncoveredTalks: EnrichedTalkGroup[] = [];
  for (const tg of eligible) {
    if (tg.fixtures.some((f) => f.status === 'placed')) {
      alreadyCoveredTalks.push(tg);
    } else {
      uncoveredTalks.push(tg);
    }
  }

  const recByFixture = new Map<number, FixtureRecommendation>();
  for (const r of progress.recommendations) {
    recByFixture.set(r.fixtureId, r);
  }

  const craftableByFixture = new Map<number, boolean>();
  for (const bp of progress.blueprintFixtures) {
    if (bp.canCraftWithMaterials) {
      craftableByFixture.set(bp.fixtureId, true);
    }
  }

  interface CandidateFixture {
    fixtureId: number;
    fixtureName: string;
    status: FixtureOwnershipStatus;
    craftedQty: number;
    canCraftWithMaterials: boolean;
    layoutType: string;
    talksById: Map<number, EnrichedTalkGroup>;
  }

  const candidates = new Map<number, CandidateFixture>();
  for (const tg of uncoveredTalks) {
    for (const f of tg.fixtures) {
      if (!isFixtureInScope(f.status, scope)) continue;
      let cand = candidates.get(f.id);
      if (!cand) {
        const rec = recByFixture.get(f.id);
        cand = {
          fixtureId: f.id,
          fixtureName: rec?.fixtureName || f.name,
          status: f.status,
          craftedQty: rec?.craftedQty ?? f.craftedQty,
          canCraftWithMaterials: Boolean(craftableByFixture.get(f.id)),
          layoutType: rec?.layoutType || '-',
          talksById: new Map(),
        };
        candidates.set(f.id, cand);
      }
      cand.talksById.set(tg.id, tg);
    }
  }

  const remaining = new Set(uncoveredTalks.map((t) => t.id));
  const steps: VisitorPlanStep[] = [];
  let newlyCoveredCount = 0;

  while (remaining.size > 0) {
    let bestCand: CandidateFixture | null = null;
    let bestNewTalks: EnrichedTalkGroup[] = [];
    let bestUnlocked = -1;
    let bestPriority = -1;
    let bestMulti = -1;
    let bestCharCount = -1;

    for (const cand of candidates.values()) {
      if (cand.talksById.size < bestNewTalks.length) continue;
      // Discard covered groups in place. Surviving entries retain catalog order.
      for (const id of cand.talksById.keys()) {
        if (!remaining.has(id)) cand.talksById.delete(id);
      }
      const count = cand.talksById.size;
      if (!count) {
        candidates.delete(cand.fixtureId);
        continue;
      }
      if (count < bestNewTalks.length) continue;

      const priority = OWNERSHIP_PRIORITY[cand.status];
      let unlocked = 0;
      let multi = 0;
      const charIds = new Set<number>();
      for (const t of cand.talksById.values()) {
        if (t.status === 'unlocked_unread') unlocked++;
        if (t.characters.length >= 2) multi++;
        for (const c of t.characters) charIds.add(c.characterUnitId);
      }
      const charCount = charIds.size;

      let better = false;
      if (!bestCand || count !== bestNewTalks.length) {
        better = count > bestNewTalks.length;
      } else if (unlocked !== bestUnlocked) {
        better = unlocked > bestUnlocked;
      } else if (priority !== bestPriority) {
        better = priority > bestPriority;
      } else if (multi !== bestMulti) {
        better = multi > bestMulti;
      } else if (charCount !== bestCharCount) {
        better = charCount > bestCharCount;
      } else {
        better = cand.fixtureId < bestCand.fixtureId;
      }

      if (better) {
        bestCand = cand;
        bestNewTalks = [...cand.talksById.values()];
        bestUnlocked = unlocked;
        bestPriority = priority;
        bestMulti = multi;
        bestCharCount = charCount;
      }
    }

    if (!bestCand || bestNewTalks.length === 0) break;

    candidates.delete(bestCand.fixtureId);
    for (const t of bestNewTalks) remaining.delete(t.id);
    newlyCoveredCount += bestNewTalks.length;

    const stepCharMap = new Map<number, CharacterBadgeInfo>();
    for (const t of bestNewTalks) {
      for (const c of t.characters) {
        if (!stepCharMap.has(c.characterUnitId)) stepCharMap.set(c.characterUnitId, c);
      }
    }

    steps.push({
      rank: steps.length + 1,
      fixtureId: bestCand.fixtureId,
      fixtureName: bestCand.fixtureName,
      status: bestCand.status,
      craftedQty: bestCand.craftedQty,
      canCraftWithMaterials: bestCand.canCraftWithMaterials,
      layoutType: bestCand.layoutType,
      newTalkGroups: bestNewTalks,
      newCount: bestNewTalks.length,
      multiCharTalkCount: bestMulti,
      cumulativeCoveredCount: alreadyCoveredTalks.length + newlyCoveredCount,
      characters: [...stepCharMap.values()],
    });
  }

  const unmatchedTalks = uncoveredTalks.filter((t) => remaining.has(t.id));
  const craftableExtraCount = unmatchedTalks.filter((tg) =>
    tg.fixtures.some((f) => f.status === 'blueprint_only'),
  ).length;

  return {
    selectedCharIds: uniqueIds,
    scope,
    includeLocked,
    totalEligibleCount: eligible.length,
    alreadyCoveredTalks,
    steps,
    newlyCoveredCount,
    unmatchedTalks,
    craftableExtraCount,
  };
}
