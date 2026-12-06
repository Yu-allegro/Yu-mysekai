import { describe, expect, it } from 'vitest';
import { computeProgressSnapshot } from './progress';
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
