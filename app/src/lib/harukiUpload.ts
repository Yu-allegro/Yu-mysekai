import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { AppConfig, HarukiUploadResult, ServerRegion } from '../types/mysekai';
import { toBeijingIsoString } from './timeFormat';

export const DEFAULT_HARUKI_ENDPOINT = 'https://toolbox-api-cdn.haruki.seiunx.com';
export const HARUKI_SCRIPT_VERSION = '1.1.2';
export const HARUKI_CHUNK_SIZE = 1024 * 1024;
const uploadStateKeys = {
  cn: 'mysekai_haruki_upload_state_v1',
  jp: 'mysekai_haruki_upload_state_jp_v1',
};

type HarukiConfig = Pick<AppConfig, 'harukiUid' | 'harukiAutoUpload' | 'harukiUploadCode'>;

export function getRegionHarukiConfig(cfg: AppConfig, region: ServerRegion): HarukiConfig {
  if (region === 'jp') {
    return {
      harukiUid: cfg.jpHarukiUid ?? '',
      harukiAutoUpload: cfg.jpHarukiAutoUpload ?? false,
      harukiUploadCode: cfg.jpHarukiUploadCode ?? '',
    };
  }
  const { harukiUid, harukiAutoUpload, harukiUploadCode } = cfg;
  return { harukiUid, harukiAutoUpload, harukiUploadCode };
}

export function patchRegionHarukiConfig(cfg: AppConfig, region: ServerRegion, patch: Partial<HarukiConfig>): AppConfig {
  if (region === 'cn') return { ...cfg, ...patch };
  return {
    ...cfg,
    ...(patch.harukiUid !== undefined && { jpHarukiUid: patch.harukiUid }),
    ...(patch.harukiAutoUpload !== undefined && { jpHarukiAutoUpload: patch.harukiAutoUpload }),
    ...(patch.harukiUploadCode !== undefined && { jpHarukiUploadCode: patch.harukiUploadCode }),
  };
}

export interface HarukiUploadState {
  sha256: string;
  uid: string;
  uploadedAt: string;
}

export interface ChunkPostRequest {
  url: string;
  headers: Record<string, string>;
  body: Uint8Array;
}

export interface ChunkPostResponse {
  status: number;
  bodyText: string;
  headers: Record<string, string>;
}

export type ChunkPoster = (req: ChunkPostRequest) => Promise<ChunkPostResponse>;

export function parseUidFromMeta(metaText: string): string | null {
  if (!metaText) return null;
  for (const line of metaText.split(/\r?\n/)) {
    if (/uid/i.test(line)) {
      const m = line.match(/(\d{6,})/);
      if (m) return m[1];
    }
  }
  return null;
}

export function resolveSuiteUid(metaText: string, fallbackUid?: string): string | null {
  const fromMeta = parseUidFromMeta(metaText);
  if (fromMeta) return fromMeta;
  const trimmed = (fallbackUid || '').trim();
  return /^\d+$/.test(trimmed) ? trimmed : null;
}

export function buildHarukiOriginalUrl(uid: string, region: ServerRegion = 'cn'): string {
  if (region === 'jp') return `https://production-game-api.sekai.colorfulpalette.org/api/suite/user/${uid}`;
  return `https://mkcn-prod-public-60001-1.dailygn.com/api/suite/user/${uid}`;
}

export function buildHarukiUploadUrl(uploadCode: string, endpoint = DEFAULT_HARUKI_ENDPOINT): string {
  const base = (endpoint || DEFAULT_HARUKI_ENDPOINT).trim().replace(/\/+$/, '');
  return `${base}/api/ios/script/${encodeURIComponent(uploadCode.trim())}/upload`;
}

export function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 8192;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256HexSync(data: Uint8Array): string {
  const len = data.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(data);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    try {
      const copy = new Uint8Array(bytes);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fallback for restricted non-secure contexts
    }
  }
  return sha256HexSync(bytes);
}

