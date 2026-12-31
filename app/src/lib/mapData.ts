import type {
  ServerRegion,
  HarvestDropNode,
  HarvestFixtureNode,
  HarvestMapSite,
  HarvestSiteId,
  MasterData,
  MasterMaterial,
  MasterSiteLayout,
  MySekaiState,
} from '../types/mysekai';

export const HARVEST_SITES: HarvestSiteId[] = [5, 6, 7, 8];

export const SITE_NAMES: Record<HarvestSiteId, string> = {
  5: '初始空地',
  6: '心愿沙滩',
  7: '烂漫花田',
  8: '忘却之所',
};

export const SITE_THEME: Record<
  HarvestSiteId,
  { bg1: string; bg2: string; accent: string; water: string; path: string }
> = {
  5: { bg1: '#6dbb63', bg2: '#8ed27f', accent: '#3b8a4c', water: '#57b8d4', path: '#c7a878' },
  6: { bg1: '#e8d29a', bg2: '#f5e5b8', accent: '#d9b96a', water: '#4fb3d9', path: '#c9a36b' },
  7: { bg1: '#e7a6c8', bg2: '#f6c8de', accent: '#d879ad', water: '#74c6d8', path: '#d99a86' },
  8: { bg1: '#7f8fa6', bg2: '#9aabc0', accent: '#5e6f86', water: '#6fa8c9', path: '#8a95a5' },
};

