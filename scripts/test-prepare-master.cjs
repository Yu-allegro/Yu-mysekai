'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  TABLES,
  REMOTE_SOURCES,
  JP_REMOTE_SOURCES,
  REMOTE_SOURCES_BY_REGION,
  localizeJpMaster,
  normalizeVersionInfo,
  fetchTableWithFallback,
  loadFromRemote,
} = require('../prepare-master.js');
const {
  downloadMissingIcons, ICON_CDN_BASES, JP_ICON_CDN_BASES, ICON_CDN_BASES_BY_REGION, isValidPng,
} = require('../dl_icons.js');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

test('JP tables and versions use JP mirrors in order without touching CN', async t => {
  assert.equal(REMOTE_SOURCES_BY_REGION.cn, REMOTE_SOURCES);
  assert.equal(REMOTE_SOURCES_BY_REGION.jp, JP_REMOTE_SOURCES);
  assert.deepEqual(JP_REMOTE_SOURCES.map(s => s.name), [
    'kotori8823/sekai-master-db', 'Sekai-World/sekai-master-db-diff', 'Team-Haruki/haruki-sekai-master',
  ]);
  const seen = [];
  t.mock.method(global, 'fetch', async url => {
    seen.push(url);
    if (url.includes('kotori8823')) return new Response(null, { status: 503 });
    if (url.includes('Sekai-World')) return Response.json([]);
    return Response.json(url.endsWith('current_version.json') ? { dataVersion: '7' } : [{ id: 1 }]);
  });
  const result = await loadFromRemote({ region: 'jp' });
  assert.equal(result.versions.data_version, '7');
  assert.equal(result.sourceSummary, JP_REMOTE_SOURCES[2].name);
  assert.deepEqual(seen.slice(-3), JP_REMOTE_SOURCES.map(s => s.versionsUrl));
  for (const table of TABLES) {
    assert.deepEqual(seen.filter(url => url.endsWith('/' + table + '.json')),
      JP_REMOTE_SOURCES.map(s => s.baseUrl + table + '.json'));
  }
});

test('JP master retains original names and uses nonblank CN names by id', () => {
  const tables = ['mysekaiMaterials', 'mysekaiSites', 'mysekaiGates'];
  const jp = {}, cn = {};
  for (const key of tables) {
    jp[key] = [{ id: 2, name: '木材' }, { id: 1, name: '石ころ' }, { id: 3, name: '花' }];
    cn[key] = [{ id: 1, name: '石头' }, { id: 2, name: ' ' }];
  }
  const result = localizeJpMaster(jp, cn);
  for (const key of tables) {
    assert.deepEqual(result[key].map(r => [r.name, r.nameJp]), [
      ['木材', '木材'], ['石头', '石ころ'], ['花', '花'],
    ]);
    assert.equal(jp[key][1].name, '石ころ');
  }
});

test('JP icons reject traversal and invalid PNGs, fall through CDNs and reuse files', async t => {
  assert.equal(ICON_CDN_BASES_BY_REGION.cn, ICON_CDN_BASES);
  assert.equal(ICON_CDN_BASES_BY_REGION.jp, JP_ICON_CDN_BASES);
  assert.match(JP_ICON_CDN_BASES[0], /^https:\/\/storage\.pjsk\.moe\/jp\//);
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jp-icons-'));
  t.after(() => fs.rmSync(outDir, { recursive: true }));
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(120)]);
  const seen = [];
  t.mock.method(global, 'fetch', async url => {
    seen.push(url);
    return new Response(seen.length === 4 ? png : Buffer.alloc(128));
  });
  const master = { mysekaiMaterials: ['../bad', 'safe', 'safe'].map(iconAssetbundleName => ({ iconAssetbundleName })) };
  const result = await downloadMissingIcons(master, { region: 'jp', outDir });
  assert.deepEqual(seen, JP_ICON_CDN_BASES.map(base => base + 'safe.png'));
  assert.deepEqual(result.failedItems, [{ name: '../bad', error: 'invalid icon asset name' }]);
  assert.equal(result.downloaded, 1);
  assert.ok(isValidPng(fs.readFileSync(path.join(outDir, 'safe.png'))));
  assert.equal((await downloadMissingIcons(master, { region: 'jp', outDir })).skipped, 1);
  const forced = await downloadMissingIcons(master, { outDir, force: true, cdnBases: ['https://example.test/'] });
  assert.equal(seen[4], 'https://example.test/safe.png');
  assert.equal(forced.failed, 2);
  assert.deepEqual(fs.readFileSync(path.join(outDir, 'safe.png')), png);
});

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
