'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  TABLES,
  REMOTE_SOURCES,
  normalizeVersionInfo,
  fetchTableWithFallback,
  loadFromRemote,
} = require('../prepare-master.js');

test('TABLES includes blueprint cost and gate upgrade master tables', () => {
  for (const name of [
    'mysekaiBlueprintMysekaiMaterialCosts',
    'mysekaiGates',
    'mysekaiGateLevels',
    'mysekaiGateMaterialGroups',
  ]) {
    assert.ok(TABLES.includes(name), `Expected TABLES to include ${name}`);
  }
});

test('REMOTE_SOURCES includes Team-Haruki/haruki-sekai-sc-master as 3rd fallback', () => {
  assert.equal(REMOTE_SOURCES.length, 3);
  assert.equal(REMOTE_SOURCES[2].name, 'Team-Haruki/haruki-sekai-sc-master');
  assert.match(REMOTE_SOURCES[2].baseUrl, /Team-Haruki\/haruki-sekai-sc-master/);
  assert.match(REMOTE_SOURCES[2].versionsUrl, /current_version\.json$/);
});

test('normalizeVersionInfo preserves keys and backfills snake_case version fields', () => {
  const snake = normalizeVersionInfo({
    data_version: '6.4.1.14',
    asset_version: '6.4.1.0',
  });
  assert.equal(snake.data_version, '6.4.1.14');
  assert.equal(snake.asset_version, '6.4.1.0');

  const camel = normalizeVersionInfo({
    appVersion: '6.4.1',
    dataVersion: '6.4.1.14',
    assetVersion: '6.4.1.0',
    cdnVersion: 191,
  });
  assert.equal(camel.data_version, '6.4.1.14');
  assert.equal(camel.asset_version, '6.4.1.0');
  assert.equal(camel.dataVersion, '6.4.1.14');
  assert.equal(camel.cdnVersion, 191);
});

test('fetchTableWithFallback falls through primary and secondary failures to 3rd source', async () => {
  const origFetch = global.fetch;
  const seenUrls = [];
  global.fetch = async (url) => {
    seenUrls.push(url);
    if (url.includes('Team-Haruki/haruki-sekai-sc-master')) {
      return {
        ok: true,
        status: 200,
        json: async () => [{ id: 1, name: 'test' }],
      };
    }
    return {
      ok: false,
      status: 503,
      json: async () => ({}),
    };
  };
  try {
    const res = await fetchTableWithFallback('mysekaiMaterials');
    assert.equal(res.source, 'Team-Haruki/haruki-sekai-sc-master');
    assert.deepEqual(res.data, [{ id: 1, name: 'test' }]);
    assert.equal(seenUrls.length, 3);
  } finally {
    global.fetch = origFetch;
  }
});

test('loadFromRemote normalizes fallback versions from Team-Haruki when primary versionsUrl fails', async () => {
  const origFetch = global.fetch;
  global.fetch = async (url) => {
    if (url.includes('kotori8823') && url.endsWith('versions.json')) {
      return { ok: false, status: 502, json: async () => ({}) };
    }
    if (url.includes('Team-Haruki') && url.endsWith('current_version.json')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          dataVersion: '6.4.1.14',
          assetVersion: '6.4.1.0',
          appVersion: '6.4.1',
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => [{ id: 1 }],
    };
  };
  try {
    const res = await loadFromRemote();
    assert.equal(res.versions.data_version, '6.4.1.14');
    assert.equal(res.versions.asset_version, '6.4.1.0');
  } finally {
    global.fetch = origFetch;
  }
});
