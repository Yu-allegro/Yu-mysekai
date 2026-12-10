/**
 * Sync CN MySekai static masterdata into public/master/master.json (and versions.json),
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
const VERSIONS_OUT_PATH = path.join(MASTER_OUT_DIR, 'versions.json');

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
function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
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
async function fetchTableWithFallback(table) {
  const errors = [];
  for (const src of REMOTE_SOURCES) {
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

/** Fetch all 7 tables from remote mirrors before touching disk. */
async function loadFromRemote() {
  const results = await Promise.all(TABLES.map((table) => fetchTableWithFallback(table)));
  const master = {};
  const usedSources = new Set();
  TABLES.forEach((table, i) => {
    master[table] = results[i].data;
    usedSources.add(results[i].source);
  });

  let versions = null;
  for (const src of REMOTE_SOURCES) {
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
function readExistingMaster() {
  if (!fs.existsSync(MASTER_OUT_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(MASTER_OUT_PATH, 'utf8'));
  } catch {
    return null;
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const useLocal = args.has('--local');
  const noIcons = args.has('--no-icons');
  const forceIcons = args.has('--force-icons');

  const prev = readExistingMaster();
  const { master, versions, sourceSummary } = useLocal ? loadFromLocal() : await loadFromRemote();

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

  writeJsonAtomic(MASTER_OUT_PATH, master);
  console.log(`Wrote ${MASTER_OUT_PATH}`);
  if (versions) {
    writeJsonAtomic(VERSIONS_OUT_PATH, versions);
    console.log(`Wrote ${VERSIONS_OUT_PATH}`);
  }

  if (!noIcons) {
    const iconRes = await downloadMissingIcons(master, { force: forceIcons });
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
  normalizeVersionInfo,
  fetchTableWithFallback,
  loadFromRemote,
};
