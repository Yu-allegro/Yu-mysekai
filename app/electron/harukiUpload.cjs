const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_HARUKI_ENDPOINT = 'https://toolbox-api-cdn.haruki.seiunx.com';
const HARUKI_SCRIPT_VERSION = '1.1.2';
const HARUKI_CHUNK_SIZE = 1024 * 1024;

function parseUidFromMeta(metaText) {
  if (!metaText) return null;
  for (const line of String(metaText).split(/\r?\n/)) {
    if (/uid/i.test(line)) {
      const m = line.match(/(\d{6,})/);
      if (m) return m[1];
    }
  }
  return null;
}

function resolveSuiteUid(metaText, fallbackUid) {
  const fromMeta = parseUidFromMeta(metaText);
  if (fromMeta) return fromMeta;
  const trimmed = String(fallbackUid || '').trim();
  return /^\d+$/.test(trimmed) ? trimmed : null;
}

function buildHarukiOriginalUrl(uid, region = 'cn') {
  if (region === 'jp') return `https://production-game-api.sekai.colorfulpalette.org/api/suite/user/${uid}`;
  return `https://mkcn-prod-public-60001-1.dailygn.com/api/suite/user/${uid}`;
}

function buildHarukiUploadUrl(uploadCode, endpoint = DEFAULT_HARUKI_ENDPOINT) {
  const base = String(endpoint || DEFAULT_HARUKI_ENDPOINT)
    .trim()
    .replace(/\/+$/, '');
  return `${base}/api/ios/script/${encodeURIComponent(String(uploadCode).trim())}/upload`;
}

function extractApiMessage(bodyText) {
  if (!bodyText) return '';
  try {
    const parsed = JSON.parse(bodyText);
    return typeof parsed.message === 'string' ? parsed.message : '';
  } catch {
    return '';
  }
}

