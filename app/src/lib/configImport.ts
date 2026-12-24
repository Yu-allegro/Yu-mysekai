import type { AppConfig } from '../types/mysekai';

export interface ImportedServerConfig {
  serverUrl?: string;
  username?: string;
  password?: string;
  updateManifestUrl?: string;
  harukiUid?: string;
  harukiAutoUpload?: boolean;
  harukiUploadCode?: string;
}

const TOKEN_PREFIX = 'mysekai-cfg:';

class ConfigImportError extends Error {}

/**
 * Safely extract HTTP sync credentials from either:
 * 1) server.json (`assets_http.{base, user, password}` ONLY, never SSH fields), or
 * 2) an exported portable app config JSON (`serverUrl`, `username`, `password`).
 */
export function parseServerJsonObject(obj: unknown): ImportedServerConfig {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new ConfigImportError('配置文件格式不正确，请确认选择了完整的配置文件');
  }
  const rec = obj as Record<string, unknown>;

  if (rec.assets_http && typeof rec.assets_http === 'object' && !Array.isArray(rec.assets_http)) {
    const ah = rec.assets_http as Record<string, unknown>;
    const base = typeof ah.base === 'string' ? ah.base.trim().replace(/\/+$/, '') : '';
    const user = typeof ah.user === 'string' ? ah.user.trim() : '';
    const pwd = typeof ah.password === 'string' ? ah.password : '';
    if (!base && !user && !pwd) {
      throw new ConfigImportError('配置文件缺少服务器地址或登录账号，请检查文件内容');
    }
    return {
      ...(base ? { serverUrl: base } : {}),
      ...(user ? { username: user } : {}),
      ...(pwd ? { password: pwd } : {}),
    };
  }

  // Reject raw SSH-only server.json without assets_http so SSH password is never misread as web_auth
  if ('host_key_sha256' in rec) {
    throw new ConfigImportError('该配置文件未包含网页同步连接信息（仅含服务器管理配置），请手动填写同步账号和密码');
  }

  if (typeof rec.serverUrl === 'string' || typeof rec.username === 'string') {
    const out: ImportedServerConfig = {};
    if (typeof rec.serverUrl === 'string' && rec.serverUrl.trim()) {
      out.serverUrl = rec.serverUrl.trim().replace(/\/+$/, '');
    }
    if (typeof rec.username === 'string') out.username = rec.username.trim();
    if (typeof rec.password === 'string') out.password = rec.password;
    if (typeof rec.updateManifestUrl === 'string' && rec.updateManifestUrl.trim()) {
      out.updateManifestUrl = rec.updateManifestUrl.trim();
    }
    if (typeof rec.harukiUid === 'string' && rec.harukiUid.trim()) {
      out.harukiUid = rec.harukiUid.trim();
    }
    if (typeof rec.harukiAutoUpload === 'boolean') {
      out.harukiAutoUpload = rec.harukiAutoUpload;
    }
    if (typeof rec.harukiUploadCode === 'string' && rec.harukiUploadCode.trim()) {
      out.harukiUploadCode = rec.harukiUploadCode.trim();
    }
    if (!out.serverUrl && !out.username) {
      throw new ConfigImportError('配置文件中未找到有效的服务器地址或同步账号');
    }
    return out;
  }

  throw new ConfigImportError('无法识别该配置文件，请确认选择的是同步配置文件或连接口令');
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function mergeImportedConfig(
  base: AppConfig,
  imported: ImportedServerConfig,
): AppConfig {
  return {
    ...base,
    ...(imported.serverUrl ? { serverUrl: imported.serverUrl } : {}),
    ...(imported.username !== undefined ? { username: imported.username } : {}),
    ...(imported.password !== undefined ? { password: imported.password } : {}),
    ...(imported.updateManifestUrl ? { updateManifestUrl: imported.updateManifestUrl } : {}),
    ...(imported.harukiUid !== undefined ? { harukiUid: imported.harukiUid } : {}),
    ...(imported.harukiAutoUpload !== undefined
      ? { harukiAutoUpload: imported.harukiAutoUpload }
      : {}),
    ...(imported.harukiUploadCode !== undefined
      ? { harukiUploadCode: imported.harukiUploadCode }
      : {}),
  };
}

export function encodeConfigToken(
  cfg: Pick<
    AppConfig,
    'serverUrl' | 'username' | 'password' | 'updateManifestUrl' | 'harukiUid' | 'harukiAutoUpload' | 'harukiUploadCode'
  > |
    (Pick<AppConfig, 'serverUrl' | 'username' | 'password' | 'updateManifestUrl'> &
      Partial<Pick<AppConfig, 'harukiUid' | 'harukiAutoUpload' | 'harukiUploadCode'>>),
): string {
  const payload: ImportedServerConfig = {
    serverUrl: (cfg.serverUrl || '').trim().replace(/\/+$/, ''),
    username: (cfg.username || '').trim(),
    password: cfg.password || '',
    ...(cfg.updateManifestUrl?.trim() ? { updateManifestUrl: cfg.updateManifestUrl.trim() } : {}),
    ...(cfg.harukiUid?.trim() ? { harukiUid: cfg.harukiUid.trim() } : {}),
    ...(typeof cfg.harukiAutoUpload === 'boolean' && cfg.harukiAutoUpload
      ? { harukiAutoUpload: true }
      : {}),
    ...(cfg.harukiUploadCode?.trim() ? { harukiUploadCode: cfg.harukiUploadCode.trim() } : {}),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return TOKEN_PREFIX + bytesToBase64(bytes);
}

export function decodeConfigToken(raw: string): ImportedServerConfig {
  const trimmed = (raw || '').trim();
  if (!trimmed) throw new ConfigImportError('请先粘贴连接口令或配置内容');

  if (trimmed.startsWith(TOKEN_PREFIX)) {
    const b64 = trimmed.slice(TOKEN_PREFIX.length).replace(/\s+/g, '');
    try {
      const jsonStr = new TextDecoder().decode(base64ToBytes(b64));
      return parseServerJsonObject(JSON.parse(jsonStr));
    } catch (e) {
      if (e instanceof ConfigImportError) throw e;
      throw new ConfigImportError('连接口令不完整或格式有误，请重新复制后再粘贴');
    }
  }

  try {
    return parseServerJsonObject(JSON.parse(trimmed));
  } catch (e) {
    if (e instanceof ConfigImportError) {
      throw e;
    }
    throw new ConfigImportError('无法识别输入的内容，请确认粘贴的是完整的连接口令');
  }
}
