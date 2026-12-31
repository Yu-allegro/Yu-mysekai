import type { ServerRegion, HarvestSiteId, MasterData, MasterGateMaterialGroup, MySekaiState } from '../types/mysekai';
import { unwrapResources, type GateUpgradeItem, type MasterIndex } from './progress';
import { getMapForSite, HARVEST_SITES, resourceKey, summarizeSite } from './mapData';

const RARE_TIER = 3;
const NEAR_LAYERS = 3;

interface Demand {
  id: number;
  A: number;
  D: number;
  R: number | null;
  M: number | null;
}

export interface Candidate extends Demand {
  K: number;
  Q: number;
  points: number;
  B: boolean;
}

interface Supply {
  Q: number;
  points: number;
  unlockNames: string[];
}

export interface PlannedMaterial extends Demand {
  name: string;
  icon?: string;
  stock: number;
  next: number;
  total: number;
  K: number | null;
  gateNames: string[];
  sites: Map<HarvestSiteId, Supply>;
}

type Reason =
  | { kind: 'unlock'; names: string[] }
  | { kind: 'urgent'; missing: number }
  | { kind: 'rare'; tier: number }
  | { kind: 'reserve'; layer: number };

export interface Recommendation extends Candidate {
  name: string;
  icon?: string;
  unlockNames: string[];
  E1: number;
  E: number;
  reasons: Reason[];
}

export interface GatePlan {
  status: 'unsynced' | 'incomplete' | 'maxed' | 'stocked' | 'ready';
  missing: string[];
  materials: PlannedMaterial[];
  sites: Map<HarvestSiteId, Recommendation[]>;
}

export function validRecipe(rows?: MasterGateMaterialGroup[]): rows is MasterGateMaterialGroup[] {
  return !!rows?.length && rows.every(r =>
    Number.isSafeInteger(r.mysekaiMaterialId) && Number.isSafeInteger(r.quantity) && r.quantity > 0);
}

export function isRare(m: Demand) {
  return m.R != null && Number.isSafeInteger(m.R) && m.R >= RARE_TIER;
}

function describe(m: Candidate, names: string[]): Reason[] {
  const reasons: Reason[] = [];
  if (m.B) reasons.push({ kind: 'unlock', names });
  if (m.A > 0) reasons.push({ kind: 'urgent', missing: m.A });
  if (isRare(m)) reasons.push({ kind: 'rare', tier: m.R! });
  if (!m.A && !isRare(m)) reasons.push({ kind: 'reserve', layer: m.K });
  return reasons.slice(0, 2);
}

export function buildGatePlan(
  master: MasterData | null,
  state: MySekaiState | null,
  index: MasterIndex,
  gates: GateUpgradeItem[],
  inventory: Map<number, number> | null,
  region: ServerRegion = 'cn',
): GatePlan {
  const plan: GatePlan = { status: 'unsynced', missing: [], materials: [], sites: new Map() };
  if (!state || typeof state !== 'object' || Array.isArray(state)) return plan;
  plan.status = 'incomplete';
  const userGates = unwrapResources(state).userMysekaiGates;
  const knownGateIds = new Set(master?.mysekaiGates?.map(g => g.id));
  const seenGateIds = new Set<number>();
  const hasInvalidGateList = Array.isArray(userGates) && userGates.some(g => {
    if (!g || typeof g !== 'object' || Array.isArray(g)) return true;
    const gid = g.mysekaiGateId;
    if (!Number.isSafeInteger(gid) || !knownGateIds.has(gid) || seenGateIds.has(gid)) return true;
    seenGateIds.add(gid);
    return false;
  });
  if (!gates.length || hasInvalidGateList) {
    plan.missing.push('大门资料');
  }
  // Layer 1 is each gate's own next level. Never spend the same stock per gate.
  const demand = new Map<number, { layers: Map<number, number>; names: Set<string> }>();
  for (const gate of gates) {
    if (gate.currentLevel == null) {
      plan.missing.push(gate.gateName + '的等级');
      continue;
    }
    if (!gate.maxLevel || gate.currentLevel > gate.maxLevel) {
      plan.missing.push(gate.gateName + '的等级上限');
      continue;
    }
    const levels = index.levelRowByGateAndLevel.get(gate.gateId);
    for (let level = gate.currentLevel + 1; level <= gate.maxLevel; level++) {
      const row = levels?.get(level);
      const costs = row && index.matGroupById.get(row.mysekaiGateMaterialGroupId);
      if (!validRecipe(costs)) {
        plan.missing.push(gate.gateName + '第 ' + level + ' 级配方');
        break;
      }
      const layer = level - gate.currentLevel;
      for (const { mysekaiMaterialId: id, quantity } of costs) {
        let entry = demand.get(id);
        if (!entry) demand.set(id, (entry = { layers: new Map(), names: new Set() }));
        entry.names.add(gate.gateName);
        entry.layers.set(layer, (entry.layers.get(layer) ?? 0) + quantity);
      }
    }
  }
  if (!plan.missing.length && !demand.size) return { ...plan, status: 'maxed' };
  if (!inventory) plan.missing.unshift('材料库存');
  if (!inventory || plan.missing.length) return plan;

  const harvestIds = new Set(master?.mysekaiSites?.filter(s => s.mysekaiSiteCategory === 'harvest')
    .map(s => s.id) ?? HARVEST_SITES);
  for (const [id, { layers, names }] of demand) {
    const stock = inventory.get(id) ?? 0;
    const next = layers.get(1) ?? 0;
    let total = 0;
    let K: number | null = null;
    for (const [layer, amount] of [...layers].sort(([a], [b]) => a - b)) {
      total += amount;
      if (K == null && total > stock) K = layer;
    }
    const meta = index.materialMetaById.get(id);
    const tier = Number(/^rarity_([1-9]\d*)$/.exec(meta?.mysekaiMaterialRarityType ?? '')?.[1]);
    const sources = meta?.mysekaiSiteIds;
    const M = Array.isArray(sources) ? new Set(sources.filter(id => harvestIds.has(id))).size : 0;
    plan.materials.push({
      id, name: meta?.name || '未知材料', icon: meta?.iconAssetbundleName, stock, next, total,
      A: Math.max(0, next - stock), D: Math.max(0, total - stock), K,
      R: Number.isSafeInteger(tier) ? tier : null, M: M || null,
      gateNames: [...names], sites: new Map(),
    });
  }
  plan.materials.sort((a, b) => knownFirst(a.K, b.K) || byGap(a, b));
  plan.status = plan.materials.some(m => m.D > 0) ? 'ready' : 'stocked';
  const keys = plan.materials.map(m => resourceKey({ resourceId: m.id }));
  for (const site of HARVEST_SITES) {
    if (!Array.isArray(getMapForSite(state, site)?.userMysekaiSiteHarvestResourceDrops)) continue;
    const summary = summarizeSite(master, state, site, keys, region);
    const candidates: Recommendation[] = [];
    for (const [i, m] of plan.materials.entries()) {
      const Q = summary.materialCounts[keys[i]] ?? 0;
      const points = summary.selectedPoints.get(keys[i])?.size ?? 0;
      // A single added material can only finish a recipe with exactly one missing kind.
      const unlockNames = gates.filter(g => !g.canUpgrade && g.missingKindCount === 1 &&
        g.materials.some(cost => cost.materialId === m.id && cost.missing > 0 && cost.missing <= Q))
        .map(g => g.gateName);
      m.sites.set(site, { Q, points, unlockNames });
      if (m.K == null || !Q || !points) continue;
      const { id, name, icon, A, D, R, M, K } = m;
      const candidate = { id, A, D, Q, R, M, K, points, B: unlockNames.length > 0 };
      candidates.push({
        ...candidate, name, icon, unlockNames, E1: Math.min(A, Q), E: Math.min(D, Q),
        reasons: describe(candidate, unlockNames),
      });
    }
    plan.sites.set(site, selectSeats(candidates));
  }
  return plan;
}