function interpretHarukiResponse(status, bodyText, isFinalChunk, region = 'cn') {
  if (!isFinalChunk && status === 200) {
    return { ok: true, status: 'uploaded', message: '分片已接收' };
  }
  if (isFinalChunk && status === 200) {
    try {
      const parsed = JSON.parse(bodyText);
      if (parsed?.updatedData?.upload_result === 'skipped') {
        return {
          ok: true,
          status: 'skipped',
          message: 'Haruki 工具箱判定数据无变化，无需重复上传',
        };
      }
    } catch {
      // ignore non-JSON 200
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

function readUploadState(stateFile) {
  if (!stateFile) return null;
  try {
    if (!fs.existsSync(stateFile)) return null;
    const raw = JSON.parse(fs.readFileSync(stateFile, 'utf-8'));
    if (raw && typeof raw.sha256 === 'string' && typeof raw.uid === 'string') {
      return raw;
    }
  } catch {
    // ignore corrupt state
  }
  return null;
}

function writeUploadState(stateFile, state) {
  if (!stateFile) return;
  try {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // ignore state persistence error
  }
}

async function defaultPostChunk({ url, headers, body }) {
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body,
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });
  const bodyText = await res.text();
  return {
    status: res.status,
    bodyText,
    retryAfter: res.headers.get('retry-after') || '',
  };
}

function toBeijingIsoString(date = new Date()) {
  const bjt = new Date(date.getTime() + 8 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${bjt.getUTCFullYear()}-${pad(bjt.getUTCMonth() + 1)}-${pad(bjt.getUTCDate())}T${pad(bjt.getUTCHours())}:${pad(bjt.getUTCMinutes())}:${pad(bjt.getUTCSeconds())}+08:00`;
}

async function uploadSuiteToHaruki({
  region = 'cn',
  bytes,
  uid,
  uploadCode,
  force = false,
  endpoint = DEFAULT_HARUKI_ENDPOINT,
  stateFile,
  postChunk = defaultPostChunk,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  uploadId = crypto.randomUUID(),
}) {
  const code = String(uploadCode || '').trim();
  if (!code) {
    return { status: 'error', message: '请先填写 Haruki 上传码' };
  }
  if (/[\r\n\x00-\x1f]/.test(code)) {
    return { status: 'error', message: 'Haruki 上传码包含非法换行或控制字符，请重新复制' };
  }
  const cleanUid = String(uid || '').trim();
  if (!/^\d+$/.test(cleanUid)) {
    return {
      status: 'error',
      message: `未能自动识别${region === 'jp' ? '日服' : '国服'}游戏 ID，请先同步一次数据，或在下方填写你的${region === 'jp' ? '日服' : '国服'}数字 ID`,
    };
  }
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes || []);
  if (buf.length < 1000) {
    return { status: 'error', message: '获取到的游戏存档不完整，暂时无法上传，请重新进入游戏后再试' };
  }

  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  if (!force) {
    const prev = readUploadState(stateFile);
    if (prev && prev.sha256 === sha256 && prev.uid === cleanUid) {
      return {
        status: 'skipped',
        message: '当前存档与上次上传内容一致，无需重复上传',
        uid: cleanUid,
        bytes: buf.length,
        sha256,
      };
    }
  }

  const url = buildHarukiUploadUrl(code, endpoint);
  const originalUrl = buildHarukiOriginalUrl(cleanUid, region);
  const totalChunks = Math.ceil(buf.length / HARUKI_CHUNK_SIZE);

  for (let index = 0; index < totalChunks; index++) {
    const start = index * HARUKI_CHUNK_SIZE;
    const end = Math.min(start + HARUKI_CHUNK_SIZE, buf.length);
    const chunk = buf.subarray(start, end);
    const isFinal = index + 1 === totalChunks;
    const headers = {
      'Content-Type': 'application/octet-stream',
      'X-Script-Version': HARUKI_SCRIPT_VERSION,
      'X-Original-Url': originalUrl,
      'X-Upload-Id': uploadId,
      'X-Chunk-Index': String(index),
      'X-Total-Chunks': String(totalChunks),
      'X-Upload-Code': code,
    };

    let resp;
    let retries = 0;
    while (true) {
      try {
        resp = await postChunk({ url, headers, body: chunk });
      } catch (err) {
        return {
          status: 'error',
          message: `连接 Haruki 工具箱失败：${err instanceof Error ? err.message : String(err)}`,
          uid: cleanUid,
          bytes: buf.length,
          sha256,
          chunks: totalChunks,
        };
      }
      if (isFinal && resp.status === 429 && retries < 3) {
        const delay = Number(String(resp.retryAfter || '').trim());
        if (Number.isInteger(delay) && delay >= 1 && delay <= 3) {
          retries += 1;
          await sleep(delay * 1000);
          continue;
        }
      }
      break;
    }

    const interpreted = interpretHarukiResponse(resp.status, resp.bodyText, isFinal, region);
    if (!interpreted.ok) {
      return {
        status: 'error',
        message: interpreted.message,
        uid: cleanUid,
        bytes: buf.length,
        sha256,
        chunks: totalChunks,
      };
    }

    if (isFinal) {
      const uploadedAt = toBeijingIsoString();
      writeUploadState(stateFile, { sha256, uid: cleanUid, uploadedAt });
      return {
        status: interpreted.status,
        message: interpreted.message,
        uid: cleanUid,
        bytes: buf.length,
        sha256,
        chunks: totalChunks,
        uploadedAt,
      };
    }
  }

  return { status: 'error', message: '上传流程异常结束' };
}

module.exports = {
  DEFAULT_HARUKI_ENDPOINT,
  HARUKI_SCRIPT_VERSION,
  HARUKI_CHUNK_SIZE,
  parseUidFromMeta,
  resolveSuiteUid,
  buildHarukiOriginalUrl,
  buildHarukiUploadUrl,
  interpretHarukiResponse,
  uploadSuiteToHaruki,
};
