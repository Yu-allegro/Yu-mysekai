import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MasterData, MySekaiState } from '../types/mysekai';
import { computeGateUpgradeSummary, computeProgressSnapshot } from './progress';
import { selectSeats, type Candidate } from './gatePlan';

// 甲 1→4，乙 2→3，丙已满。已走过的配方使用大数，便于发现错误累计。
function scenario(stock = [12, 2, 1], levels = [1, 2, 1]) {
  const recipes = [
    [11, 1, [[1, 999]]],
    [11, 2, [[1, 6], [1, 4], [2, 2]]],
    [11, 3, [[1, 5], [2, 2], [3, 1]]],
    [11, 4, [[1, 7], [3, 3], [4, 9]]],
    [22, 1, [[1, 999]]],
    [22, 2, [[1, 999]]],
    [22, 3, [[1, 10], [2, 1]]],
    [33, 1, [[1, 999]]],
  ] as const;
  const gates = ['甲', '乙', '丙'].map((name, i) => ({ id: (i + 1) * 11, unit: name, name }));
  const master: MasterData = {
    mysekaiGates: gates,
    mysekaiGateLevels: recipes.map(([mysekaiGateId, level], i) => ({
      id: i + 1, level, mysekaiGateId, mysekaiGateMaterialGroupId: 900 + i,
    })),
    mysekaiGateMaterialGroups: recipes.flatMap(([, , costs], i) =>
      costs.map(([mysekaiMaterialId, quantity], j) => ({
        id: i * 10 + j + 1, groupId: 900 + i, mysekaiMaterialId, quantity,
      })),
    ),
    mysekaiMaterials: [
      { id: 1, name: '木', mysekaiMaterialRarityType: 'rarity_1', mysekaiSiteIds: [5, 5, 6, 1, 99] },
      { id: 2, name: '玻璃', mysekaiMaterialRarityType: 'rarity_1', mysekaiSiteIds: [5] },
      { id: 3, name: '钻石', mysekaiMaterialRarityType: 'rarity_3', mysekaiSiteIds: [5, 6] },
      { id: 4, name: '记忆', mysekaiMaterialRarityType: 'unknown', mysekaiSiteIds: [] },
    ],
  };
  const drop = (resourceId: number, quantity: number, positionX = 1, resourceType = 'mysekai_material') =>
    ({ resourceId, resourceType, quantity, positionX, positionZ: 0 });
  const state: MySekaiState = {
    now: 1800000000000,
    updatedResources: {
      userMysekaiGates: gates.map(({ id }, i) => ({ mysekaiGateId: id, mysekaiGateLevel: levels[i] })),
      userMysekaiMaterials: stock.map((quantity, i) => ({ mysekaiMaterialId: i + 1, quantity })),
      userMysekaiHarvestMaps: [
        {
          mysekaiSiteId: 5,
          userMysekaiSiteHarvestFixtures: [1, 2, 3].map(positionX => ({
            positionX, positionZ: 0, userMysekaiSiteHarvestFixtureStatus: positionX === 3 ? 'harvested' : 'spawned',
          })),
          userMysekaiSiteHarvestResourceDrops: [
            drop(1, 4), drop(1, 5), drop(2, 5), drop(1, 4, 2), drop(3, 6, 2),
            drop(1, 100, 3), drop(4, 0), drop(4, 9, 1, 'material'), drop(4, 9, 1, 'mysekai_fixture'),
          ],
        },
        {
          mysekaiSiteId: 6,
          userMysekaiSiteHarvestFixtures: [{ positionX: 1, positionZ: 0 }],
          userMysekaiSiteHarvestResourceDrops: [drop(1, 4)],
        },
        { mysekaiSiteId: 7, userMysekaiSiteHarvestFixtures: [], userMysekaiSiteHarvestResourceDrops: [] },
      ],
    },
  };
  return { master, state };
}

function summary({ master, state }: ReturnType<typeof scenario>) {
  return computeGateUpgradeSummary(master, state, {});
}

