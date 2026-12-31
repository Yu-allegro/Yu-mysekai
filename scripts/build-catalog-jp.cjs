'use strict';

const fs = require('fs');
const path = require('path');
const { JP_REMOTE_SOURCES, fetchTableWithFallback, writeJsonAtomic } = require('../prepare-master');

const TABLES = [
  'mysekaiBlueprints', 'mysekaiFixtures', 'mysekaiCharacterTalks',
  'mysekaiCharacterTalkConditions', 'mysekaiCharacterTalkConditionGroups',
  'characterArchiveMysekaiCharacterTalkGroups', 'mysekaiGameCharacterUnitGroups',
  'mysekaiFixtureMainGenres', 'mysekaiFixtureSubGenres', 'gameCharacters', 'gameCharacterUnits',
];

const byId = rows => new Map(rows.map(row => [row.id, row]));
const ascending = (a, b) => a.id - b.id;
const sortedIds = ids => [...ids].sort((a, b) => a - b);

function buildTalkGroups(raw) {
  const conditions = byId(raw.mysekaiCharacterTalkConditions.filter(
    row => row.mysekaiCharacterTalkConditionType === 'mysekai_fixture_id'
  ));
  const fixtures = new Map();
  for (const row of raw.mysekaiCharacterTalkConditionGroups) {
    const condition = conditions.get(row.mysekaiCharacterTalkConditionId);
    if (!condition) continue;
    if (!fixtures.has(row.groupId)) fixtures.set(row.groupId, new Set());
    fixtures.get(row.groupId).add(condition.mysekaiCharacterTalkConditionTypeValue);
  }

  const units = byId(raw.mysekaiGameCharacterUnitGroups);
  const archives = byId(raw.characterArchiveMysekaiCharacterTalkGroups);
  const groups = new Map();
  for (const talk of raw.mysekaiCharacterTalks) {
    const id = talk.characterArchiveMysekaiCharacterTalkGroupId;
    if (!id) continue;
    if (!groups.has(id)) {
      groups.set(id, {
        id, hasHiddenTalks: archives.get(id).archiveDisplayType === 'hide',
        fixtureIds: new Set(), talkIds: new Set(), characterUnitIds: new Set(),
      });
    }
    const group = groups.get(id);
    group.talkIds.add(talk.id);
    for (const fixture of fixtures.get(talk.mysekaiCharacterTalkConditionGroupId) || []) {
      group.fixtureIds.add(fixture);
    }
    const unitGroup = units.get(talk.mysekaiGameCharacterUnitGroupId);
    for (let i = 1; i <= 5; i++) {
      const unitId = unitGroup[`gameCharacterUnitId${i}`];
      if (unitId) group.characterUnitIds.add(unitId);
    }
  }
  return [...groups.values()].filter(group => group.fixtureIds.size).sort(ascending).map(group => ({
    id: group.id,
    hasHiddenTalks: group.hasHiddenTalks,
    fixtureIds: sortedIds(group.fixtureIds),
    talkIds: sortedIds(group.talkIds),
    characterUnitIds: sortedIds(group.characterUnitIds),
  }));
}

function buildGenres(rows, cnRows) {
  const cn = byId(cnRows);
  return rows.map(({ id, name: nameJp }) => {
    const name = cn.get(id)?.name?.trim() || nameJp;
    return name === nameJp ? { id, name } : { id, name, nameJp };
  }).sort(ascending);
}

function buildJpCatalog(raw, cn) {
  const cnFixtures = byId(cn.fixtures);
  const fixtures = raw.mysekaiFixtures.map(row => ({
    id: row.id,
    mysekaiFixtureType: row.mysekaiFixtureType,
    name: cnFixtures.get(row.id)?.name?.trim() || row.name,
    nameJp: row.name,
    mysekaiFixtureMainGenreId: row.mysekaiFixtureMainGenreId,
    mysekaiFixtureSubGenreId: row.mysekaiFixtureSubGenreId,
    mysekaiSettableLayoutType: row.mysekaiSettableLayoutType,
    assetbundleName: row.assetbundleName,
  })).sort(ascending);
  const targets = byId(fixtures);
  const blueprints = raw.mysekaiBlueprints
    .filter(row => row.mysekaiCraftType === 'mysekai_fixture')
    .map(({ id, craftTargetId, isEnableSketch, isObtainedByConvert }) => {
      const fixture = targets.get(craftTargetId);
      return {
        id, craftTargetId, isEnableSketch, isObtainedByConvert,
        fixtureId: fixture.id, fixtureName: fixture.name, fixtureNameJp: fixture.nameJp,
      };
    }).sort(ascending);

  const cnUnits = byId(cn.characterUnits);
  const characterUnits = raw.gameCharacterUnits.map(({ id, gameCharacterId, unit, colorCode }) =>
    cnUnits.get(id) || { id, gameCharacterId, unit, colorCode }
  ).sort(ascending);
  const cnCharacters = byId(cn.characters);
  const characters = raw.gameCharacters.map(({ id, firstName, givenName }) => {
    const nameJp = [firstName, givenName].filter(Boolean).join('');
    const name = cnCharacters.get(id)?.name || nameJp;
    return {
      id,
      name,
      ...(nameJp && nameJp !== name ? { nameJp } : {}),
      unitVariants: characterUnits.filter(row => row.gameCharacterId === id),
    };
  }).sort(ascending);

  return {
    schemaVersion: 1, lang: 'jp', blueprints, fixtures,
    talkGroups: buildTalkGroups(raw), characters, characterUnits,
    genres: {
      main: buildGenres(raw.mysekaiFixtureMainGenres, cn.genres.main),
      sub: buildGenres(raw.mysekaiFixtureSubGenres, cn.genres.sub),
    },
    unitNames: cn.unitNames,
  };
}

async function syncJpCatalog({ sources = JP_REMOTE_SOURCES, masterDir = path.join(__dirname, '../public/master') } = {}) {
  const cn = JSON.parse(fs.readFileSync(path.join(masterDir, 'catalog-cn.min.json'), 'utf8'));
  const tables = await Promise.all(TABLES.map(async table => {
    const { data } = await fetchTableWithFallback(table, sources);
    return [table, data];
  }));
  const catalog = buildJpCatalog(Object.fromEntries(tables), cn);
  const output = path.join(masterDir, 'catalog-jp.min.json');
  writeJsonAtomic(output, catalog, 0);
  console.log(`Wrote ${output} (${catalog.blueprints.length} blueprints, ${catalog.talkGroups.length} talk groups)`);
  return catalog;
}

module.exports = { buildJpCatalog, syncJpCatalog };

if (require.main === module) {
  syncJpCatalog().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
