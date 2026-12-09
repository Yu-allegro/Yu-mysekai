import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';
import type {
  AppConfig,
  AppRuntimeInfo,
  HarukiUploadResult,
  MySekaiState,
  SyncResult,
  UpdateCheckResult,
  UpdateManifest,
} from '../types/mysekai';
import {
  base64ToBytes,
  createCapacitorChunkPoster,
  loadHarukiUploadState,
  resolveSuiteUid,
  saveHarukiUploadState,
  uploadSuiteBytes,
} from './harukiUpload';

export const BUNDLED_WEB_VERSION = '1.0.3';
export const DEFAULT_SERVER_URL = '';

export const DEFAULT_CONFIG: AppConfig = {
  serverUrl: DEFAULT_SERVER_URL,
  username: '',
  password: '',
  archiveSuite: true,
  updateManifestUrl: '',
  harukiUid: '',
  harukiAutoUpload: false,
  harukiUploadCode: '',
};

interface MysekaiNativePlugin {
  getOtaInfo(): Promise<{ otaActive: boolean; otaVersion?: string; shellVersion?: string }>;
  applyOtaBundle(opts: {
    url: string;
    authHeader?: string;
    expectedSha256: string;
    version: string;
    includesBg: boolean;
  }): Promise<{ ok: boolean; version?: string; error?: string }>;
  downloadAndInstallApk(opts: {
    url: string;
    authHeader?: string;
    expectedSha256: string;
    fileName: string;
  }): Promise<{ ok: boolean; error?: string }>;
  resetOta(): Promise<{ ok: boolean }>;
}

const MysekaiNative = registerPlugin<MysekaiNativePlugin>('MysekaiNative');

export interface ServerJsonImportResult {
  ok: boolean;
  serverUrl?: string;
  username?: string;
  password?: string;
  sourcePath?: string;
  canceled?: boolean;
  error?: string;
}

export interface ElectronDesktopAPI {
  getInfo(): Promise<AppRuntimeInfo>;
  loadConfig(): Promise<AppConfig>;
  saveConfig(cfg: AppConfig): Promise<{ ok: boolean }>;
  importServerJson(): Promise<ServerJsonImportResult>;
  loadCachedState(): Promise<MySekaiState | null>;
  saveCachedState(state: MySekaiState): Promise<{ ok: boolean }>;
  syncFromServer(cfg: AppConfig): Promise<SyncResult>;
  uploadSuiteToHaruki?: (
    cfg: AppConfig,
    opts?: { force?: boolean },
  ) => Promise<HarukiUploadResult>;
  openArchiveDir(): Promise<void>;
  checkUpdate(cfg: AppConfig): Promise<UpdateCheckResult>;
  applyWebUpdate(cfg: AppConfig, manifest: UpdateManifest): Promise<{ ok: boolean; version?: string; error?: string }>;
  downloadShellUpdate(cfg: AppConfig, manifest: UpdateManifest): Promise<{ ok: boolean; filePath?: string; error?: string }>;
  resetOta(): Promise<{ ok: boolean }>;
}

declare global {
  interface Window {
    mysekaiDesktop?: ElectronDesktopAPI;
  }
}

export function assetUrl(relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  return `./static/${clean}`;
}

export function normalizeServerUrl(url: string): string {
  return (url || '').trim().replace(/\/+$/, '');
}

export function resolveManifestUrl(cfg: AppConfig): string {
  const custom = (cfg.updateManifestUrl || '').trim();
  if (custom) return custom;
  const base = normalizeServerUrl(cfg.serverUrl);
  return base ? `${base}/app-updates/manifest.json` : '';
}