describe('shared gate plan', () => {
  it('deducts stock once and first exceeds stock on a common layer, including the last level', () => {
    const { plan, upgradableCount } = summary(scenario());
    expect(upgradableCount).toBe(2);
    expect(plan.status).toBe('ready');
    expect(plan.materials).toHaveLength(4);
    const byId = new Map(plan.materials.map(m => [m.id, m]));
    expect(byId.get(1)).toMatchObject({
      stock: 12, next: 20, total: 32, A: 8, D: 20, K: 1, R: 1, M: 2, gateNames: ['甲', '乙'],
    });
    expect(byId.get(2)).toMatchObject({ stock: 2, next: 3, total: 5, A: 1, D: 3, K: 1 });
    // 甲第 3 级耗尽钻石但尚未短缺，第 4 级才首次不够。
    expect(byId.get(3)).toMatchObject({ next: 0, total: 4, A: 0, D: 3, K: 3, R: 3 });
    expect(byId.get(4)).toMatchObject({ next: 0, total: 9, D: 9, K: 3, R: null, M: null });
    expect(byId.get(1)?.sites.get(5)).toMatchObject({ Q: 13, points: 2, unlockNames: [] });
    expect(byId.get(1)?.sites.get(6)).toMatchObject({ Q: 4, points: 1 });
    expect(plan.sites.get(5)).toMatchObject([
      { id: 1, Q: 13, B: false, E1: 8, E: 13 },
      { id: 3, Q: 6, B: false, E1: 0, E: 3 },
      { id: 2, Q: 5, B: false, E1: 1, E: 3 },
    ]);
    for (const item of plan.sites.get(5)!) {
      expect(item.reasons.length).toBeGreaterThan(0);
      expect(item.reasons.length).toBeLessThanOrEqual(2);
    }
    expect(plan.sites.get(6)).toMatchObject([{ id: 1, E1: 4, E: 4 }]);
    expect(plan.sites.get(7) ?? []).toEqual([]);
    expect(plan.sites.get(8) ?? []).toEqual([]);
  });

  it('tests each complete next recipe independently, adding only this material on this map', () => {
    // 5 + 13 = 18，可分别满足两门各 10，尚不足以同时升级。
    const { plan } = summary(scenario([5, 2]));
    expect(plan.sites.get(5)?.[0]).toMatchObject({ id: 1, B: true, unlockNames: ['甲', '乙'] });
    expect(plan.sites.get(6)?.[0]).toMatchObject({ id: 1, B: false, unlockNames: [] });
    const mixed = summary(scenario([5, 1])).plan;
    expect(mixed.sites.get(5)?.[0]).toMatchObject({ id: 1, B: true, unlockNames: ['乙'] });
    const empty = summary(scenario([])).plan;
    expect(empty.status).toBe('ready');
    expect(empty.sites.get(5)).toMatchObject([
      { id: 1, A: 20, B: false }, { id: 3, B: false }, { id: 2, A: 3, B: false },
    ]);
  });

  it('distinguishes absent data, incomplete inputs, fully stocked and maxed gates', () => {
    const { master } = scenario();
    expect(computeGateUpgradeSummary(master, null, {}).plan.status).toBe('unsynced');
    const noStock = scenario();
    delete noStock.state.updatedResources!.userMysekaiMaterials;
    const partial = scenario();
    partial.state.updatedResources!.userMysekaiGates!.pop();
    const noRecipe = scenario();
    noRecipe.master.mysekaiGateMaterialGroups = noRecipe.master.mysekaiGateMaterialGroups!.filter(r => r.groupId !== 903);
    const gap = scenario();
    gap.master.mysekaiGateLevels!.splice(2, 1);
    for (const fixture of [noStock, partial, noRecipe, gap]) {
      const { plan } = summary(fixture);
      expect(plan.status).toBe('incomplete');
      expect([...plan.sites.values()].flat()).toEqual([]);
    }
    const stocked = summary(scenario([32, 5, 4, 9]));
    expect(stocked.plan.status).toBe('stocked');
    expect(stocked.gates[0].consecutiveUpgradableLevels).toBe(3);
    expect([...stocked.plan.sites.values()].flat()).toEqual([]);
    expect(summary(scenario([], [4, 3, 1])).plan.status).toBe('maxed');
  });

  it('is order independent, finite, nonnegative and leaves its inputs unchanged', () => {
    for (const stock of [[], [19, 2], [20, 3], [25, 5, 1], [90, 90, 90, 90]]) {
      const input = scenario(stock);
      const shuffled = structuredClone(input);
      const { plan } = summary(input);
      expect(input).toEqual(shuffled);
      const { master, state } = shuffled;
      for (const rows of Object.values(master)) rows.reverse();
      const resources = state.updatedResources!;
      resources.userMysekaiGates!.reverse();
      resources.userMysekaiMaterials!.reverse();
      for (const site of resources.userMysekaiHarvestMaps!.reverse()) {
        site.userMysekaiSiteHarvestResourceDrops!.reverse();
        site.userMysekaiSiteHarvestFixtures!.reverse();
      }
      expect(summary(shuffled).plan).toEqual(plan);
      for (const m of plan.materials) {
        expect(m.A).toBe(Math.max(0, m.next - m.stock));
        expect(m.D).toBe(Math.max(0, m.total - m.stock));
        if (m.D > 0) expect(m.K === 1).toBe(m.A > 0);
        expect([m.A, m.D, m.next, m.total, m.stock, m.K ?? 0].every(Number.isFinite)).toBe(true);
      }
      for (const seats of plan.sites.values()) {
        expect(seats.length).toBeLessThanOrEqual(3);
        expect(new Set(seats.map(m => m.id)).size).toBe(seats.length);
      }
    }
  });
});