export interface AffineCal {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export const BG_CAL: Record<HarvestSiteId, AffineCal> = {
  5: { a: 0.0603, b: -33.3237, c: 958.8977, d: -33.1724, e: 0.0685, f: 500.4428 },
  6: { a: 20.539, b: 0.1748, c: 955.8642, d: 0.0421, e: -20.6465, f: 621.7887 },
  7: { a: -0.2917, b: -24.9333, c: 894.525, d: -24.3208, e: 0.2458, f: 562.4125 },
  8: { a: 31.3038, b: -6.5589, c: 1345.1316, d: 0.3777, e: -32.578, f: 513.5287 },
};

export const CALIB_MARKS: Record<HarvestSiteId, Array<[string, number, number]>> = {
  5: [
    ['#00f', 4, -11],
    ['#f00', -1, 10],
    ['#a0f', -13, 9],
  ],
  6: [
    ['#00f', 1, 20],
    ['#a0f', -8, 14],
    ['#f00', 26, 19],
  ],
  7: [
    ['#00f', 1, -2],
    ['#a0f', 5, -22],
    ['#f00', -7, -10],
  ],
  8: [
    ['#00f', -3, -7],
    ['#f00', 7, -3],
    ['#a0f', -12, -7],
  ],
};

export const TYPE_CN: Record<string, string> = {
  wood: '木材',
  mineral: '矿石',
  plant: '植物',
  birthday_plant: '生日祝福花',
  toolbox: '工具箱',
  treasure_box_transport: '运输宝箱',
  treasure_box_fixed: '固定宝箱',
  other: '其他',
  driftage: '漂流物',
  tone: '音色',
};

export const TYPE_EMOJI: Record<string, string> = {
  wood: '🌲',
  mineral: '🪨',
  plant: '🌸',
  birthday_plant: '💐',
  toolbox: '🧰',
  treasure_box_transport: '🎁',
  treasure_box_fixed: '🎁',
  other: '✨',
  driftage: '🍃',
  tone: '🎵',
  '': '❔',
};

export const EVENT_MATERIALS: MasterMaterial[] = [
  {
    id: 201,
    resourceType: 'material',
    name: '苍蓝旋律水滴',
    iconAssetbundleName: 'cn_event_melody_drop_201',
  },
];

export interface KeyedMaterial extends MasterMaterial {
  key: string;
}

export function resourceKey(d: { resourceType?: string; resourceId: number }): string {
  return (d.resourceType || 'mysekai_material') + ':' + d.resourceId;
}

export function dropQuantity(d: { quantity?: number }): number {
  return typeof d.quantity === 'number' && Number.isFinite(d.quantity) && d.quantity >= 0
    ? d.quantity
    : 1;
}

interface MasterMapIndex {
  allMaterials: KeyedMaterial[];
  materialByKey: Map<string, KeyedMaterial>;
  fixtureTypeById: Map<number, string>;
  siteLevelIdBySiteId: Map<number, number>;
  siteLayoutByLevelId: Map<number, MasterSiteLayout>;
}

const masterIndexCache = { cn: new WeakMap<MasterData, MasterMapIndex>(), jp: new WeakMap<MasterData, MasterMapIndex>() };

function buildMasterMapIndex(master: MasterData | null, region: ServerRegion): MasterMapIndex {
  const allMaterials: KeyedMaterial[] = [];
  const materialByKey = new Map<string, KeyedMaterial>();

  for (const m of region === 'cn' ? EVENT_MATERIALS : []) {
    const item: KeyedMaterial = { ...m, key: resourceKey({ resourceType: m.resourceType, resourceId: m.id }) };
    allMaterials.push(item);
    if (!materialByKey.has(item.key)) materialByKey.set(item.key, item);
  }
  for (const m of master?.mysekaiMaterials || []) {
    const item: KeyedMaterial = {
      ...m,
      resourceType: 'mysekai_material',
      key: resourceKey({ resourceType: 'mysekai_material', resourceId: m.id }),
    };
    allMaterials.push(item);
    if (!materialByKey.has(item.key)) materialByKey.set(item.key, item);
  }

  const fixtureTypeById = new Map<number, string>();
  for (const f of master?.mysekaiSiteHarvestFixtures || []) {
    fixtureTypeById.set(f.id, f.mysekaiSiteHarvestFixtureType || 'other');
  }

  const siteLevelIdBySiteId = new Map<number, number>();
  for (const lv of master?.mysekaiSiteLevels || []) {
    if (!siteLevelIdBySiteId.has(lv.mysekaiSiteId)) {
      siteLevelIdBySiteId.set(lv.mysekaiSiteId, lv.id);
    }
  }

  const siteLayoutByLevelId = new Map<number, MasterSiteLayout>();
  for (const lay of master?.mysekaiSiteLayouts || []) {
    const cur = siteLayoutByLevelId.get(lay.mysekaiSiteLevelId);
    if (!cur || (cur.mysekaiLayoutType !== 'floor' && lay.mysekaiLayoutType === 'floor')) {
      siteLayoutByLevelId.set(lay.mysekaiSiteLevelId, lay);
    }
  }

  return { allMaterials, materialByKey, fixtureTypeById, siteLevelIdBySiteId, siteLayoutByLevelId };
}

const EMPTY_MASTER_INDEX = { cn: buildMasterMapIndex(null, 'cn'), jp: buildMasterMapIndex(null, 'jp') };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function getMasterMapIndex(master: MasterData | null, region: ServerRegion = 'cn'): MasterMapIndex {
  if (!isPlainObject(master)) return EMPTY_MASTER_INDEX[region];
  let idx = masterIndexCache[region].get(master);
  if (!idx) {
    idx = buildMasterMapIndex(master, region);
    masterIndexCache[region].set(master, idx);
  }
  return idx;
}

export function getAllMaterials(master: MasterData | null, region: ServerRegion = 'cn'): KeyedMaterial[] {
  return getMasterMapIndex(master, region).allMaterials;
}

export function getSiteLevelId(master: MasterData | null, siteId: number): number | null {
  return getMasterMapIndex(master).siteLevelIdBySiteId.get(siteId) ?? null;
}

export function getSiteLayout(master: MasterData | null, levelId: number | null): MasterSiteLayout | null {
  if (levelId == null) return null;
  return getMasterMapIndex(master).siteLayoutByLevelId.get(levelId) ?? null;
}

export function getMapForSite(mysekai: MySekaiState | null, siteId: number): HarvestMapSite | null {
  if (!isPlainObject(mysekai)) return null;
  const src = isPlainObject(mysekai.updatedResources) ? mysekai.updatedResources : mysekai;
  const maps = src.userMysekaiHarvestMaps;
  if (!Array.isArray(maps)) return null;
  return maps.find((x) => x?.mysekaiSiteId === siteId) || null;
}

export function getFixtureType(master: MasterData | null, f: HarvestFixtureNode): string {
  const id = f.mysekaiSiteHarvestFixtureId || f.mysekaiFixtureId;
  if (id == null) return 'other';
  return getMasterMapIndex(master).fixtureTypeById.get(id) || 'other';
}

const MATERIAL_COLORS: Record<string, string> = {
  wood: '#b9804b',
  mineral: '#9eb1c7',
  plant: '#e58cb6',
  birthday_party: '#f48fb1',
  junk: '#b0bec5',
  toolbox: '#8fc7e7',
};

export function colorForMaterial(m: MasterMaterial | null): string {
  const t = m?.mysekaiMaterialType;
  return (t && Object.prototype.hasOwnProperty.call(MATERIAL_COLORS, t) && MATERIAL_COLORS[t]) || '#87c8e8';
}

export interface SiteSummary {
  fixtures: HarvestFixtureNode[];
  dropsByPos: Map<string, HarvestDropNode[]>;
  dropsCount: number;
  fixturesCount: number;
  uniqueResources: number;
  uniquePoints: number;
  typeCounts: Record<string, number>;
  materialCounts: Record<string, number>;
  presentMaterials: Array<KeyedMaterial & { totalQuantity: number }>;
  materialByKey: Map<string, KeyedMaterial>;
  selectedPoints: Map<string, Set<string>>;
  highDropsByPos: Record<string, { x: number; z: number; mat: KeyedMaterial | null; count: number }>;
}

interface DropPointAgg {
  x: number;
  z: number;
  posKey: string;
  label: string;
  count: number;
  firstOrder: number;
}

interface BaseSiteData extends Omit<SiteSummary, 'materialByKey' | 'selectedPoints' | 'highDropsByPos'> {
  dropPointsByKey: Map<string, DropPointAgg[]>;
}

const baseSiteCache = new WeakMap<MySekaiState, WeakMap<MasterMapIndex, Map<HarvestSiteId, BaseSiteData>>>();

function isDepleted(fixture?: HarvestFixtureNode): boolean {
  const status = fixture?.userMysekaiSiteHarvestFixtureStatus;
  return status === 'harvested' || status === 'destroyed';
}

function buildBaseSiteData(
  master: MasterData | null,
  idx: MasterMapIndex,
  mysekai: MySekaiState | null,
  siteId: HarvestSiteId,
): BaseSiteData {
  const map = getMapForSite(mysekai, siteId);
  const fixtures = Array.isArray(map?.userMysekaiSiteHarvestFixtures) ? map.userMysekaiSiteHarvestFixtures : [];
  const drops: HarvestDropNode[] = Array.isArray(map?.userMysekaiSiteHarvestResourceDrops)
    ? map.userMysekaiSiteHarvestResourceDrops
    : [];
  const typeCounts: Record<string, number> = Object.create(null);
  const fixtureByPos = new Map<string, HarvestFixtureNode>();
  for (const f of fixtures) {
    if (!Number.isFinite(f?.positionX) || !Number.isFinite(f.positionZ)) continue;
    const t = getFixtureType(master, f);
    typeCounts[t] = (typeCounts[t] || 0) + 1;
    const posKey = `${f.positionX},${f.positionZ}`;
    const previous = fixtureByPos.get(posKey);
    if (!previous || (isDepleted(previous) && !isDepleted(f))) fixtureByPos.set(posKey, f);
  }

  const materialCounts: Record<string, number> = Object.create(null);
  const uniquePointKeys = new Set<string>();
  const resourceKeys = new Set<string>();
  const dropsByPos = new Map<string, HarvestDropNode[]>();
  const dropPointsByKey = new Map<string, DropPointAgg[]>();
  const pointAggByKeyAndPos = new Map<string, Map<string, DropPointAgg>>();

  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    if (!Number.isFinite(d?.positionX) || !Number.isFinite(d.positionZ) || !Number.isFinite(d.resourceId)) continue;
    const k = resourceKey(d);
    const posKey = `${d.positionX},${d.positionZ}`;
    const quantity = dropQuantity(d);
    // Overview counts include zero-quantity records. Standalone drops have no fixture.
    uniquePointKeys.add(posKey);
    resourceKeys.add(k);
    if (d.quantity !== undefined && (!Number.isSafeInteger(d.quantity) || d.quantity < 0)) continue;
    if (!quantity || quantity > Number.MAX_SAFE_INTEGER || isDepleted(fixtureByPos.get(posKey))) continue;
    materialCounts[k] = (materialCounts[k] || 0) + quantity;
    let details = dropsByPos.get(posKey);
    if (!details) dropsByPos.set(posKey, (details = []));
    details.push(d);

    let posMap = pointAggByKeyAndPos.get(k);
    if (!posMap) {
      posMap = new Map();
      pointAggByKeyAndPos.set(k, posMap);
    }
    let agg = posMap.get(posKey);
    if (!agg) {
      agg = { x: d.positionX, z: d.positionZ, posKey, label: `(${posKey})`, count: 0, firstOrder: i };
      posMap.set(posKey, agg);
      let list = dropPointsByKey.get(k);
      if (!list) {
        list = [];
        dropPointsByKey.set(k, list);
      }
      list.push(agg);
    }
    agg.count += quantity;
  }

