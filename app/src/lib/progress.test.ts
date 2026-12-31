import { describe, expect, it } from 'vitest';
import {
  computeProgressSnapshot,
  getSearchText,
  computeVisitorPlacementPlan,
  matchesCharacterFilter,
} from './progress';
import type { CatalogData, MasterData, MySekaiState } from '../types/mysekai';

const mockCatalog: CatalogData = {
  characters: [
    { id: 1, name: '星乃一歌', unitVariants: [{ id: 1, gameCharacterId: 1, unit: 'light_sound', colorCode: '#33aaee' }] },
    { id: 21, name: '初音未来', unitVariants: [{ id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' }] },
  ],
  characterUnits: [
    { id: 1, gameCharacterId: 1, unit: 'light_sound', colorCode: '#33aaee' },
    { id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' },
  ],
  genres: {
    main: [{ id: 2, name: '普通' }],
    sub: [{ id: 3, name: '桌子' }],
  },
  unitNames: { light_sound: 'Leo/need' },
  fixtures: [
    { id: 101, name: '木桌', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
    { id: 102, name: '星光椅', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
    { id: 103, name: '吉他架', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
    { id: 104, name: '未获得摆件', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
  ],
  blueprints: [
    { id: 1, fixtureId: 101, fixtureName: '木桌', isEnableSketch: true, isObtainedByConvert: false },
    { id: 2, fixtureId: 102, fixtureName: '星光椅', isEnableSketch: false, isObtainedByConvert: true },
    { id: 3, fixtureId: 103, fixtureName: '吉他架', isEnableSketch: true, isObtainedByConvert: true },
    { id: 4, fixtureId: 104, fixtureName: '未获得摆件', isEnableSketch: false, isObtainedByConvert: false },
  ],
  talkGroups: [
    { id: 1, fixtureIds: [101], talkIds: [11], characterUnitIds: [1], hasHiddenTalks: false },
    { id: 2, fixtureIds: [102], talkIds: [12], characterUnitIds: [1], hasHiddenTalks: false },
    { id: 3, fixtureIds: [102], talkIds: [13], characterUnitIds: [27], hasHiddenTalks: true },
    { id: 4, fixtureIds: [103], talkIds: [14], characterUnitIds: [27], hasHiddenTalks: false },
  ],
};

const mockState: MySekaiState = {
  updatedAt: '2026-12-06T12:00:00Z',
  updatedResources: {
    userMysekaiBlueprints: [{ mysekaiBlueprintId: 1 }, { mysekaiBlueprintId: 2 }, { mysekaiBlueprintId: 3 }],
    userMysekaiFixtures: [
      { mysekaiFixtureId: 101, textureId: 1, quantity: 1 },
      { mysekaiFixtureId: 102, textureId: 1, quantity: 1 },
      { mysekaiFixtureId: 102, textureId: 2, quantity: 2 },
    ],
    userMysekaiSiteHousingLayouts: [
      {
        mysekaiSiteId: 1,
        mysekaiSiteHousingLayouts: [
          {
            mysekaiLayoutType: 'floor',
            mysekaiFixtures: [{ mysekaiFixtureId: 101 }],
          },
        ],
      },
    ],
    userMysekaiCharacterTalks: [
      [11, true],
      [12, false],
      { mysekaiCharacterTalkId: 13, isRead: false },
    ],
  },
};

describe('computeProgressSnapshot', () => {
  it('distinguishes placed, crafted, blueprint_only, and missing statuses', () => {
    const snap = computeProgressSnapshot(mockCatalog, mockState);
    const byId = new Map(snap.blueprintFixtures.map((x) => [x.fixtureId, x]));
    expect(byId.get(101)?.status).toBe('placed');
    expect(byId.get(102)?.status).toBe('crafted');
    expect(byId.get(102)?.craftedQty).toBe(3); // summed across textureId 1 & 2
    expect(byId.get(103)?.status).toBe('blueprint_only');
    expect(byId.get(104)?.status).toBe('missing');
  });

  it('ranks placement recommendations by unlocked unread talks descending', () => {
    const snap = computeProgressSnapshot(mockCatalog, mockState);
    expect(snap.readTalkGroups).toBe(1);
    expect(snap.unlockedUnreadTalkGroups).toBe(2);
    expect(snap.lockedTalkGroups).toBe(1);
    expect(snap.recommendations[0].fixtureId).toBe(102);
    expect(snap.recommendations[0].unlockedUnreadCount).toBe(2);
    expect(snap.recommendations[0].status).toBe('crafted');
  });
});

describe('computeVisitorPlacementPlan', () => {
  const visitorCatalog: CatalogData = {
    characters: [
      { id: 1, name: '星乃一歌', unitVariants: [{ id: 1, gameCharacterId: 1, unit: 'light_sound', colorCode: '#33aaee' }] },
      { id: 2, name: '天马咲希', unitVariants: [{ id: 2, gameCharacterId: 2, unit: 'light_sound', colorCode: '#ffdd44' }] },
      { id: 21, name: '初音未来', unitVariants: [{ id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' }] },
    ],
    characterUnits: [
      { id: 1, gameCharacterId: 1, unit: 'light_sound', colorCode: '#33aaee' },
      { id: 2, gameCharacterId: 2, unit: 'light_sound', colorCode: '#ffdd44' },
      { id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' },
    ],
    genres: { main: [{ id: 2, name: '普通' }], sub: [{ id: 3, name: '桌子' }] },
    unitNames: { light_sound: 'Leo/need' },
    fixtures: [
      { id: 201, name: '已摆沙发', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
      { id: 202, name: '成品长椅', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
      { id: 203, name: '替代小凳', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
      { id: 204, name: '蓝图钢琴', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
    ],
    blueprints: [
      { id: 1, fixtureId: 201, fixtureName: '已摆沙发', isEnableSketch: true, isObtainedByConvert: false },
      { id: 2, fixtureId: 202, fixtureName: '成品长椅', isEnableSketch: true, isObtainedByConvert: false },
      { id: 3, fixtureId: 203, fixtureName: '替代小凳', isEnableSketch: true, isObtainedByConvert: false },
      { id: 4, fixtureId: 204, fixtureName: '蓝图钢琴', isEnableSketch: true, isObtainedByConvert: false },
    ],
    talkGroups: [
      // Already covered by placed fixture 201
      { id: 1, fixtureIds: [201], talkIds: [101], characterUnitIds: [1], hasHiddenTalks: false },
      // Multi-char talk (1 + 2), triggered by either 202 or 203
      { id: 2, fixtureIds: [202, 203], talkIds: [102], characterUnitIds: [1, 2], hasHiddenTalks: false },
      // Solo talk for 2, triggered only by 202
      { id: 3, fixtureIds: [202], talkIds: [103], characterUnitIds: [2], hasHiddenTalks: false },
      // Talk for 1, triggered by blueprint_only 204
      { id: 4, fixtureIds: [204], talkIds: [104], characterUnitIds: [1], hasHiddenTalks: false },
      // Locked talk for 21
      { id: 5, fixtureIds: [202], talkIds: [105], characterUnitIds: [27], hasHiddenTalks: false },
    ],
  };

  const visitorState: MySekaiState = {
    updatedAt: '2026-12-10T12:00:00Z',
    updatedResources: {
      userMysekaiBlueprints: [{ mysekaiBlueprintId: 1 }, { mysekaiBlueprintId: 2 }, { mysekaiBlueprintId: 3 }, { mysekaiBlueprintId: 4 }],
      userMysekaiFixtures: [
        { mysekaiFixtureId: 201, textureId: 1, quantity: 1 },
        { mysekaiFixtureId: 202, textureId: 1, quantity: 1 },
        { mysekaiFixtureId: 203, textureId: 1, quantity: 1 },
      ],
      userMysekaiSiteHousingLayouts: [
        {
          mysekaiSiteId: 1,
          mysekaiSiteHousingLayouts: [{ mysekaiLayoutType: 'floor', mysekaiFixtures: [{ mysekaiFixtureId: 201 }] }],
        },
      ],
      userMysekaiCharacterTalks: [
        [101, false],
        [102, false],
        [103, false],
        [104, false],
      ],
    },
  };

  it('requires all participants for multi-character talks and deduplicates overlapping fixtures', () => {
    const snap = computeProgressSnapshot(visitorCatalog, visitorState);

    // Selecting only char 1 does NOT include multi-char talk #2 (1 + 2)
    const onlyChar1 = computeVisitorPlacementPlan(snap, [1], { scope: 'crafted' });
    expect(onlyChar1.alreadyCoveredTalks.map((t) => t.id)).toEqual([1]);
    expect(onlyChar1.steps).toHaveLength(0);
    expect(onlyChar1.craftableExtraCount).toBe(1); // talk #4 via blueprint_only 204

    // Selecting char 1 + char 2 unlocks talk #2 & #3; 202 covers both (#2, #3), so redundant 203 is skipped
    const pairPlan = computeVisitorPlacementPlan(snap, [1, 2], { scope: 'crafted' });
    expect(pairPlan.alreadyCoveredTalks.map((t) => t.id)).toEqual([1]);
    expect(pairPlan.steps).toHaveLength(1);
    expect(pairPlan.steps[0].fixtureId).toBe(202);
    expect(pairPlan.steps[0].newCount).toBe(2);
    expect(pairPlan.steps[0].multiCharTalkCount).toBe(1);
    expect(pairPlan.steps[0].cumulativeCoveredCount).toBe(3);
    expect(pairPlan.unmatchedTalks.map((t) => t.id)).toEqual([4]);
  });

  it('breaks ties by ID, drops shared talks once and leaves the snapshot reusable', () => {
    const snap = computeProgressSnapshot({ ...visitorCatalog, talkGroups: [
      { ...visitorCatalog.talkGroups[1], fixtureIds: [203, 202] },
      { ...visitorCatalog.talkGroups[2], fixtureIds: [203] },
      { ...visitorCatalog.talkGroups[3], fixtureIds: [202] },
    ] }, visitorState);
    for (let i = 0; i < 2; i++) {
      const plan = computeVisitorPlacementPlan(snap, [1, 2]);
      expect(plan.steps.map(s => [s.fixtureId, s.newTalkGroups.map(t => t.id)])).toEqual([
        [202, [2, 4]], [203, [3]],
      ]);
    }
  });

  it('includes blueprint_only fixtures when scope is craftable and respects includeLocked', () => {
    const snap = computeProgressSnapshot(visitorCatalog, visitorState);
    const craftablePlan = computeVisitorPlacementPlan(snap, [1, 2, 21], {
      scope: 'craftable',
      includeLocked: true,
    });
    expect(craftablePlan.steps.map((s) => s.fixtureId)).toEqual([202, 204]);
    expect(craftablePlan.steps[0].newCount).toBe(3); // talks #2, #3, #5
    expect(craftablePlan.steps[1].newCount).toBe(1); // talk #4
    expect(craftablePlan.unmatchedTalks).toHaveLength(0);
  });
});

describe('craftable blueprints, gate upgrades, live visitors, and Miku world filtering', () => {
  const richCatalog: CatalogData = {
    characters: [
      { id: 17, name: '宵崎奏', unitVariants: [{ id: 17, gameCharacterId: 17, unit: 'school_refusal', colorCode: '#bb6688' }] },
      { id: 19, name: '东云绘名', unitVariants: [{ id: 19, gameCharacterId: 19, unit: 'school_refusal', colorCode: '#ccaa88' }] },
      {
        id: 21,
        name: '初音未来',
        unitVariants: [
          { id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' },
          { id: 31, gameCharacterId: 21, unit: 'school_refusal', colorCode: '#33ccbb' },
        ],
      },
    ],
    characterUnits: [
      { id: 17, gameCharacterId: 17, unit: 'school_refusal', colorCode: '#bb6688' },
      { id: 19, gameCharacterId: 19, unit: 'school_refusal', colorCode: '#ccaa88' },
      { id: 27, gameCharacterId: 21, unit: 'light_sound', colorCode: '#33ccbb' },
      { id: 31, gameCharacterId: 21, unit: 'school_refusal', colorCode: '#33ccbb' },
    ],
    genres: {
      main: [
        { id: 2, name: '普通' },
        { id: 29, name: '玩偶' },
      ],
      sub: [
        { id: 3, name: '桌子' },
        { id: 10, name: '玩偶' },
      ],
    },
    unitNames: {
      light_sound: 'Leo/need',
      school_refusal: '25点，Nightcord见。',
      piapro: '虚拟歌手',
    },
    fixtures: [
      { id: 301, name: '奏玩偶/S', mysekaiFixtureMainGenreId: 29, mysekaiFixtureSubGenreId: 10, mysekaiSettableLayoutType: 'floor' },
      { id: 302, name: '一歌玩偶/S', mysekaiFixtureMainGenreId: 29, mysekaiFixtureSubGenreId: 10, mysekaiSettableLayoutType: 'floor' },
      { id: 303, name: '教室钢琴', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
      { id: 304, name: '25时茶几', mysekaiFixtureMainGenreId: 2, mysekaiFixtureSubGenreId: 3, mysekaiSettableLayoutType: 'floor' },
    ],
    blueprints: [
      { id: 11, fixtureId: 301, fixtureName: '奏玩偶/S', isEnableSketch: true, isObtainedByConvert: false },
      { id: 12, fixtureId: 302, fixtureName: '一歌玩偶/S', isEnableSketch: true, isObtainedByConvert: false },
      { id: 13, fixtureId: 303, fixtureName: '教室钢琴', isEnableSketch: true, isObtainedByConvert: false },
      { id: 14, fixtureId: 304, fixtureName: '25时茶几', isEnableSketch: true, isObtainedByConvert: false },
    ],
    talkGroups: [
      // LN Miku (27) talk
      { id: 1, fixtureIds: [303], talkIds: [201], characterUnitIds: [27], hasHiddenTalks: false },
      // 25ji Miku (31) + Kanade (17) combo talk
      { id: 2, fixtureIds: [304], talkIds: [202], characterUnitIds: [31, 17], hasHiddenTalks: false },
      // Kanade (17) solo talk
      { id: 3, fixtureIds: [301], talkIds: [203], characterUnitIds: [17], hasHiddenTalks: false },
    ],
  };

  const richMaster: MasterData = {
    mysekaiMaterials: [
      { id: 1, name: '木头', iconAssetbundleName: 'item_wood_1' },
      { id: 21, name: '棉花', iconAssetbundleName: 'item_cotton' },
      { id: 52, name: '紫罗兰记忆', iconAssetbundleName: 'item_memoria_17' },
    ],
    mysekaiBlueprintMysekaiMaterialCosts: [
      { id: 1, mysekaiBlueprintId: 11, mysekaiMaterialId: 21, seq: 1, quantity: 2 },
      { id: 2, mysekaiBlueprintId: 11, mysekaiMaterialId: 52, seq: 2, quantity: 3 },
      { id: 3, mysekaiBlueprintId: 12, mysekaiMaterialId: 21, seq: 1, quantity: 20 },
      { id: 4, mysekaiBlueprintId: 14, mysekaiMaterialId: 1, seq: 1, quantity: 5 },
    ],
    mysekaiGates: [
      { id: 1, unit: 'light_sound', name: '连接教室「世界」的大门' },
      { id: 5, unit: 'school_refusal', name: '连接无人「世界」的大门' },
    ],
    mysekaiGateLevels: [
      { id: 1001, mysekaiGateId: 1, level: 1, mysekaiGateMaterialGroupId: 1001 },
      { id: 1002, mysekaiGateId: 1, level: 2, mysekaiGateMaterialGroupId: 1002 },
      { id: 5040, mysekaiGateId: 5, level: 40, mysekaiGateMaterialGroupId: 5040 },
    ],
    mysekaiGateMaterialGroups: [
      { id: 1, groupId: 1001, mysekaiMaterialId: 1, quantity: 4 },
      { id: 2, groupId: 1002, mysekaiMaterialId: 1, quantity: 6 },
      { id: 3, groupId: 5040, mysekaiMaterialId: 1, quantity: 99 },
    ],
  };

  const richState: MySekaiState = {
    updatedAt: '2026-12-10T18:00:00Z',
    userMysekaiGateCharacterVisit: {
      userMysekaiGate: {
        mysekaiGateId: 5,
        mysekaiGateLevel: 40,
        visitCount: 66,
        lastRefreshedAt: 1796896517119,
        isSettingAtHomeSite: true,
      },
      userMysekaiGateCharacters: [
        { mysekaiGateId: 5, mysekaiGameCharacterUnitGroupId: 17, isReservation: false, visitCount: 41 },
        { mysekaiGateId: 5, mysekaiGameCharacterUnitGroupId: 31, isReservation: true, visitCount: 45 },
        // Multi-character group ID (>56) should be filtered out from individual visitor detection
        { mysekaiGateId: 5, mysekaiGameCharacterUnitGroupId: 2566, isReservation: false, visitCount: 24 },
      ],
    },
    updatedResources: {
      userMysekaiBlueprints: [
        { mysekaiBlueprintId: 11 },
        { mysekaiBlueprintId: 12 },
        { mysekaiBlueprintId: 13 },
        { mysekaiBlueprintId: 14 },
      ],
      userMysekaiFixtures: [],
      userMysekaiMaterials: [
        { mysekaiMaterialId: 1, quantity: 10 },
        { mysekaiMaterialId: 21, quantity: 7 },
        { mysekaiMaterialId: 52, quantity: 6 },
      ],
      userMysekaiGates: [
        { mysekaiGateId: 1, mysekaiGateLevel: 0, visitCount: 0, isSettingAtHomeSite: false },
        { mysekaiGateId: 5, mysekaiGateLevel: 40, visitCount: 66, isSettingAtHomeSite: true },
      ],
      userMysekaiCharacterTalks: [
        [201, false],
        [202, false],
        [203, false],
      ],
    },
  };

  it('computes craftable owned blueprints & dolls with maxCraftableCount', () => {
    const snap = computeProgressSnapshot(richCatalog, richState, richMaster);
    expect(snap.hasMaterialInventory).toBe(true);
    expect(snap.craftableOwnedBlueprintCount).toBe(2); // bp 11 (doll) + bp 14 (table)
    expect(snap.craftableDollCount).toBe(1); // bp 11
    expect(snap.craftableUncraftedDollCount).toBe(1);

    const byBp = new Map(snap.blueprintFixtures.map((b) => [b.blueprintId, b]));
    expect(byBp.get(11)?.canCraftWithMaterials).toBe(true);
    expect(byBp.get(11)?.maxCraftableCount).toBe(2); // min(floor(7/2), floor(6/3))
    expect(byBp.get(12)?.canCraftWithMaterials).toBe(false); // cotton 7 < 20
    expect(byBp.get(12)?.missingMaterialCount).toBe(1);
    expect(byBp.get(12)?.materials[0].missing).toBe(13);
  });

  it('checks gate upgrade conditions, consecutive levels, and max level', () => {
    const snap = computeProgressSnapshot(richCatalog, richState, richMaster);
    expect(snap.gateUpgrade.hasUserGateState).toBe(true);
    expect(snap.gateUpgrade.upgradableCount).toBe(1);

    const gate1 = snap.gateUpgrade.gates.find((g) => g.gateId === 1)!;
    expect(gate1.canUpgrade).toBe(true);
    expect(gate1.nextLevel).toBe(1);
    expect(gate1.consecutiveUpgradableLevels).toBe(2); // 4 + 6 = 10 <= 10
    expect(gate1.readinessPct).toBe(100);

    const gate5 = snap.gateUpgrade.gates.find((g) => g.gateId === 5)!;
    expect(gate5.isMaxLevel).toBe(true);
    expect(gate5.canUpgrade).toBe(false);
    expect(gate5.isSettingAtHomeSite).toBe(true);
  });

  it('detects live visitors, ignores combo groups, and matches Miku by Sekai world', () => {
    const snap = computeProgressSnapshot(richCatalog, richState, richMaster);
    expect(snap.detectedVisit.hasLiveVisitData).toBe(true);
    expect(snap.detectedVisit.gateId).toBe(5);
    expect(snap.detectedVisit.visitors.map((v) => v.characterUnitId)).toEqual([17, 31]);
    expect(snap.detectedVisit.visitors[1].isReservation).toBe(true);
    expect(snap.detectedVisit.visitors[1].name).toBe('初音未来（无人世界）');

    // Auto-detected visitors [17, 31] should trigger 25ji Miku+Kanade talk (#2) & Kanade solo (#3), NOT LN Miku talk (#1)
    const plan = computeVisitorPlacementPlan(
      snap,
      snap.detectedVisit.visitors.map((v) => v.characterUnitId),
      { scope: 'craftable' },
    );
    expect(plan.totalEligibleCount).toBe(2);
    expect(plan.steps.map((s) => s.fixtureId)).toEqual([304, 301]);
    expect(plan.steps[0].canCraftWithMaterials).toBe(true);
    expect(plan.steps[1].canCraftWithMaterials).toBe(true);

    // Miku world filtering
    expect(snap.mikuWorldProgress.map((m) => m.characterUnitId)).toEqual([27, 31]);
    const talk1 = snap.talkGroups.find((t) => t.id === 1)!;
    const talk2 = snap.talkGroups.find((t) => t.id === 2)!;
    expect(matchesCharacterFilter(talk1.characters, '初音未来')).toBe(true);
    expect(matchesCharacterFilter(talk1.characters, 'unit:27')).toBe(true);
    expect(matchesCharacterFilter(talk1.characters, 'unit:31')).toBe(false);
    expect(matchesCharacterFilter(talk2.characters, 'unit:31')).toBe(true);
  });
});

it('indexes translated and original fixture, blueprint, material and character names', () => {
  const catalog = structuredClone(mockCatalog);
  catalog.characters.find(c => c.id === 1)!.nameJp = '星乃一歌JP';
  catalog.fixtures.find(f => f.id === 102)!.nameJp = '椅子の家具';
  catalog.blueprints.find(b => b.fixtureId === 102)!.fixtureNameJp = 'イスの設計図';
  const snap = computeProgressSnapshot(catalog, mockState, {
    mysekaiMaterials: [{ id: 1, name: '原木', nameJp: '丸太' }],
    mysekaiBlueprintMysekaiMaterialCosts: [{ id: 1, mysekaiBlueprintId: 2, mysekaiMaterialId: 1, quantity: 2 }],
  }, 'jp');
  const bp = snap.blueprintFixtures.find(b => b.fixtureId === 102)!;
  for (const name of [bp.fixtureName, '椅子の家具', 'イスの設計図', '原木', '丸太']) expect(getSearchText(bp)).toContain(name);
  expect(getSearchText(snap.talkGroups.find(t => t.id === 2)!)).toContain('椅子の家具');
  expect(getSearchText(snap.talkGroups.find(t => t.id === 2)!)).toContain('星乃一歌jp');
  expect(getSearchText(snap.recommendations.find(f => f.fixtureId === 102)!)).toContain('椅子の家具');
  expect(getSearchText(snap.recommendations.find(f => f.fixtureId === 102)!)).toContain('星乃一歌jp');
});
