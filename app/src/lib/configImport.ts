import type { AppConfig } from '../types/mysekai';
import { base64ToBytes, bytesToBase64 } from './harukiUpload';

export interface ImportedServerConfig {
  serverUrl?: string;
  username?: string;
  password?: string;
  updateManifestUrl?: string;
  harukiUid?: string;
  harukiAutoUpload?: boolean;
  harukiUploadCode?: string;
  jpHarukiUid?: string;
  jpHarukiAutoUpload?: boolean;
  jpHarukiUploadCode?: string;
}

const TOKEN_PREFIX = 'mysekai-cfg:';

class ConfigImportError extends Error {}

export function validateHttpUrl(raw: string, label = '服务器地址'): string {
  const trimmed = raw.trim();
  if (/[\r\n\x00-\x1f]/.test(trimmed)) {
    throw new ConfigImportError(`${label}包含非法控制字符`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ConfigImportError(`${label}格式无效，请使用 http:// 或 https:// 开头的地址`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ConfigImportError(`${label}仅支持 http:// 或 https:// 协议`);
  }
  if (parsed.username || parsed.password) {
    throw new ConfigImportError(`${label}不能包含内嵌账号密码，请在下方表单单独填写`);
  }
  return trimmed;
}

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
    const rawBase = typeof ah.base === 'string' ? ah.base.trim().replace(/\/+$/, '') : '';
    const base = rawBase ? validateHttpUrl(rawBase, '服务器地址').replace(/\/+$/, '') : '';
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
      out.serverUrl = validateHttpUrl(rec.serverUrl, '服务器地址').replace(/\/+$/, '');
    }
    if (typeof rec.username === 'string') out.username = rec.username.trim();
    if (typeof rec.password === 'string') out.password = rec.password;
    if (typeof rec.updateManifestUrl === 'string' && rec.updateManifestUrl.trim()) {
      out.updateManifestUrl = validateHttpUrl(rec.updateManifestUrl, '更新源地址');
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
    if (typeof rec.jpHarukiUid === 'string' && rec.jpHarukiUid.trim()) {
      out.jpHarukiUid = rec.jpHarukiUid.trim();
    }
    if (typeof rec.jpHarukiAutoUpload === 'boolean') {
      out.jpHarukiAutoUpload = rec.jpHarukiAutoUpload;
    }
    if (typeof rec.jpHarukiUploadCode === 'string' && rec.jpHarukiUploadCode.trim()) {
      out.jpHarukiUploadCode = rec.jpHarukiUploadCode.trim();
    }
    if (!out.serverUrl && !out.username) {
      throw new ConfigImportError('配置文件中未找到有效的服务器地址或同步账号');
    }
    return out;
  }

  throw new ConfigImportError('无法识别该配置文件，请确认选择的是同步配置文件或连接口令');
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
    ...(imported.jpHarukiUid !== undefined ? { jpHarukiUid: imported.jpHarukiUid } : {}),
    ...(imported.jpHarukiAutoUpload !== undefined
      ? { jpHarukiAutoUpload: imported.jpHarukiAutoUpload }
      : {}),
    ...(imported.jpHarukiUploadCode !== undefined
      ? { jpHarukiUploadCode: imported.jpHarukiUploadCode }
      : {}),
  };
}

export function encodeConfigToken(
  cfg: Pick<AppConfig, 'serverUrl' | 'username' | 'password' | 'updateManifestUrl'> & ImportedServerConfig,
): string {
  const payload: ImportedServerConfig = {
    serverUrl: (cfg.serverUrl || '').trim().replace(/\/+$/, ''),
    username: (cfg.username || '').trim(),
    password: cfg.password || '',
    ...(cfg.updateManifestUrl?.trim() ? { updateManifestUrl: cfg.updateManifestUrl.trim() } : {}),
    ...(cfg.harukiUid?.trim() ? { harukiUid: cfg.harukiUid.trim() } : {}),
    ...(typeof cfg.harukiAutoUpload === 'boolean'
      ? { harukiAutoUpload: cfg.harukiAutoUpload }
      : {}),
    ...(cfg.harukiUploadCode?.trim() ? { harukiUploadCode: cfg.harukiUploadCode.trim() } : {}),
    ...(cfg.jpHarukiUid?.trim() ? { jpHarukiUid: cfg.jpHarukiUid.trim() } : {}),
    ...(typeof cfg.jpHarukiAutoUpload === 'boolean'
      ? { jpHarukiAutoUpload: cfg.jpHarukiAutoUpload }
      : {}),
    ...(cfg.jpHarukiUploadCode?.trim() ? { jpHarukiUploadCode: cfg.jpHarukiUploadCode.trim() } : {}),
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