  const presentMaterials: Array<KeyedMaterial & { totalQuantity: number }> = [];
  for (let i = 0; i < idx.allMaterials.length; i++) {
    const m = idx.allMaterials[i];
    const totalQuantity = materialCounts[m.key];
    if (totalQuantity > 0) {
      presentMaterials.push({ ...m, totalQuantity });
    }
  }

  return {
    fixtures: [...fixtureByPos.values()],
    dropsByPos,
    dropsCount: drops.length,
    fixturesCount: fixtures.length,
    uniqueResources: resourceKeys.size,
    uniquePoints: uniquePointKeys.size,
    typeCounts,
    materialCounts,
    presentMaterials,
    dropPointsByKey,
  };
}

export function summarizeSite(
  master: MasterData | null,
  mysekai: MySekaiState | null,
  siteId: HarvestSiteId,
  selectedKeys: string[],
  region: ServerRegion = 'cn',
): SiteSummary {
  const idx = getMasterMapIndex(master, region);
  let base: BaseSiteData | undefined;

  if (isPlainObject(mysekai)) {
    let byMaster = baseSiteCache.get(mysekai);
    if (!byMaster) {
      byMaster = new WeakMap();
      baseSiteCache.set(mysekai, byMaster);
    }
    let bySite = byMaster.get(idx);
    if (!bySite) {
      bySite = new Map();
      byMaster.set(idx, bySite);
    }
    base = bySite.get(siteId);
    if (!base) {
      base = buildBaseSiteData(master, idx, mysekai, siteId);
      bySite.set(siteId, base);
    }
  } else {
    base = buildBaseSiteData(master, idx, null, siteId);
  }

  const selectedPoints = new Map<string, Set<string>>();
  const highDropsByPos: SiteSummary['highDropsByPos'] = {};
  const firstOrderByPos = new Map<string, number>();
  const uniqueSelectedKeys = Array.from(new Set(selectedKeys));

  for (let i = 0; i < uniqueSelectedKeys.length; i++) {
    const key = uniqueSelectedKeys[i];
    const ptsSet = new Set<string>();
    selectedPoints.set(key, ptsSet);
    const aggs = base.dropPointsByKey.get(key);
    if (!aggs) continue;
    const mat = idx.materialByKey.get(key) ?? null;
    for (let j = 0; j < aggs.length; j++) {
      const agg = aggs[j];
      ptsSet.add(agg.label);
      const hit = highDropsByPos[agg.posKey];
      if (!hit) {
        highDropsByPos[agg.posKey] = { x: agg.x, z: agg.z, mat, count: agg.count };
        firstOrderByPos.set(agg.posKey, agg.firstOrder);
      } else {
        hit.count += agg.count;
        if (agg.firstOrder < firstOrderByPos.get(agg.posKey)!) {
          firstOrderByPos.set(agg.posKey, agg.firstOrder);
          hit.mat = mat;
        }
      }
    }
  }

  return {
    fixtures: base.fixtures.slice(),
    dropsByPos: new Map([...base.dropsByPos].map(([pos, drops]) => [pos, drops.slice()])),
    dropsCount: base.dropsCount,
    fixturesCount: base.fixturesCount,
    uniqueResources: base.uniqueResources,
    uniquePoints: base.uniquePoints,
    typeCounts: Object.assign(Object.create(null), base.typeCounts),
    materialCounts: Object.assign(Object.create(null), base.materialCounts),
    presentMaterials: base.presentMaterials.slice(),
    materialByKey: new Map(idx.materialByKey),
    selectedPoints,
    highDropsByPos,
  };
}
