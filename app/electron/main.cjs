const { app, BrowserWindow, dialog, ipcMain, protocol, safeStorage, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const { resolveSuiteUid, uploadSuiteToHaruki } = require('./harukiUpload.cjs');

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

function userPaths() {
  const base = app.getPath('userData');
  return {
    base,
    configFile: path.join(base, 'config.json'),
    dataDir: path.join(base, 'data'),
    stateFile: path.join(base, 'data', 'mysekai-state.json'),
    harukiStateFile: path.join(base, 'data', 'haruki-upload-state.json'),
    archivesDir: path.join(base, 'archives'),
    otaDir: path.join(base, 'ota'),
    otaMetaFile: path.join(base, 'ota', 'meta.json'),
    updatesDir: path.join(base, 'updates'),
  };
}

function safeJoin(rootDir, relPath) {
  const cleanRel = decodeURIComponent(relPath || '')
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
    return {
      ...defaults,
      ...raw,
      password,
      harukiUploadCode,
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
  fs.writeFileSync(configFile, JSON.stringify(toSave, null, 2), 'utf-8');
}

function buildBasicAuth(username, password) {
  if (!username && !password) return undefined;
  return 'Basic ' + Buffer.from(`${username}:${password}`, 'utf-8').toString('base64');
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0')
    .replace(/^v/, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0')
    .replace(/^v/, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

function resolveManifestUrl(cfg) {
  const custom = (cfg.updateManifestUrl || '').trim();
  if (custom) return custom;
  const base = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
  return base ? `${base}/app-updates/manifest.json` : '';
}

function pruneBackups(dataDir) {
  try {
    const baks = fs
      .readdirSync(dataDir)
      .filter((n) => n.startsWith('mysekai-state.json.bak-'))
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
    title: '烤森资源工具 · MySekai',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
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
        title: '选择 server.json 配置文件',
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
        return { ok: false, error: '所选文件中未包含 assets_http 字段（不会读取 SSH 密码）' };
      }
      const serverUrl = typeof ah.base === 'string' ? ah.base.trim().replace(/\/+$/, '') : '';
      const username = typeof ah.user === 'string' ? ah.user.trim() : '';
      const password = typeof ah.password === 'string' ? ah.password : '';
      if (!serverUrl || !username || !password) {
        return { ok: false, error: 'assets_http 中缺少 base / user / password' };
      }
      return { ok: true, serverUrl, username, password, sourcePath: targetPath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('state:load', () => {
    const { stateFile } = userPaths();
    if (fs.existsSync(stateFile)) {
      try {
        return JSON.parse(fs.readFileSync(stateFile, 'utf-8'));
      } catch {
        return null;
      }
    }
    if (!app.isPackaged) {
      const devState = path.resolve(appRoot, '..', 'data', 'mysekai-state.json');
      if (fs.existsSync(devState)) {
        try {
          return JSON.parse(fs.readFileSync(devState, 'utf-8'));
        } catch {
          return null;
        }
      }
    }
    return null;
  });

  ipcMain.handle('state:save', (_ev, stateObj) => {
    const { dataDir, stateFile } = userPaths();
    fs.mkdirSync(dataDir, { recursive: true });
    if (fs.existsSync(stateFile)) {
      fs.copyFileSync(stateFile, path.join(dataDir, `mysekai-state.json.bak-${formatStamp()}`));
      pruneBackups(dataDir);
    }
    fs.writeFileSync(stateFile, JSON.stringify(stateObj), 'utf-8');
    return { ok: true };
  });

  ipcMain.handle('app:openArchiveDir', async () => {
    const { base, archivesDir } = userPaths();
    fs.mkdirSync(archivesDir, { recursive: true });
    await shell.openPath(fs.existsSync(archivesDir) ? archivesDir : base);
  });

  ipcMain.handle('sync:pull', async (_ev, cfg) => {
    const base = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    if (!base) {
      return { ok: false, error: '请先填写服务器地址，或读取 server.json' };
    }
    const auth = buildBasicAuth(cfg.username || '', cfg.password || '');
    const headers = auth ? { Authorization: auth } : {};

    let metaText = '';
    let uid = 'unknown';
    try {
      const metaRes = await fetch(`${base}/suite-meta.txt`, { signal: AbortSignal.timeout(15000) });
      if (metaRes.ok) {
        metaText = await metaRes.text();
        for (const line of metaText.split(/\r?\n/)) {
          if (line.includes('UID')) uid = line.split(':').pop().trim() || uid;
        }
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
        return { ok: false, error: '鉴权失败 (401)：请检查 web_auth 用户名和密码' };
      }
      if (!res.ok) {
        return { ok: false, error: `服务器返回状态码 HTTP ${res.status}` };
      }
      const text = await res.text();
      const parsed = JSON.parse(text);
      const { dataDir, stateFile, harukiStateFile, archivesDir } = userPaths();
      fs.mkdirSync(dataDir, { recursive: true });
      if (fs.existsSync(stateFile)) {
        fs.copyFileSync(stateFile, path.join(dataDir, `mysekai-state.json.bak-${formatStamp()}`));
        pruneBackups(dataDir);
      }
      fs.writeFileSync(stateFile, text, 'utf-8');

      const uploadCode = (cfg.harukiUploadCode || '').trim();
      const shouldAutoUpload = Boolean(cfg.harukiAutoUpload && uploadCode);
      const shouldFetchSuite = Boolean(cfg.archiveSuite || shouldAutoUpload);

      let suiteBuf = null;
      let suitePath;
      let suiteWarning;
      if (shouldFetchSuite) {
        try {
          const sRes = await fetch(`${base}/suite-latest.bin`, { signal: AbortSignal.timeout(60000) });
          if (sRes.ok) {
            const buf = Buffer.from(await sRes.arrayBuffer());
            if (buf.length >= 1000) {
              suiteBuf = buf;
              if (cfg.archiveSuite) {
                fs.mkdirSync(archivesDir, { recursive: true });
                const fn = `cn-${uid}-suite-${formatStamp()}.bin`;
                const full = path.join(archivesDir, fn);
                fs.writeFileSync(full, buf);
                suitePath = fn;
              }
            } else {
              suiteWarning = `suite-latest.bin 过小（${buf.length} 字节）`;
            }
          } else {
            suiteWarning = `拉取 suite-latest.bin 失败 (HTTP ${sRes.status})`;
          }
        } catch (err) {
          suiteWarning = err instanceof Error ? err.message : String(err);
        }
      }

      let harukiUpload;
      if (shouldAutoUpload) {
        if (suiteBuf) {
          const resolvedUid = resolveSuiteUid(metaText, cfg.harukiUid) || '';
          harukiUpload = await uploadSuiteToHaruki({
            bytes: suiteBuf,
            uid: resolvedUid,
            uploadCode,
            force: false,
            stateFile: harukiStateFile,
          });
        } else {
          harukiUpload = {
            status: 'error',
            message: suiteWarning || '服务器上尚未抓到有效的 suite-latest.bin',
          };
        }
      }

      return { ok: true, state: parsed, metaText, suitePath, suiteWarning, harukiUpload };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('haruki:uploadSuite', async (_ev, cfg, opts) => {
    const base = (cfg?.serverUrl || '').trim().replace(/\/+$/, '');
    if (!base) {
      return { status: 'error', message: '请先填写服务器地址，或读取 server.json' };
    }
    const uploadCode = (cfg?.harukiUploadCode || '').trim();
    if (!uploadCode) {
      return { status: 'error', message: '请先填写 Haruki 上传码' };
    }

    let metaText = '';
    try {
      const metaRes = await fetch(`${base}/suite-meta.txt`, { signal: AbortSignal.timeout(15000) });
      if (metaRes.ok) metaText = await metaRes.text();
    } catch {
      // optional metadata
    }

    try {
      const sRes = await fetch(`${base}/suite-latest.bin`, { signal: AbortSignal.timeout(60000) });
      if (!sRes.ok) {
        return { status: 'error', message: `拉取 suite-latest.bin 失败 (HTTP ${sRes.status})` };
      }
      const buf = Buffer.from(await sRes.arrayBuffer());
      const resolvedUid = resolveSuiteUid(metaText, cfg?.harukiUid) || '';
      const { harukiStateFile } = userPaths();
      return await uploadSuiteToHaruki({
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
      return { ok: false, error: '请先填写服务器地址或更新清单地址' };
    }
    const serverBase = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    const sameServer = serverBase && manifestUrl.startsWith(serverBase);
    const auth = sameServer ? buildBasicAuth(cfg.username || '', cfg.password || '') : undefined;
    const headers = auth ? { Authorization: auth } : {};

    try {
      const res = await fetch(manifestUrl, { headers, signal: AbortSignal.timeout(15000) });
      if (res.status === 401) {
        return { ok: false, error: '更新源鉴权失败 (401)' };
      }
      if (!res.ok) {
        return { ok: false, error: `获取更新清单失败 (HTTP ${res.status})` };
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
    const bundleUrl = /^https?:\/\//i.test(manifest.webBundleUrl)
      ? manifest.webBundleUrl
      : new URL(manifest.webBundleUrl, manifestUrl).toString();
    const serverBase = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    const sameServer = serverBase && bundleUrl.startsWith(serverBase);
    const auth = sameServer ? buildBasicAuth(cfg.username || '', cfg.password || '') : undefined;
    const headers = auth ? { Authorization: auth } : {};

    try {
      const res = await fetch(bundleUrl, { headers, signal: AbortSignal.timeout(60000) });
      if (!res.ok) return { ok: false, error: `下载热更新包失败 (HTTP ${res.status})` };
      const buf = Buffer.from(await res.arrayBuffer());

      const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
      if (manifest.webSha256 && actualSha.toLowerCase() !== manifest.webSha256.toLowerCase()) {
        return { ok: false, error: '热更新包 SHA-256 校验不匹配，已中止更新' };
      }

      const { otaDir, otaMetaFile } = userPaths();
      const stagingDir = path.join(otaDir, `v-${manifest.webVersion}-${Date.now()}`);
      fs.mkdirSync(stagingDir, { recursive: true });

      const zip = new AdmZip(buf);
      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue;
        const target = safeJoin(stagingDir, entry.entryName);
        if (!target) {
          fs.rmSync(stagingDir, { recursive: true, force: true });
          return { ok: false, error: `检测到非法压缩路径: ${entry.entryName}` };
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, entry.getData());
      }

      if (!fs.existsSync(path.join(stagingDir, 'index.html'))) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
        return { ok: false, error: '热更新包内缺少 index.html' };
      }

      const prevMeta = readOtaMeta();
      const nextMeta = {
        version: manifest.webVersion,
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

      return { ok: true, version: manifest.webVersion };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('update:downloadShell', async (_ev, cfg, manifest) => {
    const winTarget = manifest?.shells?.win;
    if (!winTarget) return { ok: false, error: '清单中未包含 Windows 更新包' };
    const manifestUrl = resolveManifestUrl(cfg);
    const exeUrl = /^https?:\/\//i.test(winTarget.url)
      ? winTarget.url
      : new URL(winTarget.url, manifestUrl).toString();
    const serverBase = (cfg.serverUrl || '').trim().replace(/\/+$/, '');
    const sameServer = serverBase && exeUrl.startsWith(serverBase);
    const auth = sameServer ? buildBasicAuth(cfg.username || '', cfg.password || '') : undefined;
    const headers = auth ? { Authorization: auth } : {};

    try {
      const res = await fetch(exeUrl, { headers, signal: AbortSignal.timeout(180000) });
      if (!res.ok) return { ok: false, error: `下载安装包失败 (HTTP ${res.status})` };
      const buf = Buffer.from(await res.arrayBuffer());
      const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
      if (winTarget.sha256 && actualSha.toLowerCase() !== winTarget.sha256.toLowerCase()) {
        return { ok: false, error: '安装包 SHA-256 校验失败' };
      }

      const { updatesDir } = userPaths();
      fs.mkdirSync(updatesDir, { recursive: true });
      const filePath = path.join(updatesDir, `cn-mysekai-tool-${winTarget.version}.exe`);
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
