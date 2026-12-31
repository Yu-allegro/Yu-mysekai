/**
 * Sync CN or JP MySekai static masterdata into public/master/,
 * then download any missing material icons via dl_icons.js.
 *
 * Primary source: kotori8823/sekai-sc-master-db (1-minute polling mirror)
 * Fallback sources: StarMoe-org/moesekai-masterdata-cn, Team-Haruki/haruki-sekai-sc-master
 */
const fs = require('fs');
const path = require('path');
const { downloadMissingIcons } = require('./dl_icons');

const TABLES = [
  'mysekaiSites',
  'mysekaiSiteLevels',
  'mysekaiSiteLayouts',
  'mysekaiSiteHarvestFixtures',
  'mysekaiSiteHarvestUnavailableSpots',
  'mysekaiMaterials',
  'mysekaiItems',
  'mysekaiBlueprintMysekaiMaterialCosts',
  'mysekaiGates',
  'mysekaiGateLevels',
  'mysekaiGateMaterialGroups',
];

const REMOTE_SOURCES = [
  {
    name: 'kotori8823/sekai-sc-master-db',
    baseUrl: 'https://raw.githubusercontent.com/kotori8823/sekai-sc-master-db/master/',
    versionsUrl: 'https://raw.githubusercontent.com/kotori8823/sekai-sc-master-db/master/versions.json',
  },
  {
    name: 'StarMoe-org/moesekai-masterdata-cn',
    baseUrl: 'https://raw.githubusercontent.com/StarMoe-org/moesekai-masterdata-cn/main/master/',
    versionsUrl: null,
  },
  {
    name: 'Team-Haruki/haruki-sekai-sc-master',
    baseUrl: 'https://raw.githubusercontent.com/Team-Haruki/haruki-sekai-sc-master/main/master/',
    versionsUrl: 'https://raw.githubusercontent.com/Team-Haruki/haruki-sekai-sc-master/main/versions/current_version.json',
  },
];

const JP_REMOTE_SOURCES = [
  {
    name: 'kotori8823/sekai-master-db',
    baseUrl: 'https://raw.githubusercontent.com/kotori8823/sekai-master-db/master/',
    versionsUrl: 'https://raw.githubusercontent.com/kotori8823/sekai-master-db/master/versions.json',
  },
  {
    name: 'Sekai-World/sekai-master-db-diff',
    baseUrl: 'https://raw.githubusercontent.com/Sekai-World/sekai-master-db-diff/main/',
    versionsUrl: 'https://raw.githubusercontent.com/Sekai-World/sekai-master-db-diff/main/versions.json',
  },
  {
    name: 'Team-Haruki/haruki-sekai-master',
    baseUrl: 'https://raw.githubusercontent.com/Team-Haruki/haruki-sekai-master/main/master/',
    versionsUrl: 'https://raw.githubusercontent.com/Team-Haruki/haruki-sekai-master/main/versions/current_version.json',
  },
];
const REMOTE_SOURCES_BY_REGION = { cn: REMOTE_SOURCES, jp: JP_REMOTE_SOURCES };

function localizeJpMaster(jpMaster, cnMaster) {
  const master = { ...jpMaster };
  for (const table of ['mysekaiMaterials', 'mysekaiGates', 'mysekaiSites']) {
    const names = new Map(cnMaster[table].map(({ id, name }) => [id, name]));
    master[table] = jpMaster[table].map(row => ({
      ...row, nameJp: row.name, name: names.get(row.id)?.trim() || row.name,
    }));
  }
  return master;
}

/** Normalize version metadata across snake_case (kotori8823) and camelCase (Team-Haruki) schemas. */
function normalizeVersionInfo(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const out = { ...v };
  if (out.data_version == null && typeof out.dataVersion === 'string') {
    out.data_version = out.dataVersion;
  }
  if (out.asset_version == null && typeof out.assetVersion === 'string') {
    out.asset_version = out.assetVersion;
  }
  return out;
}

const MASTER_OUT_DIR = path.join(__dirname, 'public', 'master');
const MASTER_OUT_PATH = path.join(MASTER_OUT_DIR, 'master.json');

/** Fetch and parse JSON with a timeout. */
async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'cn-mysekai-tool/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

/** Write JSON atomically using a temporary file rename. */
function writeJsonAtomic(filePath, data, space = 2) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, space), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