const candidate = (id: number, overrides: Partial<Candidate> = {}): Candidate => ({
  id, A: 1, D: 10, Q: 1, R: 1, M: 2, K: 1, B: false, points: 1, ...overrides,
});
const ids = (items: Candidate[]) => selectSeats(items).map(m => m.id);

describe('dynamic seats', () => {
  const baseline = {
    心愿木材: candidate(1, { A: 50, D: 500, Q: 80, M: 3 }),
    硬质木材: candidate(2, { A: 15, D: 100, Q: 8, M: 1 }),
    钻石: candidate(3, { A: 0, D: 8, R: 3, M: 4, K: 6 }),
    四叶草: candidate(4, { A: 0, D: 5, R: 3, K: 3 }),
    玻璃: candidate(5, { D: 1 }),
  };
  const samples: [Partial<Record<keyof typeof baseline, Partial<Candidate>>>, string][] = [
    [{}, '心愿木材 四叶草 硬质木材'],
    [{ 玻璃: { B: true } }, '玻璃 四叶草 心愿木材'],
    [{ 钻石: { K: 2 } }, '心愿木材 钻石 硬质木材'],
    [{ 硬质木材: { R: 3 } }, '硬质木材 心愿木材 四叶草'],
    [{ 心愿木材: { B: true }, 玻璃: { B: true } }, '心愿木材 四叶草 玻璃'],
    [{ 四叶草: { D: 0 } }, '心愿木材 钻石 硬质木材'],
  ];
  it.each(samples)('PLANS §8 %j → %s', (changes, expected) => {
    const names = Object.keys(baseline) as (keyof typeof baseline)[];
    const items = names.map(name => ({ ...baseline[name], ...changes[name] }));
    const before = structuredClone(items);
    for (const input of [items, [...items].reverse()]) {
      expect(ids(input).map(id => names[id - 1]).join(' ')).toBe(expected);
    }
    expect(items).toEqual(before);
  });

  it('filters empty opportunities before picking and stops when candidates run out', () => {
    expect(ids([])).toEqual([]);
    expect(ids([candidate(1, { Q: 0 }), candidate(2, { points: 0 }), baseline.钻石])).toEqual([3]);
    expect(ids([baseline.钻石, baseline.玻璃])).toEqual([5, 3]);
    expect(ids([baseline.钻石, baseline.四叶草, baseline.玻璃])).toEqual([5, 4, 3]);
  });

  it('protects one rare even with three unlocks, but a second rare beyond layer 3 must wait', () => {
    const urgent = [1, 2, 3].map(id => candidate(id, { B: true }));
    expect(ids([...urgent, baseline.四叶草])).toEqual([1, 4, 2]);
    const overlap = [candidate(1, { R: 3 }), candidate(2), candidate(3)];
    expect(ids([...overlap, baseline.四叶草])).toEqual([1, 2, 4]);
    expect(ids([...overlap, { ...baseline.四叶草, K: 4 }])).toEqual([1, 2, 3]);
    expect(ids([...urgent, candidate(5, { B: true, R: 3 }), baseline.四叶草])).toEqual([5, 1, 2]);
  });

  it('uses reserve order for a protected second seat even when both rare candidates are urgent', () => {
    const a = candidate(1, { B: true });
    const b = candidate(2, { R: 3, M: 2, A: 10, Q: 10 });
    const c = candidate(3, { R: 3, M: 1 });
    expect(ids([a, b, c])).toEqual([1, 3, 2]);
    expect(ids([b, c])).toEqual([2, 3]);
  });

  it('uses urgent tie breakers in order, capping immediate benefit and ranking unknowns last', () => {
    const cases: [Partial<Candidate>, Partial<Candidate>][] = [
      [{ B: true }, { R: 3 }],
      [{ R: 2 }, { A: 9, Q: 9 }],
      [{ A: 2, Q: 2 }, { Q: 80, M: 1 }],
      [{ M: 1 }, { D: 100 }],
      [{ D: 12 }, {}],
      [{}, { R: null, A: 10, Q: 10 }],
      [{}, { M: null, D: 100 }],
    ];
    for (const [first, second] of cases) {
      expect(ids([candidate(1, second), candidate(2, first)])).toEqual([2, 1]);
    }
    expect(ids([candidate(8), candidate(7), candidate(5), candidate(6)])).toEqual([5, 6, 7]);
  });

  it('protects rare over ordinary reserves, then uses layer, rarity, sources, capped benefit, gap and ID', () => {
    const reserve = (id: number, patch: Partial<Candidate>) => candidate(id, { A: 0, K: 2, ...patch });
    expect(ids([reserve(1, { M: 1 }), baseline.钻石, baseline.四叶草])).toEqual([4, 3, 1]);
    const cases: [Partial<Candidate>, Partial<Candidate>][] = [
      [{ K: 2 }, { K: 3, R: 2 }],
      [{ R: 2 }, { M: 1 }],
      [{ M: 1 }, { Q: 10 }],
      [{ Q: 2 }, { D: 1, Q: 99 }],
      [{ D: 12 }, {}],
      [{}, { M: null, Q: 10 }],
      [{}, { R: null, M: 1 }],
    ];
    for (const [first, second] of cases) {
      expect(ids([reserve(1, second), reserve(2, first)])).toEqual([2, 1]);
    }
    expect(ids([reserve(9, {}), reserve(8, {}), reserve(7, {}), reserve(6, {})])).toEqual([6, 7, 8]);
  });
});