function generateUploadId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-${Math.random()
    .toString(16)
    .slice(2, 10)}`;
}

function extractApiMessage(bodyText: string): string {
  if (!bodyText) return '';
  try {
    const parsed = JSON.parse(bodyText) as { message?: unknown };
    return typeof parsed.message === 'string' ? parsed.message : '';
  } catch {
    return '';
  }
}

export function interpretHarukiResponse(
  status: number,
  bodyText: string,
  isFinalChunk: boolean,
  region: ServerRegion = 'cn',
): { ok: boolean; status: HarukiUploadResult['status']; message: string } {
  if (!isFinalChunk && status === 200) {
    return { ok: true, status: 'uploaded', message: '分片已接收' };
  }
  if (isFinalChunk && status === 200) {
    try {
      const parsed = JSON.parse(bodyText) as { updatedData?: { upload_result?: string } };
      if (parsed?.updatedData?.upload_result === 'skipped') {
        return {
          ok: true,
          status: 'skipped',
          message: 'Haruki 工具箱判定数据无变化，无需重复上传',
        };
      }
    } catch {
      // non-JSON 200 treated as uploaded
    }
    return { ok: true, status: 'uploaded', message: '已上传到 Haruki 工具箱' };
  }
  if (isFinalChunk && status === 202) {
    return { ok: true, status: 'accepted', message: 'Haruki 工具箱已接收，正在后台处理' };
  }
  if (status === 401) {
    return {
      ok: false,
      status: 'error',
      message: 'Haruki 上传码无效，请在工具箱「上传数据 → iOS 模块」重新复制',
    };
  }
  if (status === 403) {
    return {
      ok: false,
      status: 'error',
      message: `无权上传该账号数据，请确认${region === 'jp' ? '日服' : '国服'} UID 已绑定到当前 Haruki 账号`,
    };
  }
  if (status === 413) {
    return {
      ok: false,
      status: 'error',
      message: '存档文件过大（错误码 413），超出了 Haruki 工具箱接收上限',
    };
  }
  if (status === 429) {
    return {
      ok: false,
      status: 'error',
      message: '上传过于频繁，请稍等几秒后再试（错误码 429）',
    };
  }
  const reason = extractApiMessage(bodyText);
  return {
    ok: false,
    status: 'error',
    message: `上传失败（错误码 ${status}${reason ? `：${reason}` : ''}），请稍后重试`,
  };
}

function getHeaderCaseInsensitive(headers: Record<string, string>, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === lower) return String(v);
  }
  return '';
}

export async function uploadSuiteBytes(opts: {
  region?: ServerRegion;
  bytes: Uint8Array;
  uid: string;
  uploadCode: string;
  force?: boolean;
  endpoint?: string;
  prevState?: HarukiUploadState | null;
  postChunk: ChunkPoster;
  sleep?: (ms: number) => Promise<void>;
  uploadId?: string;
}): Promise<{ result: HarukiUploadResult; nextState?: HarukiUploadState }> {
  const { region = 'cn' } = opts;
  const code = (opts.uploadCode || '').trim();
  if (!code) {
    return { result: { status: 'error', message: '请先填写 Haruki 上传码' } };
  }
  if (/[\r\n\x00-\x1f]/.test(code)) {
    return { result: { status: 'error', message: 'Haruki 上传码包含非法换行或控制字符，请重新复制' } };
  }
  const uid = (opts.uid || '').trim();
  if (!/^\d+$/.test(uid)) {
    return {
      result: {
        status: 'error',
        message: `未能自动识别${region === 'jp' ? '日服' : '国服'}游戏 ID，请先同步一次数据，或在下方填写你的${region === 'jp' ? '日服' : '国服'}数字 ID`,
      },
    };
  }
  if (!opts.bytes || opts.bytes.length < 1000) {
    return {
      result: { status: 'error', message: '获取到的游戏存档不完整，暂时无法上传，请重新进入游戏后再试' },
    };
  }

  const sha256 = await sha256Hex(opts.bytes);
  if (!opts.force && opts.prevState && opts.prevState.sha256 === sha256 && opts.prevState.uid === uid) {
    return {
      result: {
        status: 'skipped',
        message: '当前存档与上次上传内容一致，无需重复上传',
        uid,
        bytes: opts.bytes.length,
        sha256,
      },
    };
  }

  const url = buildHarukiUploadUrl(code, opts.endpoint);
  const originalUrl = buildHarukiOriginalUrl(uid, region);
  const uploadId = opts.uploadId || generateUploadId();
  const totalChunks = Math.ceil(opts.bytes.length / HARUKI_CHUNK_SIZE);
  const sleep = opts.sleep || ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  for (let index = 0; index < totalChunks; index++) {
    const start = index * HARUKI_CHUNK_SIZE;
    const end = Math.min(start + HARUKI_CHUNK_SIZE, opts.bytes.length);
    const chunk = opts.bytes.subarray(start, end);
    const isFinal = index + 1 === totalChunks;
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-Script-Version': HARUKI_SCRIPT_VERSION,
      'X-Original-Url': originalUrl,
      'X-Upload-Id': uploadId,
      'X-Chunk-Index': String(index),
      'X-Total-Chunks': String(totalChunks),
      'X-Upload-Code': code,
    };

    let resp: ChunkPostResponse;
    let retries = 0;
    while (true) {
      try {
        resp = await opts.postChunk({ url, headers, body: chunk });
      } catch (err) {
        return {
          result: {
            status: 'error',
            message: `连接 Haruki 工具箱失败：${err instanceof Error ? err.message : String(err)}`,
            uid,
            bytes: opts.bytes.length,
            sha256,
            chunks: totalChunks,
          },
        };
      }
      if (isFinal && resp.status === 429 && retries < 3) {
        const retryAfter = Number(getHeaderCaseInsensitive(resp.headers, 'retry-after').trim());
        if (Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 3) {
          retries += 1;
          await sleep(retryAfter * 1000);
          continue;
        }
      }
      break;
    }

    const interpreted = interpretHarukiResponse(resp.status, resp.bodyText, isFinal, region);
    if (!interpreted.ok) {
      return {
        result: {
          status: 'error',
          message: interpreted.message,
          uid,
          bytes: opts.bytes.length,
          sha256,
          chunks: totalChunks,
        },
      };
    }

    if (isFinal) {
      const uploadedAt = toBeijingIsoString();
      return {
        result: {
          status: interpreted.status,
          message: interpreted.message,
          uid,
          bytes: opts.bytes.length,
          sha256,
          chunks: totalChunks,
          uploadedAt,
        },
        nextState: { sha256, uid, uploadedAt },
      };
    }
  }

  return {
    result: { status: 'error', message: '上传流程异常结束' },
  };
}

export async function loadHarukiUploadState(region: ServerRegion = 'cn'): Promise<HarukiUploadState | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await Preferences.get({ key: uploadStateKeys[region] });
      if (res.value) return JSON.parse(res.value) as HarukiUploadState;
    } catch {
      // fallback to localStorage
    }
  }
  try {
    const raw = localStorage.getItem(uploadStateKeys[region]);
    if (raw) return JSON.parse(raw) as HarukiUploadState;
  } catch {
    // ignore
  }
  return null;
}

export async function saveHarukiUploadState(state: HarukiUploadState, region: ServerRegion = 'cn'): Promise<void> {
  const serialized = JSON.stringify(state);
  if (Capacitor.isNativePlatform()) {
    try {
      await Preferences.set({ key: uploadStateKeys[region], value: serialized });
    } catch {
      // ignore
    }
  }
  try {
    localStorage.setItem(uploadStateKeys[region], serialized);
  } catch {
    // ignore
  }
}

export function createCapacitorChunkPoster(): ChunkPoster {
  return async ({ url, headers, body }) => {
    const res = await CapacitorHttp.post({
      url,
      headers,
      data: bytesToBase64(body),
      dataType: 'file',
      connectTimeout: 15000,
      readTimeout: 30000,
    });
    const bodyText =
      typeof res.data === 'string'
        ? res.data
        : res.data != null
          ? JSON.stringify(res.data)
          : '';
    return {
      status: res.status,
      bodyText,
      headers: (res.headers as Record<string, string>) || {},
    };
  };
}