/** Load all 7 tables from legacy ../master-*.json files. */
function loadFromLocal() {
  const masterDir = path.join(__dirname, '..');
  const master = {};
  for (const table of TABLES) {
    const src = path.join(masterDir, `master-${table}.json`);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing local master file: ${src}`);
    }
    const parsed = JSON.parse(fs.readFileSync(src, 'utf8'));
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error(`Invalid/empty local table ${table} in ${src}`);
    }
    master[table] = parsed;
  }
  return { master, versions: null, sourceSummary: 'local ../master-*.json' };
}

/** Fetch a single table across REMOTE_SOURCES with validation. */
async function fetchTableWithFallback(table, sources = REMOTE_SOURCES) {
  const errors = [];
  for (const src of sources) {
    const url = `${src.baseUrl}${table}.json`;
    try {
      const data = await fetchJson(url);
      if (!Array.isArray(data) || data.length === 0) {
        errors.push(`${src.name}: ${table}.json is not a non-empty array`);
        continue;
      }
      return { data, source: src.name };
    } catch (err) {
      errors.push(`${src.name}: ${err.message}`);
    }
  }
  throw new Error(`All sources failed for ${table}: ${errors.join('; ')}`);
}

/** Fetch all tables from remote mirrors before touching disk. */
async function loadFromRemote({ region = 'cn' } = {}) {
  const sources = REMOTE_SOURCES_BY_REGION[region];
  const results = await Promise.all(TABLES.map((table) => fetchTableWithFallback(table, sources)));
  const master = {};
  const usedSources = new Set();
  TABLES.forEach((table, i) => {
    master[table] = results[i].data;
    usedSources.add(results[i].source);
  });

  let versions = null;
  for (const src of sources) {
    if (!src.versionsUrl) continue;
    try {
      const v = await fetchJson(src.versionsUrl);
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        versions = normalizeVersionInfo(v);
        break;
      }
    } catch (err) {
      console.warn(`WARN versions.json fetch failed (${src.name}): ${err.message}`);
    }
  }

  return { master, versions, sourceSummary: Array.from(usedSources).join(', ') };
}

/** Read existing master.json counts for diff logging (returns null if absent/invalid). */
function readExistingMaster(masterPath) {
  if (!fs.existsSync(masterPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(masterPath, 'utf8'));
  } catch {
    return null;
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const index = process.argv.indexOf('--region');
  const region = index === -1 ? 'cn' : process.argv[index + 1];
  if (!['cn', 'jp', 'all'].includes(region)) throw new Error('Expected --region cn|jp|all');
  if (args.has('--local') && region !== 'cn') throw new Error('--local only supports cn');
  for (const target of region === 'all' ? ['cn', 'jp'] : [region]) {
    await syncRegion(target, args);
  }
}

async function syncRegion(region, args) {
  const useLocal = args.has('--local');
  const noIcons = args.has('--no-icons');
  const forceIcons = args.has('--force-icons');

  const jp = region === 'jp';
  const masterPath = jp ? path.join(MASTER_OUT_DIR, 'master-jp.json') : MASTER_OUT_PATH;
  const versionsPath = path.join(MASTER_OUT_DIR, jp ? 'versions-jp.json' : 'versions.json');
  const prev = readExistingMaster(masterPath);
  const { master: raw, versions, sourceSummary } = useLocal ? loadFromLocal() : await loadFromRemote({ region });
  if (jp && !versions) throw new Error('All JP version sources failed');
  const master = jp ? localizeJpMaster(raw, JSON.parse(fs.readFileSync(MASTER_OUT_PATH, 'utf8'))) : raw;

  console.log(`Source: ${sourceSummary}`);
  if (versions) {
    console.log(
      `Version: data_version=${versions.data_version || '?'} asset_version=${versions.asset_version || '?'}`
    );
  }

  for (const table of TABLES) {
    const newCount = master[table].length;
    const oldCount = prev && Array.isArray(prev[table]) ? prev[table].length : null;
    if (oldCount === null) {
      console.log(`  ${table}: ${newCount}`);
    } else {
      const delta = newCount - oldCount;
      const deltaStr = delta === 0 ? '' : ` (${delta >= 0 ? '+' : ''}${delta})`;
      console.log(`  ${table}: ${oldCount} -> ${newCount}${deltaStr}`);
    }
  }

  writeJsonAtomic(masterPath, master);
  console.log(`Wrote ${masterPath}`);
  if (versions) {
    writeJsonAtomic(versionsPath, versions);
    console.log(`Wrote ${versionsPath}`);
  }

  if (!noIcons) {
    const iconRes = await downloadMissingIcons(master, { region, force: forceIcons });
    console.log(
      `Icons: total=${iconRes.total} downloaded=${iconRes.downloaded} skipped=${iconRes.skipped} failed=${iconRes.failed} filesInDir=${iconRes.filesInDir}`
    );
    if (iconRes.failed > 0) {
      for (const item of iconRes.failedItems) {
        console.error(`  ICON FAIL ${item.name}: ${item.error}`);
      }
      process.exitCode = 1;
    }
  }
  if (jp && !args.has('--no-catalog')) {
    await require('./scripts/build-catalog-jp.cjs').syncJpCatalog();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`ERROR: ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  TABLES,
  REMOTE_SOURCES,
  JP_REMOTE_SOURCES,
  REMOTE_SOURCES_BY_REGION,
  localizeJpMaster,
  writeJsonAtomic,
  normalizeVersionInfo,
  fetchTableWithFallback,
  loadFromRemote,
};