describe('gate plan review cases', () => {
  it('keeps double-role picks eligible for the near-rare third rule and honors unlocks first', () => {
    const overlap = [candidate(3, { R: 3 }), candidate(4, { R: 4 })];
    const near = candidate(5, { R: 3, A: 0, K: 3 });
    expect(ids([...overlap, candidate(2), near])).toEqual([4, 3, 5]);
    expect(ids([candidate(1, { B: true }), ...overlap, candidate(2), near])).toEqual([1, 4, 3]);
    expect(ids([candidate(1), candidate(2, { A: 0, K: 2 }), candidate(3, { A: 0, K: 3 })])).toEqual([1, 2, 3]);
    expect(ids([candidate(2, { R: null, M: null }), candidate(1, { R: null, M: null })])).toEqual([1, 2]);
    expect(ids([candidate(1, { M: 0 }), candidate(2), candidate(3, { Q: Infinity })])).toEqual([2, 1]);
  });

  it('does not infer stock, levels, or available drops from invalid data', () => {
    for (const value of [-1, NaN, 1.5, Infinity]) {
      expect(summary(scenario([value])).plan.status).toBe('incomplete');
      expect(summary(scenario([], [value, 2, 1])).plan.status).toBe('incomplete');
    }
    expect(summary(scenario([], [5, 2, 1])).plan.status).toBe('incomplete');
    const invalid = scenario();
    invalid.state.updatedResources!.userMysekaiHarvestMaps![0].userMysekaiSiteHarvestResourceDrops!
      .forEach((d, i) => { d.quantity = [NaN, Infinity, -1][i % 3]; });
    expect(summary(invalid).plan.sites.get(5)).toEqual([]);
  });

  it('uses harvest site categories when present and ignores extra non-harvest sites', () => {
    const { master, state } = scenario();
    Object.assign(master, { mysekaiSites: [
      { id: 5, mysekaiSiteCategory: 'harvest' }, { id: 6, mysekaiSiteCategory: 'delivery' },
    ] });
    expect(computeGateUpgradeSummary(master, state, {}).plan.materials.find(m => m.id === 1)?.M).toBe(1);
  });

  it('rejects duplicate or unknown gate IDs regardless of array order', () => {
    const conflict = scenario([0, 0, 0], [1, 2, 1]);
    conflict.state.updatedResources!.userMysekaiGates!.push({ mysekaiGateId: 11, mysekaiGateLevel: 3 });
    expect(summary(conflict).plan.status).toBe('incomplete');
    conflict.state.updatedResources!.userMysekaiGates!.reverse();
    expect(summary(conflict).plan.status).toBe('incomplete');

    const badAndGood = scenario([0, 0, 0], [-5, 2, 1]);
    badAndGood.state.updatedResources!.userMysekaiGates!.push({ mysekaiGateId: 11, mysekaiGateLevel: 3 });
    expect(summary(badAndGood).plan.status).toBe('incomplete');
    badAndGood.state.updatedResources!.userMysekaiGates!.reverse();
    expect(summary(badAndGood).plan.status).toBe('incomplete');

    const unknown = scenario([0, 0, 0], [1, 2, 1]);
    unknown.state.updatedResources!.userMysekaiGates!.push({ mysekaiGateId: 999, mysekaiGateLevel: 1 });
    expect(summary(unknown).plan.status).toBe('incomplete');
  });

  it('handles Seat 3 Rule 4 fallback, structured reason truncation, and corrupted state inputs', () => {
    const farRare = candidate(4, { A: 0, D: 10, R: 3, K: 4 });
    const ordinary = candidate(5, { A: 0, D: 10, R: 1, K: 2 });
    const picks = selectSeats([
      candidate(1, { R: 3 }),
      candidate(2, { R: 1 }),
      farRare,
      ordinary,
    ]);
    expect(picks.map(p => p.id)).toEqual([1, 2, 4]);

    const { plan } = summary(scenario([12, 2, 1]));
    const first = plan.sites.get(5)![0];
    expect(first.id).toBe(1);
    expect(first.reasons).toEqual([{ kind: 'urgent', missing: 8 }]);

    const unlockScenario = summary(scenario([5, 2, 0]));
    const unlockWood = unlockScenario.plan.sites.get(5)![0];
    expect(unlockWood.reasons).toEqual([
      { kind: 'unlock', names: ['甲', '乙'] },
      { kind: 'urgent', missing: 15 },
    ]);

    const rareUnlock = scenario([5, 2, 0]);
    rareUnlock.master.mysekaiMaterials![0].mysekaiMaterialRarityType = 'rarity_3';
    expect(summary(rareUnlock).plan.sites.get(5)![0].reasons).toEqual([
      { kind: 'unlock', names: ['甲', '乙'] },
      { kind: 'urgent', missing: 15 },
    ]);

    const { master } = scenario();
    expect(computeGateUpgradeSummary(master, 'corrupt' as unknown as MySekaiState, {}).plan.status).toBe('unsynced');
    expect(computeGateUpgradeSummary(master, 123 as unknown as MySekaiState, {}).plan.status).toBe('unsynced');
    expect(computeGateUpgradeSummary(master, [] as unknown as MySekaiState, {}).plan.status).toBe('unsynced');

    const falsyUr = {
      updatedResources: '',
      userMysekaiGates: [11, 22, 33].map((id, i) => ({ mysekaiGateId: id, mysekaiGateLevel: [1, 2, 1][i] })),
      userMysekaiMaterials: [],
      userMysekaiHarvestMaps: scenario().state.updatedResources!.userMysekaiHarvestMaps,
    } as unknown as MySekaiState;
    expect(computeGateUpgradeSummary(master, falsyUr, {}).plan.sites.get(5)?.length).toBeGreaterThan(0);

    const badChars = {
      updatedResources: {
        userMysekaiGates: [{ mysekaiGateId: 11, mysekaiGateLevel: 1, isSettingAtHomeSite: true }],
        userMysekaiGateCharacters: 123,
      },
      userMysekaiGateCharacterVisit: { userMysekaiGateCharacters: { bad: 1 } },
    } as unknown as MySekaiState;
    expect(() => computeProgressSnapshot({} as never, badChars, master)).not.toThrow();

    expect(() => selectSeats([null as unknown as Candidate, candidate(1, { K: 0 }), candidate(2, { A: -1 }), candidate(3)])).not.toThrow();
    expect(selectSeats([null as unknown as Candidate, candidate(1, { K: 0 }), candidate(2, { A: -1 }), candidate(3)]).map(m => m.id)).toEqual([3]);
  });

  it('ignores fractional drop quantities in Q, E1, E and B calculations', () => {
    const fixture = scenario([12, 2, 1]);
    fixture.state.updatedResources!.userMysekaiHarvestMaps![0].userMysekaiSiteHarvestResourceDrops = [
      { resourceId: 1, resourceType: 'mysekai_material', quantity: 1.5, positionX: 1, positionZ: 0 },
      { resourceId: 2, resourceType: 'mysekai_material', quantity: 0.1, positionX: 1, positionZ: 0 },
      { resourceId: 2, resourceType: 'mysekai_material', quantity: 0.2, positionX: 1, positionZ: 0 },
    ];
    expect(summary(fixture).plan.sites.get(5)).toEqual([]);
  });
});

