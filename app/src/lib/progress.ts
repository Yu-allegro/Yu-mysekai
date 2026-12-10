import type { CatalogData, CatalogFixture, MySekaiResources, MySekaiState } from '../types/mysekai';

export type FixtureOwnershipStatus = 'placed' | 'crafted' | 'blueprint_only' | 'missing';

export type TalkGroupStatus = 'read' | 'unlocked_unread' | 'locked';

export interface CharacterBadgeInfo {
  id: number;
  name: string;
  unit: string;
  colorCode: string;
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

export interface ProgressSnapshot {
  ownedBlueprintCount: number;
  totalBlueprintCount: number;
  craftedFixtureKindCount: number;
  placedFixtureKindCount: number;
  totalTalkGroups: number;
  readTalkGroups: number;
  unlockedUnreadTalkGroups: number;
  lockedTalkGroups: number;
  hasTalkState: boolean;
  talkGroups: EnrichedTalkGroup[];
  blueprintFixtures: EnrichedBlueprintFixture[];
  characterProgress: CharacterProgressItem[];
  unitProgress: UnitProgressItem[];
  recommendations: FixtureRecommendation[];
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

  return { ownedBlueprints, craftedQtyByFixture, placedFixtures, talkReadMap };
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

export function computeProgressSnapshot(
  catalog: CatalogData,
  state: MySekaiState | null,
): ProgressSnapshot {
  const { ownedBlueprints, craftedQtyByFixture, placedFixtures, talkReadMap } =
    extractStateSets(state);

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
    { id: number; name: string; unit: string; colorCode: string; total: number; read: number; unlockedUnread: number; locked: number }
  >();

  for (const c of catalog.characters || []) {
    const firstVariant = c.unitVariants?.[0];
    const unit = c.id >= 21 ? 'piapro' : firstVariant?.unit || 'piapro';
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

    const seenCharIds = new Set<number>();
    const characters: CharacterBadgeInfo[] = [];
    for (const cuid of g.characterUnitIds || []) {
      const cu = charUnitById.get(cuid);
      if (!cu) continue;
      if (seenCharIds.has(cu.gameCharacterId)) continue;
      seenCharIds.add(cu.gameCharacterId);
      const ch = charById.get(cu.gameCharacterId);
      if (!ch) continue;
      characters.push({
        id: ch.id,
        name: ch.name,
        unit: ch.id >= 21 ? 'piapro' : cu.unit,
        colorCode: cu.colorCode || '#33ccbb',
      });
      const stat = charStats.get(ch.id);
      if (stat) {
        stat.total++;
        if (status === 'read') stat.read++;
        else if (status === 'unlocked_unread') stat.unlockedUnread++;
        else stat.locked++;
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

  // Build blueprint/fixture catalog entries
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
    return {
      blueprintId: b.id,
      fixtureId: b.fixtureId,
      fixtureName: b.fixtureName || fix?.name || `家具 #${b.fixtureId}`,
      status,
      craftedQty: craftedQtyByFixture.get(b.fixtureId) || 0,
      isPlaced: placedFixtures.has(b.fixtureId),
      blueprintOwned: ownedBlueprints.has(b.id),
      isEnableSketch: Boolean(b.isEnableSketch),
      isObtainedByConvert: Boolean(b.isObtainedByConvert),
      mainGenreId: mainId,
      mainGenreName: mainGenreById.get(mainId) || '其他',
      subGenreId: subId,
      subGenreName: subGenreById.get(subId) || '-',
      layoutType: fix?.mysekaiSettableLayoutType || '-',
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
        if (!charMap.has(ch.id)) charMap.set(ch.id, ch);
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

  const unitNamesMap: Record<string, string> = {
    ...(catalog.unitNames || {}),
    piapro: catalog.unitNames?.piapro || '虚拟歌手',
  };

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

  return {
    ownedBlueprintCount,
    totalBlueprintCount: (catalog.blueprints || []).length,
    craftedFixtureKindCount: [...craftedQtyByFixture.values()].filter((q) => q > 0).length,
    placedFixtureKindCount: placedFixtures.size,
    totalTalkGroups: talkGroups.length,
    readTalkGroups,
    unlockedUnreadTalkGroups,
    lockedTalkGroups,
    hasTalkState: talkReadMap.size > 0,
    talkGroups,
    blueprintFixtures,
    characterProgress,
    unitProgress,
    recommendations,
  };
}

export type VisitorFixtureScope = 'crafted' | 'craftable' | 'all';

export interface VisitorPlanStep {
  rank: number;
  fixtureId: number;
  fixtureName: string;
  status: FixtureOwnershipStatus;
  craftedQty: number;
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
 * Ensures multi-character talks require all participants present and avoids double-counting
 * already-covered or overlapping talk groups.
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
    return tg.characters.every((c) => selectedSet.has(c.id));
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

  interface CandidateFixture {
    fixtureId: number;
    fixtureName: string;
    status: FixtureOwnershipStatus;
    craftedQty: number;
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
          layoutType: rec?.layoutType || '-',
          talksById: new Map(),
        };
        candidates.set(f.id, cand);
      }
      cand.talksById.set(tg.id, tg);
    }
  }

  const remaining = new Set(uncoveredTalks.map((t) => t.id));
  const usedFixtures = new Set<number>();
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
      if (usedFixtures.has(cand.fixtureId)) continue;
      const newTalks: EnrichedTalkGroup[] = [];
      for (const tg of cand.talksById.values()) {
        if (remaining.has(tg.id)) newTalks.push(tg);
      }
      if (newTalks.length === 0) continue;

      const unlocked = newTalks.filter((t) => t.status === 'unlocked_unread').length;
      const priority = OWNERSHIP_PRIORITY[cand.status];
      const multi = newTalks.filter((t) => t.characters.length >= 2).length;
      const charIds = new Set<number>();
      for (const t of newTalks) {
        for (const c of t.characters) charIds.add(c.id);
      }
      const charCount = charIds.size;

      let better = false;
      if (!bestCand || newTalks.length !== bestNewTalks.length) {
        better = newTalks.length > bestNewTalks.length;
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
        bestNewTalks = newTalks;
        bestUnlocked = unlocked;
        bestPriority = priority;
        bestMulti = multi;
        bestCharCount = charCount;
      }
    }

    if (!bestCand || bestNewTalks.length === 0) break;

    usedFixtures.add(bestCand.fixtureId);
    for (const t of bestNewTalks) remaining.delete(t.id);
    newlyCoveredCount += bestNewTalks.length;

    const stepCharMap = new Map<number, CharacterBadgeInfo>();
    for (const t of bestNewTalks) {
      for (const c of t.characters) {
        if (!stepCharMap.has(c.id)) stepCharMap.set(c.id, c);
      }
    }

    steps.push({
      rank: steps.length + 1,
      fixtureId: bestCand.fixtureId,
      fixtureName: bestCand.fixtureName,
      status: bestCand.status,
      craftedQty: bestCand.craftedQty,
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
