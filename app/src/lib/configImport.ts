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

/**
 * Safely extract HTTP sync credentials from either:
 * 1) server.json (`assets_http.{base, user, password}` ONLY, never SSH fields), or
 * 2) an exported portable app config JSON (`serverUrl`, `username`, `password`).
 */
export function parseServerJsonObject(obj: unknown): ImportedServerConfig {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('配置格式无效：需要 JSON 对象');
  }
  const rec = obj as Record<string, unknown>;

  if (rec.assets_http && typeof rec.assets_http === 'object' && !Array.isArray(rec.assets_http)) {
    const ah = rec.assets_http as Record<string, unknown>;
    const base = typeof ah.base === 'string' ? ah.base.trim().replace(/\/+$/, '') : '';
    const user = typeof ah.user === 'string' ? ah.user.trim() : '';
    const pwd = typeof ah.password === 'string' ? ah.password : '';
    if (!base && !user && !pwd) {
      throw new Error('server.json 中的 assets_http 缺少有效连接信息');
    }
    return {
      ...(base ? { serverUrl: base } : {}),
      ...(user ? { username: user } : {}),
      ...(pwd ? { password: pwd } : {}),
    };
  }

  // Reject raw SSH-only server.json without assets_http so SSH password is never misread as web_auth
  if ('host_key_sha256' in rec) {
    throw new Error('该 server.json 中未包含 assets_http 配置，请手动填写 web_auth');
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
      throw new Error('未找到有效的服务器地址或用户名');
    }
    return out;
  }

  throw new Error('未识别的配置文件（需要包含 assets_http 或 serverUrl）');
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
  if (!trimmed) throw new Error('请输入配置口令或 JSON 内容');

  if (trimmed.startsWith(TOKEN_PREFIX)) {
    const b64 = trimmed.slice(TOKEN_PREFIX.length).trim();
    try {
      const jsonStr = new TextDecoder().decode(base64ToBytes(b64));
      return parseServerJsonObject(JSON.parse(jsonStr));
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('配置')) throw e;
      throw new Error('配置口令格式损坏或无法解码');
    }
  }

  try {
    return parseServerJsonObject(JSON.parse(trimmed));
  } catch (e) {
    if (e instanceof Error && (e.message.includes('assets_http') || e.message.includes('配置'))) {
      throw e;
    }
    throw new Error('无法识别的口令或 JSON 格式');
  }
}