it('derives the CN plan from all bundled gate groups, including unknown sources and the final layer', () => {
  const master: MasterData = JSON.parse(readFileSync(new URL('../../../public/master/master.json', import.meta.url), 'utf8'));
  const gates = master.mysekaiGates!;
  const state = { updatedResources: {
    userMysekaiGates: gates.map(g => ({ mysekaiGateId: g.id, mysekaiGateLevel: 0 })),
    userMysekaiMaterials: [],
  } };
  const { plan } = computeGateUpgradeSummary(master, state, {});
  expect(plan.materials).toHaveLength(50);
  expect(plan.materials.filter(m => m.M === null)).toHaveLength(26);
  for (const m of plan.materials) {
    const costs = master.mysekaiGateMaterialGroups!.filter(r => r.mysekaiMaterialId === m.id);
    expect(m.D).toBe(costs.reduce((sum, c) => sum + c.quantity, 0));
    const levels = master.mysekaiGateLevels!.filter(l => costs.some(c => c.groupId === l.mysekaiGateMaterialGroupId));
    expect(m.K).toBe(Math.min(...levels.map(l => l.level)));
  }
  for (const g of state.updatedResources.userMysekaiGates) g.mysekaiGateLevel = 39;
  const final = computeGateUpgradeSummary(master, state, {}).plan;
  expect(final.materials.some(m => m.name === '钻石')).toBe(true);
  expect(final.materials.every(m => m.A === m.D && m.K === 1)).toBe(true);
});

it.each(['shuffle', undefined])('accepts JP gate 6 without level rows (%s)', (mysekaiGateType) => {
  const input = scenario();
  input.master.mysekaiGates!.push({ id: 6, unit: 'none', name: '交わるセカイのゲート', mysekaiGateType });
  input.state.updatedResources!.userMysekaiGates!.push({ mysekaiGateId: 6, mysekaiGateLevel: 1 });
  const { gates, plan } = summary(input);
  expect(gates.map(g => g.gateId)).toEqual([11, 22, 33]);
  expect(plan.status).toBe('ready');
});

it('keeps ordinary unit gates with missing level rows in validation so plan reports incomplete', () => {
  const input = scenario();
  input.master.mysekaiGateLevels = input.master.mysekaiGateLevels!.filter((l) => l.mysekaiGateId !== 22);
  const { gates, plan } = summary(input);
  expect(gates.map((g) => g.gateId)).toEqual([11, 22, 33]);
  expect(plan.status).toBe('incomplete');
});
