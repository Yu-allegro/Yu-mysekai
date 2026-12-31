const { app, BrowserWindow, dialog, ipcMain, protocol, safeStorage, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { resolveSuiteUid, uploadSuiteToHaruki } = require('./harukiUpload.cjs');
const {
  MAX_OTA_DOWNLOAD_BYTES,
  MAX_SHELL_DOWNLOAD_BYTES,
  validateHttpUrl,
  isSameOrigin,
  compareSemver,
  validateOtaTarget,
  extractZipSafe,
  sanitizeSuiteUid,
  resolveSafeArchivePath,
  readResponseBytesLimited,
} = require('./security.cjs');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const appRoot = path.resolve(__dirname, '..');
const bundledDistDir = path.join(appRoot, 'dist');
const pkgJson = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf-8'));

function validateRegion(region = 'cn') {
  if (region !== 'cn' && region !== 'jp') throw new Error('无效的区服');
  return region;
}

function regionHaruki(cfg, region) {
  return region === 'jp'
    ? { uid: cfg.jpHarukiUid, auto: cfg.jpHarukiAutoUpload, code: cfg.jpHarukiUploadCode }
    : { uid: cfg.harukiUid, auto: cfg.harukiAutoUpload, code: cfg.harukiUploadCode };
}

function userPaths(region = 'cn') {
  const base = app.getPath('userData');
  return {
    base,
    configFile: path.join(base, 'config.json'),
    dataDir: path.join(base, 'data'),
    stateFile: path.join(base, 'data', region === 'jp' ? 'mysekai-state-jp.json' : 'mysekai-state.json'),
    harukiStateFile: path.join(base, 'data', region === 'jp' ? 'haruki-upload-state-jp.json' : 'haruki-upload-state.json'),
    archivesDir: path.join(base, 'archives'),
    otaDir: path.join(base, 'ota'),
    otaMetaFile: path.join(base, 'ota', 'meta.json'),
    updatesDir: path.join(base, 'updates'),
  };
}

function safeJoin(rootDir, relPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(relPath || '');
  } catch {
    return null;
  }
  const cleanRel = decoded
    .replace(/^\/+/, '')
    .replace(/\\/g, '/');
  const resolved = path.resolve(rootDir, cleanRel || 'index.html');
  const rootResolved = path.resolve(rootDir);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    return null;
  }
  return resolved;
}

function readOtaMeta() {
  const { otaMetaFile } = userPaths();
  try {
    if (fs.existsSync(otaMetaFile)) {
      const meta = JSON.parse(fs.readFileSync(otaMetaFile, 'utf-8'));
      if (meta && meta.activeDir && fs.existsSync(path.join(meta.activeDir, 'index.html'))) {
        return meta;
      }
    }
  } catch {
    // ignore corrupt meta
  }
  return null;
}

function formatStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(
    d.getMinutes(),
  )}${pad(d.getSeconds())}`;
}

function loadConfigFromDisk() {
  const { configFile } = userPaths();
  const defaults = {
    serverUrl: '',
    username: '',
    password: '',
    archiveSuite: true,
    updateManifestUrl: '',
    harukiUid: '',
    harukiAutoUpload: false,
    harukiUploadCode: '',
    jpHarukiUid: '',
    jpHarukiAutoUpload: false,
    jpHarukiUploadCode: '',
  };
  try {
    if (!fs.existsSync(configFile)) return defaults;
    const raw = JSON.parse(fs.readFileSync(configFile, 'utf-8'));
    let password = raw.password || '';
    if (!password && raw.passwordEnc && safeStorage.isEncryptionAvailable()) {
      password = safeStorage.decryptString(Buffer.from(raw.passwordEnc, 'base64'));
    }
    let harukiUploadCode = raw.harukiUploadCode || '';
    if (!harukiUploadCode && raw.harukiUploadCodeEnc && safeStorage.isEncryptionAvailable()) {
      harukiUploadCode = safeStorage.decryptString(Buffer.from(raw.harukiUploadCodeEnc, 'base64'));
    }
    let jpHarukiUploadCode = raw.jpHarukiUploadCode || '';
    if (!jpHarukiUploadCode && raw.jpHarukiUploadCodeEnc && safeStorage.isEncryptionAvailable()) {
      jpHarukiUploadCode = safeStorage.decryptString(Buffer.from(raw.jpHarukiUploadCodeEnc, 'base64'));
    }
    return {
      ...defaults,
      ...raw,
      password,
      harukiUploadCode,
      jpHarukiUploadCode,
    };
  } catch {
    return defaults;
  }
}

function saveConfigToDisk(cfg) {
  const { base, configFile } = userPaths();
  fs.mkdirSync(base, { recursive: true });
  const toSave = {
    serverUrl: cfg.serverUrl || '',
    username: cfg.username || '',
    archiveSuite: Boolean(cfg.archiveSuite),
    updateManifestUrl: cfg.updateManifestUrl || '',
    harukiUid: cfg.harukiUid || '',
    harukiAutoUpload: Boolean(cfg.harukiAutoUpload),
    jpHarukiUid: cfg.jpHarukiUid || '',
    jpHarukiAutoUpload: Boolean(cfg.jpHarukiAutoUpload),
  };
  if (cfg.password) {
    if (safeStorage.isEncryptionAvailable()) {
      toSave.passwordEnc = safeStorage.encryptString(cfg.password).toString('base64');
    } else {
      toSave.password = cfg.password;
    }
  }
  if (cfg.harukiUploadCode) {
    if (safeStorage.isEncryptionAvailable()) {
      toSave.harukiUploadCodeEnc = safeStorage
        .encryptString(cfg.harukiUploadCode)
        .toString('base64');
    } else {
      toSave.harukiUploadCode = cfg.harukiUploadCode;
    }
  }
  if (cfg.jpHarukiUploadCode) {
    if (safeStorage.isEncryptionAvailable()) {
      toSave.jpHarukiUploadCodeEnc = safeStorage
        .encryptString(cfg.jpHarukiUploadCode)
        .toString('base64');
    } else {
      toSave.jpHarukiUploadCode = cfg.jpHarukiUploadCode;
    }
  }
  fs.writeFileSync(configFile, JSON.stringify(toSave, null, 2), 'utf-8');
}

function buildBasicAuth(username, password) {
  if (!username && !password) return undefined;
  return 'Basic ' + Buffer.from(`${username}:${password}`, 'utf-8').toString('base64');
}

function resolveManifestUrl(cfg) {
  const custom = (cfg.updateManifestUrl || '').trim();
  if (custom) return custom;
  const base = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
  return base ? `${base}/app-updates/manifest.json` : '';
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isValidCachedState(v) {
  if (!isPlainObject(v)) return false;
  return v.updatedResources === undefined || isPlainObject(v.updatedResources);
}

function pruneBackups(dataDir, stateFile) {
  try {
    const baks = fs
      .readdirSync(dataDir)
      .filter((n) => n.startsWith(path.basename(stateFile) + '.bak-'))
      .sort()
      .reverse();
    for (const old of baks.slice(10)) {
      fs.rmSync(path.join(dataDir, old), { force: true });
    }
  } catch {
    // ignore
  }
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 380,
    minHeight: 620,
    title: '烤森资源工具',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, navUrl) => {
    if (!String(navUrl || '').startsWith('app://local/')) {
      event.preventDefault();
    }
  });

  mainWindow.loadURL('app://local/index.html');

  if (process.env.MYSEKAI_SMOKE_TEST === '1') {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        app.exit(0);
      }, 400);
    });
  }
}

app.whenReady().then(() => {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url);
    const rel = url.pathname === '/' ? 'index.html' : url.pathname;
    const ota = readOtaMeta();

    const candidates = [];
    if (ota && ota.activeDir) {
      const p = safeJoin(ota.activeDir, rel);
      if (p) candidates.push(p);
    }
    const bundled = safeJoin(bundledDistDir, rel);
    if (bundled) candidates.push(bundled);

    for (const fp of candidates) {
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const ext = path.extname(fp).toLowerCase();
        const data = await fs.promises.readFile(fp);
        return new Response(data, {
          status: 200,
          headers: {
            'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
            'Cache-Control': 'no-cache',
            'Content-Security-Policy':
              "default-src 'self' app: data: blob:; img-src 'self' app: data: blob: http: https:; style-src 'self' app: 'unsafe-inline'; script-src 'self' app:; connect-src 'self' app: http: https:; object-src 'none'; base-uri 'self'",
          },
        });
      }
    }

    return new Response('Not Found', { status: 404 });
  });

  ipcMain.handle('app:getInfo', () => {
    const ota = readOtaMeta();
    const { archivesDir } = userPaths();
    return {
      platform: 'electron',
      capabilities: { jpSync: true, jpHarukiUpload: true },
      shellVersion: pkgJson.version || '1.0.0',
      webVersion: ota?.version || pkgJson.version || '1.0.0',
      otaActive: Boolean(ota),
      otaVersion: ota?.version,
      archiveDir: archivesDir,
    };
  });

  ipcMain.handle('config:load', () => loadConfigFromDisk());
  ipcMain.handle('config:save', (_ev, cfg) => {
    saveConfigToDisk(cfg);
    return { ok: true };
  });

  ipcMain.handle('config:importServerJson', async () => {
    const envPath = (process.env.MYSEKAI_SERVER_JSON || '').trim();
    let targetPath = envPath && fs.existsSync(envPath) ? envPath : null;
    if (!targetPath) {
      const picked = await dialog.showOpenDialog(mainWindow, {
        title: '选择同步配置文件 (.json)',
        filters: [{ name: 'JSON', extensions: ['json'] }],
        properties: ['openFile'],
      });
      if (picked.canceled || !picked.filePaths?.length) {
        return { ok: false, canceled: true };
      }
      targetPath = picked.filePaths[0];
    }
    try {
      const raw = JSON.parse(fs.readFileSync(targetPath, 'utf-8'));
      const ah = raw && typeof raw.assets_http === 'object' ? raw.assets_http : null;
      if (!ah) {
        return { ok: false, error: '所选文件缺少网页同步连接信息（仅含服务器管理配置），请手动填写账号和密码' };
      }
      const serverUrl = typeof ah.base === 'string' ? ah.base.trim().replace(/\/+$/, '') : '';
      const username = typeof ah.user === 'string' ? ah.user.trim() : '';
      const password = typeof ah.password === 'string' ? ah.password : '';
      if (!serverUrl || !username || !password) {
        return { ok: false, error: '配置文件中的服务器地址、账号或密码不完整' };
      }
      return { ok: true, serverUrl, username, password, sourcePath: targetPath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('state:load', (_ev, requestedRegion) => {
    const region = validateRegion(requestedRegion);
    const { stateFile } = userPaths(region);
    if (fs.existsSync(stateFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf-8'));
        return isValidCachedState(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
    if (region === 'cn' && !app.isPackaged) {
      const devState = path.resolve(appRoot, '..', 'data', 'mysekai-state.json');
      if (fs.existsSync(devState)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(devState, 'utf-8'));
          return isValidCachedState(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
    return null;
  });

  // Imports and newer pulls supersede pending downloads before they can replace the raw cache.
  const stateRevision = { cn: 0, jp: 0 };
  ipcMain.handle('state:save', (_ev, stateObj, requestedRegion) => {
    const region = validateRegion(requestedRegion);
    if (!isPlainObject(stateObj)) return { ok: false, error: '无效的游戏数据' };
    ++stateRevision[region];
    const { dataDir, stateFile } = userPaths(region);
    fs.mkdirSync(dataDir, { recursive: true });
    if (fs.existsSync(stateFile)) {
      fs.copyFileSync(stateFile, `${stateFile}.bak-${formatStamp()}`);
      pruneBackups(dataDir, stateFile);
    }
    fs.writeFileSync(stateFile, JSON.stringify(stateObj), 'utf-8');
    return { ok: true };
  });

  ipcMain.handle('app:openArchiveDir', async () => {
    const { base, archivesDir } = userPaths();
    fs.mkdirSync(archivesDir, { recursive: true });
    await shell.openPath(fs.existsSync(archivesDir) ? archivesDir : base);
  });

  ipcMain.handle('sync:pull', async (_ev, cfg, requestedRegion) => {
    const region = validateRegion(requestedRegion);
    const request = ++stateRevision[region];
    const server = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    const base = server && region === 'jp' ? server + '/jp' : server;
    if (!base) {
      return { ok: false, error: '请先填写同步服务器地址，或读取同步配置文件' };
    }
    if (!validateHttpUrl(base)) {
      return { ok: false, error: '同步服务器地址格式无效，仅支持 http:// 或 https://' };
    }
    const auth = buildBasicAuth(cfg.username || '', cfg.password || '');
    const headers = auth ? { Authorization: auth } : {};

    let metaText = '';
    let uid = 'unknown';
    try {
      const metaRes = await fetch(`${base}/suite-meta.txt`, {
        headers,
        signal: AbortSignal.timeout(15000),
      });
      if (metaRes.ok) {
        metaText = await metaRes.text();
        uid = sanitizeSuiteUid(metaText);
      }
    } catch {
      // optional metadata
    }

    try {
      const res = await fetch(`${base}/mysekai-state.json`, {
        headers,
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 401) {
        return { ok: false, error: '账号或密码不正确，请核对同步账号与密码后重试' };
      }
      if (!res.ok) {
        return { ok: false, error: `同步服务器响应异常（错误码 ${res.status}），请确认服务器运行正常后重试` };
      }
      const text = await res.text();
      if (request !== stateRevision[region]) return { ok: false, error: '已切换数据，本次同步结果已忽略' };
      const parsed = JSON.parse(text);
      if (!parsed?.updatedResources || typeof parsed.updatedResources !== 'object' || Array.isArray(parsed.updatedResources)) {
        return { ok: false, error: '同步结果中缺少游戏数据，已保留上次存档' };
      }
      const { dataDir, stateFile, harukiStateFile, archivesDir } = userPaths(region);
      fs.mkdirSync(dataDir, { recursive: true });
      if (fs.existsSync(stateFile)) {
        fs.copyFileSync(stateFile, `${stateFile}.bak-${formatStamp()}`);
        pruneBackups(dataDir, stateFile);
      }
      fs.writeFileSync(stateFile, text, 'utf-8');

      const haruki = regionHaruki(cfg, region);
      const uploadCode = (haruki.code || '').trim();
      const shouldAutoUpload = Boolean(haruki.auto && uploadCode);
      const shouldFetchSuite = Boolean(cfg.archiveSuite || shouldAutoUpload);

      let suiteBuf = null;
      let suitePath;
      let suiteWarning;
      if (shouldFetchSuite) {
        try {
          const sRes = await fetch(`${base}/suite-latest.bin`, {
            headers,
            signal: AbortSignal.timeout(60000),
          });
          if (sRes.ok) {
            const buf = Buffer.from(await sRes.arrayBuffer());
            if (buf.length >= 1000) {
              suiteBuf = buf;
              if (cfg.archiveSuite) {
                fs.mkdirSync(archivesDir, { recursive: true });
                const full = resolveSafeArchivePath(archivesDir, uid, formatStamp(), region);
                fs.writeFileSync(full, buf);
                suitePath = path.basename(full);
              }
            } else {
              suiteWarning = `获取到的游戏存档不完整（${buf.length} 字节）`;
            }
          } else {
            suiteWarning = `从服务器获取完整游戏存档失败（错误码 ${sRes.status}）`;
          }
        } catch (err) {
          suiteWarning = err instanceof Error ? err.message : String(err);
        }
      }

      let harukiUpload;
      if (shouldAutoUpload) {
        if (suiteBuf) {
          const resolvedUid = resolveSuiteUid(metaText, haruki.uid) || '';
          harukiUpload = await uploadSuiteToHaruki({
            region,
            bytes: suiteBuf,
            uid: resolvedUid,
            uploadCode,
            force: false,
            stateFile: harukiStateFile,
          });
        } else {
          harukiUpload = {
            status: 'error',
            message: suiteWarning || '服务器上暂无可用的完整游戏存档，请先在游戏中触发一次数据同步',
          };
        }
      }

      return { ok: true, state: parsed, metaText, suitePath, suiteWarning, harukiUpload };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('haruki:uploadSuite', async (_ev, cfg, opts) => {
    const region = validateRegion(opts?.region);
    const server = (cfg?.serverUrl || '').trim().replace(/\/+$/, '');
    const base = server && region === 'jp' ? server + '/jp' : server;
    if (!base) {
      return { status: 'error', message: '请先填写同步服务器地址，或读取同步配置文件' };
    }
    if (!validateHttpUrl(base)) {
      return { status: 'error', message: '同步服务器地址格式无效，仅支持 http:// 或 https://' };
    }
    const haruki = regionHaruki(cfg, region);
    const uploadCode = (haruki.code || '').trim();
    if (!uploadCode) {
      return { status: 'error', message: '请先填写 Haruki 上传码' };
    }
    const auth = buildBasicAuth(cfg?.username || '', cfg?.password || '');
    const headers = auth ? { Authorization: auth } : {};

    let metaText = '';
    try {
      const metaRes = await fetch(`${base}/suite-meta.txt`, {
        headers,
        signal: AbortSignal.timeout(15000),
      });
      if (metaRes.ok) metaText = await metaRes.text();
    } catch {
      // optional metadata
    }

    try {
      const sRes = await fetch(`${base}/suite-latest.bin`, {
        headers,
        signal: AbortSignal.timeout(60000),
      });
      if (!sRes.ok) {
        return { status: 'error', message: `从服务器获取完整游戏存档失败（错误码 ${sRes.status}）` };
      }
      const buf = Buffer.from(await sRes.arrayBuffer());
      const resolvedUid = resolveSuiteUid(metaText, haruki.uid) || '';
      const { harukiStateFile } = userPaths(region);
      return await uploadSuiteToHaruki({
        region,
        bytes: buf,
        uid: resolvedUid,
        uploadCode,
        force: opts?.force !== false,
        stateFile: harukiStateFile,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
      };
    }
  });

  ipcMain.handle('update:check', async (_ev, cfg) => {
    const manifestUrl = resolveManifestUrl(cfg);
    if (!manifestUrl) {
      return { ok: false, error: '请先填写同步服务器地址或更新源地址' };
    }
    if (!validateHttpUrl(manifestUrl)) {
      return { ok: false, error: '更新源地址格式无效，仅支持 http:// 或 https://' };
    }
    const serverBase = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    const sameServer = Boolean(serverBase && isSameOrigin(manifestUrl, serverBase));
    const auth = sameServer ? buildBasicAuth(cfg.username || '', cfg.password || '') : undefined;
    const headers = auth ? { Authorization: auth } : {};

    try {
      const res = await fetch(manifestUrl, { headers, signal: AbortSignal.timeout(15000) });
      if (res.status === 401) {
        return { ok: false, error: '更新服务器验证失败，请核对同步账号和密码' };
      }
      if (!res.ok) {
        return { ok: false, error: `检查更新失败（错误码 ${res.status}），请确认地址正确且网络畅通` };
      }
      const manifest = await res.json();
      const ota = readOtaMeta();
      const curWeb = ota?.version || pkgJson.version || '1.0.0';
      const curShell = pkgJson.version || '1.0.0';
      const hasWebUpdate = compareSemver(manifest.webVersion, curWeb) > 0;
      const winTarget = manifest.shells?.win;
      const hasShellUpdate = winTarget ? compareSemver(winTarget.version, curShell) > 0 : false;
      return { ok: true, manifest, hasWebUpdate, hasShellUpdate };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('update:applyWeb', async (_ev, cfg, manifest) => {
    const manifestUrl = resolveManifestUrl(cfg);
    const ota = readOtaMeta();
    const curWeb = ota?.version || pkgJson.version || '1.0.0';
    let targetInfo;
    try {
      targetInfo = validateOtaTarget({
        version: manifest?.webVersion,
        currentVersion: curWeb,
        url: manifest?.webBundleUrl,
        manifestUrl,
        sha256: manifest?.webSha256,
      });
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    const serverBase = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    const sameServer = Boolean(serverBase && isSameOrigin(targetInfo.url, serverBase));
    const auth = sameServer ? buildBasicAuth(cfg.username || '', cfg.password || '') : undefined;
    const headers = auth ? { Authorization: auth } : {};

    try {
      const res = await fetch(targetInfo.url, { headers, signal: AbortSignal.timeout(60000) });
      if (!res.ok) return { ok: false, error: `下载在线更新包失败（错误码 ${res.status}）` };
      const buf = await readResponseBytesLimited(res, MAX_OTA_DOWNLOAD_BYTES);

      const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
      if (actualSha.toLowerCase() !== targetInfo.sha256) {
        return { ok: false, error: '更新文件完整性校验未通过，为保证安全已取消更新' };
      }

      const { otaDir, otaMetaFile } = userPaths();
      const stagingDir = path.resolve(otaDir, `v-${targetInfo.version}-${Date.now()}`);
      if (!stagingDir.startsWith(path.resolve(otaDir) + path.sep)) {
        return { ok: false, error: '更新目录路径异常，已取消更新' };
      }
      extractZipSafe(buf, stagingDir);

      if (!fs.existsSync(path.join(stagingDir, 'index.html'))) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
        return { ok: false, error: '更新包内容不完整，已取消更新' };
      }

      const prevMeta = readOtaMeta();
      const nextMeta = {
        version: targetInfo.version,
        activeDir: stagingDir,
        previousDir: prevMeta?.activeDir || null,
        updatedAt: new Date().toISOString(),
      };
      fs.writeFileSync(otaMetaFile, JSON.stringify(nextMeta, null, 2), 'utf-8');

      // Clean older OTA directories except active & previous
      for (const name of fs.readdirSync(otaDir)) {
        const full = path.join(otaDir, name);
        if (
          fs.statSync(full).isDirectory() &&
          full !== nextMeta.activeDir &&
          full !== nextMeta.previousDir
        ) {
          fs.rmSync(full, { recursive: true, force: true });
        }
      }

      return { ok: true, version: targetInfo.version };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('update:downloadShell', async (_ev, cfg, manifest) => {
    const winTarget = manifest?.shells?.win;
    if (!winTarget) return { ok: false, error: '清单中未包含 Windows 更新包' };
    const manifestUrl = resolveManifestUrl(cfg);
    const curShell = pkgJson.version || '1.0.0';
    let targetInfo;
    try {
      targetInfo = validateOtaTarget({
        version: winTarget.version,
        currentVersion: curShell,
        url: winTarget.url,
        manifestUrl,
        sha256: winTarget.sha256,
      });
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    const serverBase = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    const sameServer = Boolean(serverBase && isSameOrigin(targetInfo.url, serverBase));
    const auth = sameServer ? buildBasicAuth(cfg.username || '', cfg.password || '') : undefined;
    const headers = auth ? { Authorization: auth } : {};

    try {
      const res = await fetch(targetInfo.url, { headers, signal: AbortSignal.timeout(180000) });
      if (!res.ok) return { ok: false, error: `下载新版安装包失败（错误码 ${res.status}）` };
      const buf = await readResponseBytesLimited(res, MAX_SHELL_DOWNLOAD_BYTES);
      const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
      if (actualSha.toLowerCase() !== targetInfo.sha256) {
        return { ok: false, error: '安装包完整性校验未通过，为保证安全已取消安装' };
      }

      const { updatesDir } = userPaths();
      fs.mkdirSync(updatesDir, { recursive: true });
      const filePath = path.resolve(updatesDir, `cn-mysekai-tool-${targetInfo.version}.exe`);
      if (!filePath.startsWith(path.resolve(updatesDir) + path.sep)) {
        return { ok: false, error: '安装包写入路径异常，已取消安装' };
      }
      fs.writeFileSync(filePath, buf);
      await shell.openPath(filePath);
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('update:resetOta', () => {
    const { otaMetaFile } = userPaths();
    if (fs.existsSync(otaMetaFile)) fs.rmSync(otaMetaFile, { force: true });
    return { ok: true };
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
