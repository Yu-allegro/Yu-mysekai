import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const appDir = path.join(rootDir, 'app');
const distDir = path.join(appDir, 'dist');
const releasesDir = path.join(rootDir, 'releases');

const require = createRequire(import.meta.url);
const AdmZip = require(path.join(appDir, 'node_modules', 'adm-zip'));

const args = process.argv.slice(2);
const includeBg = args.includes('--include-bg');
const skipBuild = args.includes('--skip-build');
const syncMaster = args.includes('--sync-master');
const verFlagIdx = args.indexOf('--version');
const pkg = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf-8'));
const version =
  verFlagIdx !== -1 && args[verFlagIdx + 1] ? args[verFlagIdx + 1] : pkg.version || '1.0.0';

if (syncMaster) {
  execFileSync(process.execPath, [path.join(rootDir, 'prepare-master.js')], {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

if (!skipBuild) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  execFileSync(npmCmd, ['--prefix', 'app', 'run', 'build'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error(`Missing built dist/index.html at ${distDir}`);
}

fs.mkdirSync(releasesDir, { recursive: true });

const zip = new AdmZip();

function addTree(curDir, relPrefix) {
  for (const entry of fs.readdirSync(curDir, { withFileTypes: true })) {
    const full = path.join(curDir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (!includeBg && rel === 'static/bg') {
      continue;
    }
    if (entry.isDirectory()) {
      addTree(full, rel);
    } else if (entry.isFile()) {
      zip.addFile(rel, fs.readFileSync(full));
    }
  }
}

addTree(distDir, '');

const bundleName = `web-bundle-${version}.zip`;
const bundlePath = path.join(releasesDir, bundleName);
const zipBuffer = zip.toBuffer();
fs.writeFileSync(bundlePath, zipBuffer);

const webSha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

function fileHashMeta(filePath) {
  const buf = fs.readFileSync(filePath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    size: buf.length,
  };
}

const shells = {};
const winReleaseDir = path.join(appDir, 'release');
if (fs.existsSync(winReleaseDir)) {
  const exeFiles = fs
    .readdirSync(winReleaseDir)
    .filter((f) => f.endsWith('.exe'))
    .sort();
  const preferred =
    exeFiles.find((f) => f.includes('setup')) ||
    exeFiles.find((f) => f.includes('portable')) ||
    exeFiles[0];
  if (preferred) {
    const srcExe = path.join(winReleaseDir, preferred);
    const meta = fileHashMeta(srcExe);
    shells.win = {
      version: pkg.version || version,
      url: `./${preferred}`,
      sha256: meta.sha256,
      size: meta.size,
    };
  }
}

const apkCandidate = path.join(releasesDir, 'cn-mysekai-tool.apk');
if (fs.existsSync(apkCandidate)) {
  const meta = fileHashMeta(apkCandidate);
  shells.android = {
    version: pkg.version || version,
    url: './cn-mysekai-tool.apk',
    sha256: meta.sha256,
    size: meta.size,
  };
}

let masterVersion;
const versionsPath = path.join(rootDir, 'public', 'master', 'versions.json');
if (fs.existsSync(versionsPath)) {
  try {
    const vJson = JSON.parse(fs.readFileSync(versionsPath, 'utf-8'));
    if (vJson && vJson.data_version) masterVersion = vJson.data_version;
  } catch {
    // ignore
  }
}

const manifest = {
  webVersion: version,
  ...(masterVersion ? { masterVersion } : {}),
  webBundleUrl: `./${bundleName}`,
  webSha256,
  webSize: zipBuffer.length,
  includesBg: includeBg,
  releasedAt: new Date().toISOString(),
  changelog: [
    'Moesekai MD3 Expressive UI 与 26 角色动态主题色',
    '对话与家具检查增强版（4 态家具判定、优先摆放推荐、角色进度总览、分类与分页）',
    '应用内一键数据同步与双层 OTA 自更新',
  ],
  shells,
};

const manifestPath = path.join(releasesDir, 'manifest.json');
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

console.log(
  `[build-ota] wrote ${bundleName} (${(zipBuffer.length / 1048576).toFixed(2)} MB, sha256=${webSha256})`,
);
console.log(`[build-ota] wrote ${manifestPath}`);
