'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildJpCatalog } = require('./build-catalog-jp.cjs');

const cn = {
  fixtures: [{ id: 1, name: '椅子' }],
  characters: [{ id: 1, name: '小星' }],
  characterUnits: [{ id: 1, gameCharacterId: 1, unit: 'band', colorCode: '#fff' }],
  unitNames: { band: '乐队' },
  genres: { main: [{ id: 1, name: '家具' }], sub: [{ id: 1, name: '座椅' }] },
};

function talk(id, archive, condition, units) {
  return {
    id, characterArchiveMysekaiCharacterTalkGroupId: archive,
    mysekaiCharacterTalkConditionGroupId: condition, mysekaiGameCharacterUnitGroupId: units,
    lua: 'omit',
  };
}

const raw = {
  mysekaiBlueprints: [
    { id: 9, mysekaiCraftType: 'mysekai_fixture', craftTargetId: 2 },
    { id: 4, mysekaiCraftType: 'mysekai_canvas', craftTargetId: 1 },
    { id: 3, mysekaiCraftType: 'mysekai_tool', craftTargetId: 1 },
    { id: 2, mysekaiCraftType: 'mysekai_fixture', craftTargetId: 1, isEnableSketch: true },
  ],
  mysekaiFixtures: [{ id: 2, name: 'つくえ' }, { id: 1, name: 'いす' }],
  mysekaiCharacterTalks: [talk(8, 4, 10, 2), talk(5, 4, 11, 1), talk(4, 3, 11, 1), talk(1, 1, 12, 1)],
  mysekaiCharacterTalkConditions: [
    { id: 7, mysekaiCharacterTalkConditionType: 'mysekai_fixture_id', mysekaiCharacterTalkConditionTypeValue: 2 },
    { id: 8, mysekaiCharacterTalkConditionType: 'mysekai_fixture_id', mysekaiCharacterTalkConditionTypeValue: 1 },
    { id: 9, mysekaiCharacterTalkConditionType: 'mysekai_phenomena_id', mysekaiCharacterTalkConditionTypeValue: 3 },
  ],
  mysekaiCharacterTalkConditionGroups: [
    { groupId: 10, mysekaiCharacterTalkConditionId: 7 },
    { groupId: 10, mysekaiCharacterTalkConditionId: 9 },
    { groupId: 11, mysekaiCharacterTalkConditionId: 8 },
    { groupId: 12, mysekaiCharacterTalkConditionId: 9 },
  ],
  characterArchiveMysekaiCharacterTalkGroups: [4, 3, 2, 1].map(id => ({
    id, archiveDisplayType: id === 4 ? 'hide' : 'normal',
  })),
  mysekaiGameCharacterUnitGroups: [
    { id: 1, gameCharacterUnitId1: 1 },
    { id: 2, gameCharacterUnitId1: 2, gameCharacterUnitId2: 1, gameCharacterUnitId5: 3 },
  ],
  mysekaiFixtureMainGenres: [{ id: 2, name: '外' }, { id: 1, name: 'かぐ' }],
  mysekaiFixtureSubGenres: [{ id: 2, name: '机' }, { id: 1, name: 'いす' }],
  gameCharacters: [{ id: 2, firstName: '星', givenName: '空' }, { id: 1, givenName: 'ほし' }],
  gameCharacterUnits: [
    { id: 3, gameCharacterId: 1, unit: 'band', colorCode: '#111' },
    { id: 2, gameCharacterId: 2, unit: 'band', colorCode: '#222' },
    { id: 1, gameCharacterId: 1 },
  ],
};

test('only fixture blueprints receive bilingual target names', () => {
  const c = buildJpCatalog(raw, cn);
  assert.equal(c.schemaVersion, 1);
  assert.equal(c.lang, 'jp');
  assert.deepEqual(c.fixtures.map(f => [f.id, f.name, f.nameJp]), [[1, '椅子', 'いす'], [2, 'つくえ', 'つくえ']]);
  assert.deepEqual(c.blueprints.map(b => [b.id, b.fixtureId, b.fixtureName, b.fixtureNameJp]), [
    [2, 1, '椅子', 'いす'], [9, 2, 'つくえ', 'つくえ'],
  ]);
  assert.equal(c.blueprints[0].isEnableSketch, true);
});

test('archive groups combine fixture conditions and unit slots and exclude empty groups', () => {
  assert.deepEqual(buildJpCatalog(raw, cn).talkGroups, [
    { id: 3, hasHiddenTalks: false, fixtureIds: [1], talkIds: [4], characterUnitIds: [1] },
    { id: 4, hasHiddenTalks: true, fixtureIds: [1, 2], talkIds: [5, 8], characterUnitIds: [1, 2, 3] },
  ]);
});

test('genres and characters reuse CN entries and include JP additions in deterministic order', () => {
  const c = buildJpCatalog(raw, cn);
  assert.deepEqual(c.genres.main, [{ id: 1, name: '家具', nameJp: 'かぐ' }, { id: 2, name: '外' }]);
  assert.deepEqual(c.genres.sub, [{ id: 1, name: '座椅', nameJp: 'いす' }, { id: 2, name: '机' }]);
  assert.deepEqual(c.characters.map(r => [r.name, r.nameJp]), [['小星', 'ほし'], ['星空', undefined]]);
  assert.deepEqual(c.characterUnits.map(r => r.id), [1, 2, 3]);
  assert.deepEqual(c.characters[0].unitVariants, [cn.characterUnits[0], raw.gameCharacterUnits[0]]);
  assert.deepEqual(c.unitNames, cn.unitNames);
  const reversed = Object.fromEntries(Object.entries(raw).map(([k, rows]) => [k, [...rows].reverse()]));
  assert.deepEqual(buildJpCatalog(reversed, cn), c);
});
