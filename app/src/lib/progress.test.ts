import { describe, expect, it } from 'vitest';
import { computeProgressSnapshot, computeVisitorPlacementPlan } from './progress';
import type { CatalogData, MySekaiState } from '../types/mysekai';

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
