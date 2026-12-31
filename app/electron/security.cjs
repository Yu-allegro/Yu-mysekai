'use strict';

const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');

const MAX_OTA_DOWNLOAD_BYTES = 50 * 1024 * 1024;
const MAX_SHELL_DOWNLOAD_BYTES = 200 * 1024 * 1024;
const DEFAULT_MAX_ZIP_ENTRIES = 1500;
const DEFAULT_MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
const STRICT_SEMVER_RE = /^\d+\.\d+\.\d+$/;
const SHA256_HEX_RE = /^[0-9a-fA-F]{64}$/;

function validateHttpUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s || /[\r\n\0]/.test(s)) return null;
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isSameOrigin(targetUrl, baseUrl) {
  try {
    const t = new URL(String(targetUrl || '').trim());
    const b = new URL(String(baseUrl || '').trim());
    if (t.protocol !== 'http:' && t.protocol !== 'https:') return false;
    if (b.protocol !== 'http:' && b.protocol !== 'https:') return false;
    return t.origin === b.origin;
  } catch {
    return false;
  }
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

function validateOtaTarget({ version, currentVersion, url, manifestUrl, sha256 }) {
  const cleanVersion = String(version || '').trim();
  if (!STRICT_SEMVER_RE.test(cleanVersion)) {
    throw new Error('更新版本号格式异常，已取消更新');
  }
  if (currentVersion && compareSemver(cleanVersion, currentVersion) <= 0) {
    throw new Error('不允许降级安装旧版本或重复安装相同版本');
  }
  const cleanSha = String(sha256 || '').trim();
  if (!SHA256_HEX_RE.test(cleanSha)) {
    throw new Error('更新包缺少有效的完整性校验信息，为保证安全已取消更新');
  }
  const rawUrl = String(url || '').trim();
  if (!rawUrl || /[\r\n\0]/.test(rawUrl)) {
    throw new Error('更新包下载地址无效');
  }
  let resolved;
  try {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawUrl)) {
      resolved = new URL(rawUrl);
    } else {
      const base = validateHttpUrl(manifestUrl);
      if (!base) throw new Error('更新清单地址无效');
      resolved = new URL(rawUrl, base);
    }
  } catch {
    throw new Error('更新包下载地址无效');
  }
  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
    throw new Error('更新包下载地址仅支持网页连接协议');
  }
  if (resolved.username || resolved.password) {
    throw new Error('更新包下载地址不允许包含嵌入凭据');
  }
  return {
    version: cleanVersion,
    url: resolved.toString(),
    sha256: cleanSha.toLowerCase(),
  };
}

function safeJoinZipEntry(rootDir, entryName) {
  if (typeof entryName !== 'string' || !entryName || entryName.includes('\0')) {
    return null;
  }
  if (entryName.startsWith('/') || entryName.startsWith('\\') || /^[A-Za-z]:/.test(entryName)) {
    return null;
  }
  const normalized = entryName.replace(/\\/g, '/');
  const parts = normalized.split('/').filter((seg) => seg.length > 0);
  if (parts.length === 0) return null;
  for (const seg of parts) {
    if (seg === '.' || seg === '..' || /^[A-Za-z]:/.test(seg)) {
      return null;
    }
  }
  const rootResolved = path.resolve(rootDir);
  const target = path.resolve(rootResolved, ...parts);
  if (!target.startsWith(rootResolved + path.sep)) {
    return null;
  }
  return target;
}

function extractZipSafe(zipBuf, destDir, opts = {}) {
  const maxEntries = opts.maxEntries ?? DEFAULT_MAX_ZIP_ENTRIES;
  const maxUncompressedBytes = opts.maxUncompressedBytes ?? DEFAULT_MAX_UNCOMPRESSED_BYTES;
  fs.mkdirSync(destDir, { recursive: true });
  try {
    const zip = new AdmZip(zipBuf);
    const entries = zip.getEntries();
    let fileCount = 0;
    let totalBytes = 0;
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      fileCount += 1;
      if (fileCount > maxEntries) {
        throw new Error('更新包内文件数量超过安全上限，已取消更新');
      }
      const rawName = Buffer.isBuffer(entry.rawEntryName)
        ? entry.rawEntryName.toString('utf8')
        : entry.entryName;
      if (rawName !== entry.entryName && !safeJoinZipEntry(destDir, rawName)) {
        throw new Error('更新包内容路径异常，为保证安全已取消更新');
      }
      const target = safeJoinZipEntry(destDir, entry.entryName);
      if (!target) {
        throw new Error('更新包内容路径异常，为保证安全已取消更新');
      }
      const data = entry.getData();
      totalBytes += data.length;
      if (totalBytes > maxUncompressedBytes) {
        throw new Error('更新包解压后大小超过安全上限，已取消更新');
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
    }
    return { fileCount, totalBytes };
  } catch (err) {
    fs.rmSync(destDir, { recursive: true, force: true });
    throw err;
  }
}

function sanitizeSuiteUid(input) {
  const text = String(input || '').trim();
  if (!text) return 'unknown';
  if (/^\d{6,30}$/.test(text)) return text;
  for (const line of text.split(/\r?\n/)) {
    if (/UID/i.test(line)) {
      const m = line.match(/(\d{6,30})/);
      if (m) return m[1];
    }
  }
  return 'unknown';
}

function resolveSafeArchivePath(archivesDir, uidOrMeta, stamp, region = 'cn') {
  if (region !== 'cn' && region !== 'jp') throw new Error('无效的区服');
  const uid = sanitizeSuiteUid(uidOrMeta);
  const safeStamp = /^[0-9A-Za-z_-]+$/.test(String(stamp || '')) ? String(stamp) : '0';
  const rootResolved = path.resolve(archivesDir);
  const fileName = `${region}-${uid}-suite-${safeStamp}.bin`;
  const full = path.resolve(rootResolved, fileName);
  if (!full.startsWith(rootResolved + path.sep)) {
    throw new Error('存档写入路径异常');
  }
  return full;
}

async function readResponseBytesLimited(res, maxBytes) {
  const contentLen = Number(res.headers?.get?.('content-length') || 0);
  if (Number.isFinite(contentLen) && contentLen > maxBytes) {
    throw new Error('下载文件大小超过安全上限，已取消下载');
  }
  if (!res.body || typeof res.body.getReader !== 'function') {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) {
      throw new Error('下载文件大小超过安全上限，已取消下载');
    }
    return buf;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel errors
        }
        throw new Error('下载文件大小超过安全上限，已取消下载');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks, total);
}

module.exports = {
  MAX_OTA_DOWNLOAD_BYTES,
  MAX_SHELL_DOWNLOAD_BYTES,
  DEFAULT_MAX_ZIP_ENTRIES,
  DEFAULT_MAX_UNCOMPRESSED_BYTES,
  validateHttpUrl,
  isSameOrigin,
  compareSemver,
  validateOtaTarget,
  safeJoinZipEntry,
  extractZipSafe,
  sanitizeSuiteUid,
  resolveSafeArchivePath,
  readResponseBytesLimited,
};