export function resolveResourceUrl(manifestUrl: string, targetUrl: string): string {
  if (/^https?:\/\//i.test(targetUrl)) return targetUrl;
  return new URL(targetUrl, manifestUrl).toString();
}

export function buildBasicAuth(username: string, password: string): string | undefined {
  if (!username && !password) return undefined;
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `Basic ${btoa(bin)}`;
}

export function compareSemver(a: string, b: string): number {
  const pa = (a || '0.0.0').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = (b || '0.0.0').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

const LS_CFG_KEY = 'mysekai_app_config_v1';
const LS_STATE_KEY = 'mysekai_cached_state_v1';
const CAP_STATE_FILE = 'mysekai-state-cache.json';

function detectPlatform(): 'electron' | 'capacitor' | 'web' {
  if (typeof window !== 'undefined' && window.mysekaiDesktop) return 'electron';
  if (Capacitor.isNativePlatform()) return 'capacitor';
  return 'web';
}

export const platformAPI = {
  get kind(): 'electron' | 'capacitor' | 'web' {
    return detectPlatform();
  },

  async getAppInfo(): Promise<AppRuntimeInfo> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.getInfo();
    }
    if (kind === 'capacitor') {
      try {
        const info = await MysekaiNative.getOtaInfo();
        return {
          platform: 'capacitor',
          shellVersion: info.shellVersion || BUNDLED_WEB_VERSION,
          webVersion: info.otaVersion || BUNDLED_WEB_VERSION,
          otaActive: Boolean(info.otaActive),
          otaVersion: info.otaVersion,
        };
      } catch {
        return {
          platform: 'capacitor',
          shellVersion: BUNDLED_WEB_VERSION,
          webVersion: BUNDLED_WEB_VERSION,
          otaActive: false,
        };
      }
    }
    return {
      platform: 'web',
      shellVersion: BUNDLED_WEB_VERSION,
      webVersion: BUNDLED_WEB_VERSION,
      otaActive: false,
    };
  },

  async loadConfig(): Promise<AppConfig> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.loadConfig();
    }
    if (kind === 'capacitor') {
      try {
        const res = await Preferences.get({ key: LS_CFG_KEY });
        if (res.value) return { ...DEFAULT_CONFIG, ...JSON.parse(res.value) };
      } catch {
        // fallback to localStorage
      }
    }
    try {
      const raw = localStorage.getItem(LS_CFG_KEY);
      if (raw) return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    } catch {
      // ignore storage errors
    }
    return { ...DEFAULT_CONFIG };
  },

  async saveConfig(cfg: AppConfig): Promise<void> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      await window.mysekaiDesktop.saveConfig(cfg);
      return;
    }
    const serialized = JSON.stringify(cfg);
    if (kind === 'capacitor') {
      try {
        await Preferences.set({ key: LS_CFG_KEY, value: serialized });
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem(LS_CFG_KEY, serialized);
    } catch {
      // ignore
    }
  },

  async importServerJson(): Promise<ServerJsonImportResult> {
    if (detectPlatform() === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.importServerJson();
    }
    return { ok: false, error: '当前页面不支持直接读取电脑文件，请手动选择文件或粘贴连接口令' };
  },

  async loadCachedState(): Promise<MySekaiState | null> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      const cached = await window.mysekaiDesktop.loadCachedState();
      if (cached) return cached;
    }
    if (kind === 'capacitor') {
      try {
        const res = await Filesystem.readFile({
          path: CAP_STATE_FILE,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
        });
        if (typeof res.data === 'string' && res.data.trim()) {
          return JSON.parse(res.data) as MySekaiState;
        }
      } catch {
        // not cached yet
      }
    }
    // Web / local dev fallback: try /data/mysekai-state.json first, then localStorage
    if (kind === 'web') {
      try {
        const r = await fetch('/data/mysekai-state.json', { cache: 'no-store' });
        if (r.ok) {
          return (await r.json()) as MySekaiState;
        }
      } catch {
        // ignore
      }
    }
    try {
      const raw = localStorage.getItem(LS_STATE_KEY);
      if (raw) return JSON.parse(raw) as MySekaiState;
    } catch {
      // ignore
    }
    return null;
  },

  async saveCachedState(state: MySekaiState): Promise<void> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      await window.mysekaiDesktop.saveCachedState(state);
      return;
    }
    const jsonText = JSON.stringify(state);
    if (kind === 'capacitor') {
      try {
        await Filesystem.writeFile({
          path: CAP_STATE_FILE,
          data: jsonText,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
        });
      } catch {
        // ignore
      }
    }
    try {
      localStorage.setItem(LS_STATE_KEY, jsonText);
    } catch {
      // quota exceeded on large state in web browser
    }
  },

  async syncFromServer(cfg: AppConfig): Promise<SyncResult> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.syncFromServer(cfg);
    }

    const base = normalizeServerUrl(cfg.serverUrl);
    if (!base) {
      return { ok: false, error: '请先填写服务器地址，或导入本地配置文件' };
    }
    const auth = buildBasicAuth(cfg.username, cfg.password);
    const headers: Record<string, string> = {};
    if (auth) headers.Authorization = auth;

    if (kind === 'capacitor') {
      try {
        let metaText = '';
        try {
          const metaRes = await CapacitorHttp.get({
            url: `${base}/suite-meta.txt`,
            connectTimeout: 15000,
            readTimeout: 15000,
          });
          if (metaRes.status === 200) {
            metaText = typeof metaRes.data === 'string' ? metaRes.data : JSON.stringify(metaRes.data);
          }
        } catch {
          // optional meta
        }

        const stateRes = await CapacitorHttp.get({
          url: `${base}/mysekai-state.json`,
          headers,
          connectTimeout: 20000,
          readTimeout: 30000,
        });
        if (stateRes.status === 401) {
          return { ok: false, error: '账号或密码不正确，请核对同步账号与密码后重试' };
        }
        if (stateRes.status < 200 || stateRes.status >= 300) {
          return { ok: false, error: `同步服务器响应异常（错误码 ${stateRes.status}），请确认服务器运行正常后重试` };
        }
        const parsed =
          typeof stateRes.data === 'string'
            ? (JSON.parse(stateRes.data) as MySekaiState)
            : (stateRes.data as MySekaiState);
        await this.saveCachedState(parsed);

        let harukiUpload: HarukiUploadResult | undefined;
        const uploadCode = (cfg.harukiUploadCode || '').trim();
        if (cfg.harukiAutoUpload && uploadCode) {
          harukiUpload = await uploadSuiteViaCapacitor({
            base,
            metaText,
            fallbackUid: cfg.harukiUid,
            uploadCode,
            force: false,
          });
        }

        return { ok: true, state: parsed, metaText, harukiUpload };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    }

    // Web browser mode: attempt fetch (works if same-origin or CORS enabled)
    try {
      const res = await fetch(`${base}/mysekai-state.json`, { headers, cache: 'no-store' });
      if (res.status === 401) {
        return { ok: false, error: '账号或密码不正确，请核对同步账号与密码后重试' };
      }
      if (!res.ok) {
        return { ok: false, error: `同步服务器响应异常（错误码 ${res.status}），请确认服务器运行正常后重试` };
      }
      const parsed = (await res.json()) as MySekaiState;
      await this.saveCachedState(parsed);
      return { ok: true, state: parsed };
    } catch {
      return {
        ok: false,
        error: '网页版因浏览器安全限制无法直接连接服务器，请改用电脑客户端、手机 App，或在下方手动导入数据文件',
      };
    }
  },

  async openArchiveDir(): Promise<void> {
    if (detectPlatform() === 'electron' && window.mysekaiDesktop) {
      await window.mysekaiDesktop.openArchiveDir();
    }
  },

  async uploadSuiteToHaruki(
    cfg: AppConfig,
    opts?: { force?: boolean },
  ): Promise<HarukiUploadResult> {
    const kind = detectPlatform();
    if (kind === 'electron') {
      if (window.mysekaiDesktop?.uploadSuiteToHaruki) {
        return window.mysekaiDesktop.uploadSuiteToHaruki(cfg, opts);
      }
      return {
        status: 'error',
        message: '当前电脑客户端版本较旧，请先下载安装新版客户端以启用 Haruki 上传',
      };
    }

    if (kind === 'capacitor') {
      const base = normalizeServerUrl(cfg.serverUrl);
      if (!base) {
        return { status: 'error', message: '请先填写服务器地址，或导入连接口令 / 配置文件' };
      }
      const uploadCode = (cfg.harukiUploadCode || '').trim();
      if (!uploadCode) {
        return { status: 'error', message: '请先填写 Haruki 上传码' };
      }
      let metaText = '';
      try {
        const metaRes = await CapacitorHttp.get({
          url: `${base}/suite-meta.txt`,
          connectTimeout: 15000,
          readTimeout: 15000,
        });
        if (metaRes.status === 200) {
          metaText =
            typeof metaRes.data === 'string' ? metaRes.data : JSON.stringify(metaRes.data);
        }
      } catch {
        // optional metadata
      }
      return uploadSuiteViaCapacitor({
        base,
        metaText,
        fallbackUid: cfg.harukiUid,
        uploadCode,
        force: opts?.force !== false,
      });
    }

    return {
      status: 'error',
      message: '网页版无法直接上传到 Haruki 工具箱，请使用电脑客户端或手机 App 操作',
    };
  },

  async checkUpdate(cfg: AppConfig): Promise<UpdateCheckResult> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.checkUpdate(cfg);
    }

    const url = resolveManifestUrl(cfg);
    if (!url) {
      return { ok: false, error: '请先填写同步服务器地址或更新源地址' };
    }
    const serverBase = normalizeServerUrl(cfg.serverUrl);
    const sameServer = Boolean(serverBase) && url.startsWith(serverBase);
    const auth = sameServer ? buildBasicAuth(cfg.username, cfg.password) : undefined;
    const headers: Record<string, string> = {};
    if (auth) headers.Authorization = auth;

    try {
      let manifest: UpdateManifest;
      if (kind === 'capacitor') {
        const res = await CapacitorHttp.get({ url, headers, connectTimeout: 15000, readTimeout: 15000 });
        if (res.status === 401) return { ok: false, error: '更新服务器验证失败，请核对同步账号和密码' };
        if (res.status < 200 || res.status >= 300) {
          return { ok: false, error: `检查更新失败（错误码 ${res.status}），请确认地址正确且网络畅通` };
        }
        manifest = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      } else {
        const res = await fetch(url, { headers, cache: 'no-store' });
        if (res.status === 401) return { ok: false, error: '更新服务器验证失败，请核对同步账号和密码' };
        if (!res.ok) return { ok: false, error: `检查更新失败（错误码 ${res.status}），请确认地址正确且网络畅通` };
        manifest = (await res.json()) as UpdateManifest;
      }

      const info = await this.getAppInfo();
      const hasWebUpdate = compareSemver(manifest.webVersion, info.webVersion) > 0;
      const shellTarget = kind === 'capacitor' ? manifest.shells?.android : manifest.shells?.win;
      const hasShellUpdate = shellTarget
        ? compareSemver(shellTarget.version, info.shellVersion) > 0
        : false;
      return { ok: true, manifest, hasWebUpdate, hasShellUpdate };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },

  async applyWebUpdate(
    cfg: AppConfig,
    manifest: UpdateManifest,
  ): Promise<{ ok: boolean; version?: string; error?: string }> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.applyWebUpdate(cfg, manifest);
    }
    if (kind === 'capacitor') {
      const manifestUrl = resolveManifestUrl(cfg);
      const bundleUrl = resolveResourceUrl(manifestUrl, manifest.webBundleUrl);
      const sameServer = bundleUrl.startsWith(normalizeServerUrl(cfg.serverUrl));
      const authHeader = sameServer ? buildBasicAuth(cfg.username, cfg.password) : undefined;
      return MysekaiNative.applyOtaBundle({
        url: bundleUrl,
        authHeader,
        expectedSha256: manifest.webSha256,
        version: manifest.webVersion,
        includesBg: Boolean(manifest.includesBg),
      });
    }
    return { ok: false, error: '网页版刷新页面即可获取最新版；在线更新仅适用于电脑客户端和手机 App' };
  },

  async downloadShellUpdate(
    cfg: AppConfig,
    manifest: UpdateManifest,
  ): Promise<{ ok: boolean; filePath?: string; error?: string }> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.downloadShellUpdate(cfg, manifest);
    }
    if (kind === 'capacitor' && manifest.shells?.android) {
      const manifestUrl = resolveManifestUrl(cfg);
      const apkUrl = resolveResourceUrl(manifestUrl, manifest.shells.android.url);
      const sameServer = apkUrl.startsWith(normalizeServerUrl(cfg.serverUrl));
      const authHeader = sameServer ? buildBasicAuth(cfg.username, cfg.password) : undefined;
      return MysekaiNative.downloadAndInstallApk({
        url: apkUrl,
        authHeader,
        expectedSha256: manifest.shells.android.sha256,
        fileName: `cn-mysekai-tool-${manifest.shells.android.version}.apk`,
      });
    }
    return { ok: false, error: '当前环境不支持自动安装客户端更新，请手动下载新版安装包' };
  },

  async resetOta(): Promise<{ ok: boolean }> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop) {
      return window.mysekaiDesktop.resetOta();
    }
    if (kind === 'capacitor') {
      return MysekaiNative.resetOta();
    }
    return { ok: false };
  },
};

