import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';
import type {
  AppConfig,
  ServerRegion,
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
  getRegionHarukiConfig,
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
  jpHarukiUid: '',
  jpHarukiAutoUpload: false,
  jpHarukiUploadCode: '',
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
  loadCachedState(region?: ServerRegion): Promise<MySekaiState | null>;
  saveCachedState(state: MySekaiState, region?: ServerRegion): Promise<{ ok: boolean }>;
  syncFromServer(cfg: AppConfig, region?: ServerRegion): Promise<SyncResult>;
  uploadSuiteToHaruki?: (
    cfg: AppConfig,
    opts?: { force?: boolean; region?: ServerRegion },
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
  const raw = String(targetUrl || '').trim();
  if (!raw || /[\r\n\x00-\x1f]/.test(raw)) {
    throw new Error('更新资源地址无效');
  }
  let resolved: URL;
  try {
    resolved = new URL(raw, manifestUrl);
  } catch {
    throw new Error('更新资源地址无效');
  }
  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
    throw new Error('更新资源地址仅支持 http 或 https 协议');
  }
  if (resolved.username || resolved.password) {
    throw new Error('更新资源地址不能包含内嵌账号密码');
  }
  return resolved.toString();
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
const stateKeys = { cn: 'mysekai_cached_state_v1', jp: 'mysekai_cached_state_jp_v1' };
const stateFiles = { cn: 'mysekai-state-cache.json', jp: 'mysekai-state-cache-jp.json' };
const regionKey = 'mysekai_active_region_v1';

export function loadSavedRegion(): ServerRegion {
  try { return localStorage.getItem(regionKey) === 'jp' ? 'jp' : 'cn'; }
  catch { return 'cn'; }
}

export function saveRegion(region: ServerRegion) {
  try { localStorage.setItem(regionKey, region); }
  catch { /* Private sessions may disable storage. */ }
}

function regionBase(cfg: AppConfig, region: ServerRegion) {
  const base = normalizeServerUrl(cfg.serverUrl);
  return base && region === 'jp' ? base + '/jp' : base;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isValidCachedState(v: unknown): v is MySekaiState {
  if (!isPlainObject(v)) return false;
  return v.updatedResources === undefined || isPlainObject(v.updatedResources);
}

function hasValidUpdatedResources(v: unknown): v is MySekaiState {
  return isPlainObject(v) && isPlainObject(v.updatedResources);
}

function detectPlatform(): 'electron' | 'capacitor' | 'web' {
  if (typeof window !== 'undefined' && window.mysekaiDesktop) return 'electron';
  if (Capacitor.isNativePlatform()) return 'capacitor';
  return 'web';
}

function isSameOriginUrl(targetUrl: string, serverBase: string): boolean {
  try {
    const a = new URL(targetUrl);
    const b = new URL(serverBase);
    if ((a.protocol !== 'http:' && a.protocol !== 'https:') || a.username || a.password) return false;
    return a.origin === b.origin;
  } catch {
    return false;
  }
}

function serverAuthHeaders(cfg: AppConfig, targetUrl?: string): Record<string, string> {
  const base = normalizeServerUrl(cfg.serverUrl);
  if (targetUrl && (!base || !isSameOriginUrl(targetUrl, base))) return {};
  const auth = buildBasicAuth(cfg.username, cfg.password);
  return auth ? { Authorization: auth } : {};
}

async function fetchMetaText(kind: 'web' | 'capacitor', base: string, headers: Record<string, string>): Promise<string> {
  try {
    if (kind === 'web') {
      const res = await fetch(`${base}/suite-meta.txt`, { headers, cache: 'no-store' });
      return res.ok ? await res.text() : '';
    }
    const res = await CapacitorHttp.get({
      url: `${base}/suite-meta.txt`,
      headers,
      connectTimeout: 15000,
      readTimeout: 15000,
    });
    if (res.status === 200) {
      return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    }
  } catch {
    // optional metadata
  }
  return '';
}

class HttpStatusError extends Error {}

async function getJsonWithAuth<T>(
  kind: 'capacitor' | 'web' | 'electron',
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
  authError: string,
  formatStatusError: (status: number) => string,
): Promise<T> {
  let status: number;
  let data: unknown;
  if (kind === 'capacitor') {
    const res = await CapacitorHttp.get({
      url,
      headers,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    status = res.status;
    data = typeof res.data === 'string' && status >= 200 && status < 300 ? JSON.parse(res.data) : res.data;
  } else {
    const res = await fetch(url, { headers, cache: 'no-store' });
    status = res.status;
    data = res.ok ? await res.json() : null;
  }
  if (status === 401) throw new HttpStatusError(authError);
  if (status < 200 || status >= 300) throw new HttpStatusError(formatStatusError(status));
  return data as T;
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
      return { ...DEFAULT_CONFIG, ...await window.mysekaiDesktop.loadConfig() };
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

  async loadCachedState(region: ServerRegion = 'cn'): Promise<MySekaiState | null> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop &&
        (region === 'cn' || (await window.mysekaiDesktop.getInfo()).capabilities?.jpSync)) {
      const cached = await window.mysekaiDesktop.loadCachedState(region);
      if (isValidCachedState(cached)) return cached;
      if (region === 'jp') {
        try {
          const raw = localStorage.getItem(stateKeys.jp);
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            if (isValidCachedState(parsed)) {
              const saved = await window.mysekaiDesktop.saveCachedState(parsed, 'jp');
              if (saved && saved.ok !== false) {
                try { localStorage.removeItem(stateKeys.jp); } catch { /* ignore */ }
              }
              return parsed;
            }
          }
        } catch {
          // ignore corrupt or unavailable localStorage during legacy JP migration
        }
      }
      return null;
    }
    if (kind === 'capacitor') {
      try {
        const res = await Filesystem.readFile({
          path: stateFiles[region],
          directory: Directory.Data,
          encoding: Encoding.UTF8,
        });
        if (typeof res.data === 'string' && res.data.trim()) {
          const parsed: unknown = JSON.parse(res.data);
          if (isValidCachedState(parsed)) return parsed;
        }
      } catch {
        // not cached yet or corrupt
      }
    }
    // Prefer persisted localStorage cache before falling back to static /data/mysekai-state.json on Web.
    try {
      const raw = localStorage.getItem(stateKeys[region]);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidCachedState(parsed)) return parsed;
      }
    } catch {
      // ignore corrupt or unavailable localStorage
    }
    if (kind === 'web' && region === 'cn') {
      try {
        const r = await fetch('/data/mysekai-state.json', { cache: 'no-store' });
        if (r.ok) {
          const parsed: unknown = await r.json();
          if (isValidCachedState(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return null;
  },

  async saveCachedState(state: MySekaiState, region: ServerRegion = 'cn'): Promise<void> {
    const kind = detectPlatform();
    if (kind === 'electron' && window.mysekaiDesktop &&
        (region === 'cn' || (await window.mysekaiDesktop.getInfo()).capabilities?.jpSync)) {
      const res = await window.mysekaiDesktop.saveCachedState(state, region);
      if (res && res.ok === false) {
        throw new Error('保存本地缓存失败');
      }
      return;
    }
    const jsonText = JSON.stringify(state);
    if (kind === 'capacitor') {
      await Filesystem.writeFile({
        path: stateFiles[region],
        data: jsonText,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      try {
        localStorage.setItem(stateKeys[region], jsonText);
      } catch {
        // optional secondary copy on Capacitor
      }
      return;
    }
    // Propagate quota/private-mode write errors on Web so callers can warn the user.
    localStorage.setItem(stateKeys[region], jsonText);
  },

  async syncFromServer(cfg: AppConfig, region: ServerRegion = 'cn'): Promise<SyncResult> {
    const kind = detectPlatform();
    if (kind === 'electron') {
      if (region === 'jp' && !(await window.mysekaiDesktop!.getInfo()).capabilities?.jpSync) {
        return { ok: false, error: '当前电脑客户端版本较旧，不支持日服数据同步，请先在「同步与更新」页下载安装新版桌面客户端' };
      }
      const res = await window.mysekaiDesktop!.syncFromServer(cfg, region);
      if (res.ok && !hasValidUpdatedResources(res.state)) {
        return {
          ok: false,
          error: '同步结果中缺少游戏数据，已保留上次存档',
          _shellClobbered: true,
        } as SyncResult;
      }
      return res;
    }

    const base = regionBase(cfg, region);
    if (!base) {
      return { ok: false, error: '请先填写服务器地址，或导入本地配置文件' };
    }
    const headers = serverAuthHeaders(cfg);
    try {
      const haruki = getRegionHarukiConfig(cfg, region);
      const uploadCode = haruki.harukiUploadCode.trim();
      const autoUpload = kind === 'capacitor' && haruki.harukiAutoUpload && Boolean(uploadCode);
      const metaText = kind === 'capacitor' ? await fetchMetaText(kind, base, headers) : '';
      const parsed = await getJsonWithAuth<MySekaiState>(
        kind,
        `${base}/mysekai-state.json`,
        headers,
        30000,
        '账号或密码不正确，请核对同步账号与密码后重试',
        (s) => `同步服务器响应异常（错误码 ${s}），请确认服务器运行正常后重试`,
      );
      if (!hasValidUpdatedResources(parsed)) {
        return { ok: false, error: '同步结果中缺少游戏数据，已保留上次存档' };
      }
      let harukiUpload: HarukiUploadResult | undefined;
      if (autoUpload) {
        harukiUpload = await uploadSuiteFromServer({
          kind: 'capacitor',
          region,
          base,
          headers,
          metaText,
          fallbackUid: haruki.harukiUid,
          uploadCode,
          force: false,
        });
      }

      return { ok: true, state: parsed, ...(metaText ? { metaText } : {}), ...(harukiUpload ? { harukiUpload } : {}) };
    } catch (e) {
      if (kind === 'web' && !(e instanceof HttpStatusError)) {
        return {
          ok: false,
          error: '网页版因浏览器安全限制无法直接连接服务器，请改用电脑客户端、手机 App，或在下方手动导入数据文件',
        };
      }
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },

  async openArchiveDir(): Promise<void> {
    if (detectPlatform() === 'electron' && window.mysekaiDesktop) {
      await window.mysekaiDesktop.openArchiveDir();
    }
  },

  async uploadSuiteToHaruki(
    cfg: AppConfig,
    opts?: { force?: boolean; region?: ServerRegion },
  ): Promise<HarukiUploadResult> {
    const kind = detectPlatform();
    const region = opts?.region ?? 'cn';
    if (kind === 'electron') {
      if (region === 'jp' && !(await platformAPI.getAppInfo()).capabilities?.jpHarukiUpload) {
        return { status: 'error', message: '当前电脑客户端版本较旧，不支持日服存档上传，请先在「同步与更新」页下载安装新版桌面客户端' };
      }
      if (window.mysekaiDesktop?.uploadSuiteToHaruki) {
        return window.mysekaiDesktop.uploadSuiteToHaruki(cfg, opts);
      }
      return {
        status: 'error',
        message: '当前电脑客户端版本较旧，请先下载安装新版客户端以启用 Haruki 上传',
      };
    }

    if (kind === 'capacitor') {
      const base = regionBase(cfg, region);
      if (!base) {
        return { status: 'error', message: '请先填写服务器地址，或导入连接口令 / 配置文件' };
      }
      const haruki = getRegionHarukiConfig(cfg, region);
      const uploadCode = haruki.harukiUploadCode.trim();
      if (!uploadCode) {
        return { status: 'error', message: '请先填写 Haruki 上传码' };
      }
      const headers = serverAuthHeaders(cfg);
      const metaText = await fetchMetaText(kind, base, headers);
      return uploadSuiteFromServer({
        kind, region, base, headers, metaText,
        fallbackUid: haruki.harukiUid,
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
    try {
      const manifest = await getJsonWithAuth<UpdateManifest>(
        kind,
        url,
        serverAuthHeaders(cfg, url),
        15000,
        '更新服务器验证失败，请核对同步账号和密码',
        (s) => `检查更新失败（错误码 ${s}），请确认地址正确且网络畅通`,
      );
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
      const bundleUrl = resolveResourceUrl(resolveManifestUrl(cfg), manifest.webBundleUrl);
      return MysekaiNative.applyOtaBundle({
        url: bundleUrl,
        authHeader: serverAuthHeaders(cfg, bundleUrl).Authorization,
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
      const apkUrl = resolveResourceUrl(resolveManifestUrl(cfg), manifest.shells.android.url);
      return MysekaiNative.downloadAndInstallApk({
        url: apkUrl,
        authHeader: serverAuthHeaders(cfg, apkUrl).Authorization,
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

async function uploadSuiteFromServer(opts: {
  kind: 'web' | 'capacitor';
  region: ServerRegion;
  base: string;
  headers: Record<string, string>;
  metaText: string;
  fallbackUid?: string;
  uploadCode: string;
  force: boolean;
}): Promise<HarukiUploadResult> {
  const { region, kind } = opts;
  const label = region === 'jp' ? '日服' : '国服';
  const uid = resolveSuiteUid(opts.metaText, opts.fallbackUid) || '';
  if (!uid) {
    return {
      status: 'error',
      message: `未能自动识别${label}游戏 ID，请先同步一次数据，或在下方填写你的${label}数字 ID`,
    };
  }
  try {
    const url = `${opts.base}/suite-latest.bin`;
    const sRes = kind === 'capacitor'
      ? await CapacitorHttp.get({
          url, headers: opts.headers, responseType: 'arraybuffer',
          connectTimeout: 20000, readTimeout: 60000,
        })
      : await fetch(url, { headers: opts.headers, cache: 'no-store' });
    if (sRes.status < 200 || sRes.status >= 300) {
      return { status: 'error', message: `从服务器获取完整游戏存档失败（错误码 ${sRes.status}）` };
    }
    const bytes = 'data' in sRes ? base64ToBytes(sRes.data) : new Uint8Array(await sRes.arrayBuffer());
    if (!bytes.length) {
      return { status: 'error', message: '获取到的游戏存档内容为空，请先在游戏中触发一次数据同步' };
    }
    const prevState = opts.force ? null : await loadHarukiUploadState(region);
    const { result, nextState } = await uploadSuiteBytes({
      bytes,
      uid,
      uploadCode: opts.uploadCode,
      force: opts.force,
      prevState,
      region,
      postChunk: kind === 'capacitor' ? createCapacitorChunkPoster() : async ({ url, headers, body }) => {
        const response = await fetch(url, { method: 'POST', headers, body: body.slice() });
        return { status: response.status, bodyText: await response.text(), headers: Object.fromEntries(response.headers) };
      },
    });
    if (nextState) {
      await saveHarukiUploadState(nextState, region);
    }
    return result;
  } catch (e) {
    return {
      status: 'error',
      message: `上传存档到 Haruki 失败：${e instanceof Error ? e.message : String(e)}`,
    };
  }
}
