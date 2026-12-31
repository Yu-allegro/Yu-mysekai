/**
 * Download missing MySekai material icons from Moesekai / pjsk.moe CDN.
 * Asset domains credited to StarMoe-org/Moesekai (web/src/lib/assetDomains.ts):
 * - Main (Cloudflare): https://storage.pjsk.moe
 * - Backup (EdgeOne): https://storage.exmeaning.com
 */
const fs = require('fs');
const path = require('path');

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ICON_CDN_BASES = [
  'https://storage.pjsk.moe/sekai-cn-assets/mysekai/thumbnail/material/',
  'https://storage.exmeaning.com/sekai-cn-assets/mysekai/thumbnail/material/',
];

const JP_ICON_CDN_BASES = [
  'https://storage.pjsk.moe/jp/mysekai/thumbnail/material/',
  'https://storage.exmeaning.com/jp/mysekai/thumbnail/material/',
  'https://storage.pjsk.moe/sekai-jp-assets/mysekai/thumbnail/material/',
  ICON_CDN_BASES[0],
];
const ICON_CDN_BASES_BY_REGION = { cn: ICON_CDN_BASES, jp: JP_ICON_CDN_BASES };
const DEFAULT_OUT_DIR = path.join(__dirname, 'public', 'icons', 'material');

/** Return true if buf is a non-trivial PNG payload. */
function isValidPng(buf) {
  return Buffer.isBuffer(buf) && buf.length > 100 && buf.subarray(0, 8).equals(PNG_SIG);
}

/** Return true if an icon file already exists on disk with valid PNG magic bytes. */
function hasValidExistingIcon(filePath) {
  if (!fs.existsSync(filePath)) return false;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size <= 100) return false;
    return isValidPng(fs.readFileSync(filePath));
  } catch {
    return false;
  }
}

/** Fetch a single icon buffer across Moesekai CDN bases in order. */
async function fetchIconWithFallback(name, cdnBases) {
  const errors = [];
  for (const base of cdnBases) {
    const url = `${base}${name}.png`;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'cn-mysekai-tool/1.0' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        errors.push(`${url} -> HTTP ${res.status}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (!isValidPng(buf)) {
        errors.push(`${url} -> invalid PNG (${buf.length} bytes)`);
        continue;
      }
      return { buf, url };
    } catch (err) {
      errors.push(`${url} -> ${err.message}`);
    }
  }
  throw new Error(errors.join('; '));
}

/**
 * Download missing material icons for all mysekaiMaterials entries.
 * @param {object} master - Parsed master.json object containing mysekaiMaterials.
 * @param {{ outDir?: string, force?: boolean, concurrency?: number, region?: 'cn'|'jp', cdnBases?: string[] }} [options]
 */
async function downloadMissingIcons(master, options = {}) {
  const { region = 'cn', cdnBases = ICON_CDN_BASES_BY_REGION[region] } = options;
  const outDir = options.outDir || DEFAULT_OUT_DIR;
  const force = Boolean(options.force);
  const concurrency = Math.max(1, options.concurrency || 4);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const seen = new Set();
  const names = [];
  for (const m of (master && master.mysekaiMaterials) || []) {
    const name = m && m.iconAssetbundleName;
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }

  let skipped = 0;
  let downloaded = 0;
  const failedItems = [];
  let cursor = 0;

  const resolvedOutDir = path.resolve(outDir);
  const SAFE_ICON_NAME_RE = /^[A-Za-z0-9_-]+$/;

  async function worker() {
    while (cursor < names.length) {
      const name = names[cursor++];
      if (typeof name !== 'string' || !SAFE_ICON_NAME_RE.test(name)) {
        failedItems.push({ name: String(name), error: 'invalid icon asset name' });
        continue;
      }
      const fp = path.resolve(resolvedOutDir, `${name}.png`);
      if (!fp.startsWith(resolvedOutDir + path.sep)) {
        failedItems.push({ name, error: 'path escape blocked' });
        continue;
      }
      if (!force && hasValidExistingIcon(fp)) {
        skipped++;
        continue;
      }
      try {
        const { buf } = await fetchIconWithFallback(name, cdnBases);
        const tmp = `${fp}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, buf);
        fs.renameSync(tmp, fp);
        downloaded++;
      } catch (err) {
        failedItems.push({ name, error: err.message });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, names.length || 1) }, worker));

  const filesInDir = fs.readdirSync(outDir).filter((f) => f.toLowerCase().endsWith('.png')).length;
  return {
    total: names.length,
    skipped,
    downloaded,
    failed: failedItems.length,
    failedItems,
    filesInDir,
  };
}

module.exports = { downloadMissingIcons, ICON_CDN_BASES, JP_ICON_CDN_BASES, ICON_CDN_BASES_BY_REGION, isValidPng };

if (require.main === module) {
  (async () => {
    const force = process.argv.includes('--force');
    const index = process.argv.indexOf('--region');
    const region = index === -1 ? 'cn' : process.argv[index + 1];
    if (!Object.hasOwn(ICON_CDN_BASES_BY_REGION, region)) throw new Error('Expected --region cn|jp');
    const masterPath = path.join(__dirname, 'public', 'master', region === 'jp' ? 'master-jp.json' : 'master.json');
    const master = JSON.parse(fs.readFileSync(masterPath, 'utf8'));
    const res = await downloadMissingIcons(master, { force, region });
    console.log(
      `icons: total=${res.total} downloaded=${res.downloaded} skipped=${res.skipped} failed=${res.failed} filesInDir=${res.filesInDir}`
    );
    if (res.failedItems.length > 0) {
      for (const item of res.failedItems) {
        console.error(`FAIL ${item.name}: ${item.error}`);
      }
      process.exitCode = 1;
    }
  })().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