async function uploadSuiteViaCapacitor(opts: {
  base: string;
  metaText: string;
  fallbackUid?: string;
  uploadCode: string;
  force: boolean;
}): Promise<HarukiUploadResult> {
  const uid = resolveSuiteUid(opts.metaText, opts.fallbackUid) || '';
  if (!uid) {
    return {
      status: 'error',
      message: '未能自动识别国服游戏 ID，请先同步一次数据，或在下方填写你的国服数字 ID',
    };
  }
  try {
    const sRes = await CapacitorHttp.get({
      url: `${opts.base}/suite-latest.bin`,
      responseType: 'arraybuffer',
      connectTimeout: 20000,
      readTimeout: 60000,
    });
    if (sRes.status < 200 || sRes.status >= 300) {
      return { status: 'error', message: `从服务器获取完整游戏存档失败（错误码 ${sRes.status}）` };
    }
    if (typeof sRes.data !== 'string' || !sRes.data.length) {
      return { status: 'error', message: '获取到的游戏存档内容为空，请先在游戏中触发一次数据同步' };
    }
    const bytes = base64ToBytes(sRes.data);
    const prevState = opts.force ? null : await loadHarukiUploadState();
    const { result, nextState } = await uploadSuiteBytes({
      bytes,
      uid,
      uploadCode: opts.uploadCode,
      force: opts.force,
      prevState,
      postChunk: createCapacitorChunkPoster(),
    });
    if (nextState) {
      await saveHarukiUploadState(nextState);
    }
    return result;
  } catch (e) {
    return {
      status: 'error',
      message: `上传存档到 Haruki 失败：${e instanceof Error ? e.message : String(e)}`,
    };
  }
}