const urgent = (m: Candidate) => m.A > 0;
const byUnlock = (a: Candidate, b: Candidate) => Number(b.B) - Number(a.B);
function knownFirst(a: number | null, b: number | null, descending = false) {
  const knownA = a != null && Number.isSafeInteger(a) && a > 0;
  const knownB = b != null && Number.isSafeInteger(b) && b > 0;
  if (knownA && knownB) return descending ? b - a : a - b;
  return Number(knownB) - Number(knownA);
}
const byRarity = (a: Candidate, b: Candidate) => knownFirst(a.R, b.R, true);
const bySources = (a: Candidate, b: Candidate) => knownFirst(a.M, b.M);
const byGap = (a: Demand, b: Demand) => b.D - a.D || a.id - b.id;

function orderUrgent(a: Candidate, b: Candidate) {
  return byUnlock(a, b) || byRarity(a, b) ||
    Math.min(b.Q, b.A) - Math.min(a.Q, a.A) || bySources(a, b) || byGap(a, b);
}

function orderReserve(a: Candidate, b: Candidate) {
  return byUnlock(a, b) || a.K - b.K || byRarity(a, b) || bySources(a, b) ||
    Math.min(b.Q, b.D) - Math.min(a.Q, a.D) || byGap(a, b);
}

export function selectSeats<T extends Candidate>(candidates: readonly T[]): T[] {
  let remaining = candidates.filter(m => m && typeof m === 'object' && m.Q > 0 && m.D > 0 && m.points > 0 && m.A >= 0 && m.K > 0 &&
    [m.id, m.Q, m.A, m.D, m.K, m.points].every(Number.isFinite));
  const selected: T[] = [];
  while (remaining.length && selected.length < 3) {
    const U = remaining.filter(urgent).sort(orderUrgent);
    const S = remaining.filter(isRare).sort(orderReserve);
    const uCnt = selected.filter(urgent).length;
    const sCnt = selected.filter(isRare).length;
    let pick: T | undefined;
    if (selected.length === 1 && !sCnt) pick = S[0];
    if (selected.length === 2) {
      pick = U.find(m => m.B);
      if (!pick && uCnt < 2) pick = U[0];
      if (!pick && uCnt >= 2 && sCnt >= 1) pick = S.find(m => m.K <= NEAR_LAYERS);
    }
    // With both U and S empty, all remaining materials are ordinary reserves.
    pick ??= U[0] ?? S[0] ?? remaining.sort(orderReserve)[0];
    selected.push(pick);
    remaining = remaining.filter(m => m.id !== pick.id);
  }
  return selected;
}
