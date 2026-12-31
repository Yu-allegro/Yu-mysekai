import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function httpGetRaw(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: rawPath, method: 'GET' },
      (res) => {
        const chunks = [];
        res.on('data', (d) => chunks.push(d));
        res.on('end', () => {
          resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

test('serve-public.js blocks repo-root secrets/files and survives malformed URI percent-encoding', async () => {
  const server = require('../serve-public.js');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();

  try {
    // 1. Sensitive repo-root files MUST NOT be exposed (must return 404, never 200)
    const blockedPaths = [
      '/package.json',
      '/server.json',
      '/.git/config',
      '/scripts/verify.mjs',
      '/mitm-ca/ca.pem',
      '/HANDOVER.md',
      '/../package.json',
      '/public/../package.json',
      '/data/other-secret.json',
      '/app/package.json',
    ];
    for (const p of blockedPaths) {
      const res = await httpGetRaw(port, p);
      assert.equal(
        res.status,
        404,
        `Expected 404 for sensitive path ${p}, got ${res.status}`,
      );
    }

    // 2. Malformed percent-encoding MUST return 400 without crashing the server
    for (const badUri of ['/%E0%A4%A', '/%ZZ', '/%2']) {
      const res = await httpGetRaw(port, badUri);
      assert.equal(res.status, 400, `Expected 400 for malformed URI ${badUri}, got ${res.status}`);
    }

    // 3. Server must remain alive and still serve allowed paths
    const hasDistIndex = fs.existsSync(path.join(rootDir, 'app', 'dist', 'index.html'));
    const rootRes = await httpGetRaw(port, '/');
    assert.equal(
      rootRes.status,
      hasDistIndex ? 200 : 404,
      'Root / should serve app/dist/index.html when built (or 404 before build)',
    );
    const favRes = await httpGetRaw(port, '/favicon.ico');
    assert.equal(favRes.status, 204, '/favicon.ico should return 204');
    const pubRes = await httpGetRaw(port, '/public/master/versions.json');
    assert.equal(pubRes.status, 200, '/public/master/versions.json should be allowed');
  } finally {
    server.close();
  }
});

test('Electron security helpers enforce mandatory 64-hex SHA-256, strict semver, no downgrade, Zip-Slip, zip-bomb & UID/origin guards', () => {
  const sec = require('../app/electron/security.cjs');
  const AdmZip = require('../app/node_modules/adm-zip');

  // 1. Origin comparison must block prefix-confusion, cross-port, scheme-downgrade & userinfo tricks
  assert.equal(sec.isSameOrigin('https://a.example.com/x', 'https://a.example.com'), true);
  assert.equal(sec.isSameOrigin('https://a.example.com.attacker.tld/x', 'https://a.example.com'), false);
  assert.equal(sec.isSameOrigin('http://a.example.com/x', 'https://a.example.com'), false);
  assert.equal(sec.isSameOrigin('http://a.example.com:9000/x', 'http://a.example.com:8000'), false);
  assert.equal(sec.isSameOrigin('http://203.0.113.10:8000@attacker.tld/x', 'http://203.0.113.10:8000'), false);
  assert.equal(sec.isSameOrigin('file:///etc/passwd', 'http://203.0.113.10:8000'), false);

  // 2. Mandatory 64-hex SHA-256, strict semver, and no downgrade
  const goodSha = crypto.createHash('sha256').update('hello').digest('hex');
  assert.throws(
    () =>
      sec.validateOtaTarget({
        version: '1.0.18',
        currentVersion: '1.0.17',
        url: 'web.zip',
        manifestUrl: 'https://a.example.com/manifest.json',
        sha256: '',
      }),
    /校验/,
  );
  assert.throws(
    () =>
      sec.validateOtaTarget({
        version: '1.0.16',
        currentVersion: '1.0.17',
        url: 'web.zip',
        manifestUrl: 'https://a.example.com/manifest.json',
        sha256: goodSha,
      }),
    /降级|版本/,
  );
  assert.throws(
    () =>
      sec.validateOtaTarget({
        version: '1.0.17',
        currentVersion: '1.0.17',
        url: 'web.zip',
        manifestUrl: 'https://a.example.com/manifest.json',
        sha256: goodSha,
      }),
    /降级|版本|相同/,
  );
  assert.throws(
    () =>
      sec.validateOtaTarget({
        version: '\\..\\..\\Startup\\evil',
        currentVersion: '1.0.17',
        url: 'web.zip',
        manifestUrl: 'https://a.example.com/manifest.json',
        sha256: goodSha,
      }),
    /版本/,
  );
  assert.throws(
    () =>
      sec.validateOtaTarget({
        version: '1.0.18',
        currentVersion: '1.0.17',
        url: 'file:///etc/passwd',
        manifestUrl: 'https://a.example.com/manifest.json',
        sha256: goodSha,
      }),
  );

  // 3. Zip-Slip & literal '%' handling & zip-bomb caps
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mysekai-ota-sec-'));
  try {
    // safeJoinZipEntry must NOT decodeURIComponent (literal '%' stays literal, traversal blocked)
    const pctPath = sec.safeJoinZipEntry(tmpDir, 'assets/file%20name%zz.txt');
    assert.ok(pctPath && pctPath.endsWith('file%20name%zz.txt'));
    for (const evil of [
      '../evil.txt',
      '..\\evil.txt',
      'a/../../evil.txt',
      'a/../b.txt',
      'sub/C:evil.txt',
      '/etc/passwd',
      'C:\\Windows\\evil.exe',
      'a\0b.txt',
    ]) {
      assert.equal(sec.safeJoinZipEntry(tmpDir, evil), null, `Should block zip entry ${evil}`);
    }

    // Zip-Slip archive must fail cleanly (patch raw zip entry name to bypass adm-zip addFile normalization)
    const slipZip = new AdmZip();
    slipZip.addFile('aa/escape.txt', Buffer.from('pwn'));
    const rawSlipBuf = Buffer.from(
      slipZip.toBuffer().toString('latin1').replaceAll('aa/escape.txt', '../escape.txt'),
      'latin1',
    );
    assert.throws(() => sec.extractZipSafe(rawSlipBuf, path.join(tmpDir, 'slip')));

    // Zip-bomb entry count cap
    const manyZip = new AdmZip();
    for (let i = 0; i < 12; i++) manyZip.addFile(`f${i}.txt`, Buffer.from('x'));
    assert.throws(
      () => sec.extractZipSafe(manyZip.toBuffer(), path.join(tmpDir, 'many'), { maxEntries: 10 }),
      /数量|上限/,
    );

    // Zip-bomb uncompressed byte cap
    const bigZip = new AdmZip();
    bigZip.addFile('big.bin', Buffer.alloc(4096, 0x41));
    assert.throws(
      () =>
        sec.extractZipSafe(bigZip.toBuffer(), path.join(tmpDir, 'big'), {
          maxUncompressedBytes: 1024,
        }),
      /大小|上限/,
    );

    // 4. UID sanitization & archive path containment
    assert.equal(sec.sanitizeSuiteUid('UID: \\..\\..\\pwn'), 'unknown');
    assert.equal(sec.sanitizeSuiteUid('游戏 UID: 1000000000000000001\n'), '1000000000000000001');
    const archPath = sec.resolveSafeArchivePath(tmpDir, '\\..\\..\\pwn', '20261225-000000');
    assert.ok(archPath.startsWith(path.resolve(tmpDir) + path.sep));
    assert.ok(path.basename(archPath).startsWith('cn-unknown-suite-'));
    const jpPath = sec.resolveSafeArchivePath(tmpDir, '123456789', '20261225-000000', 'jp');
    assert.equal(path.basename(jpPath), 'jp-123456789-suite-20261225-000000.bin');
    assert.throws(() => sec.resolveSafeArchivePath(tmpDir, '123', 'stamp', '../jp'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Electron main.cjs hardens BrowserWindow navigation/popup and passes Basic Auth to suite endpoints', () => {
  const mainSrc = fs.readFileSync(path.join(rootDir, 'app', 'electron', 'main.cjs'), 'utf8');
  assert.match(mainSrc, /setWindowOpenHandler/, 'main.cjs should deny window.open popups');
  assert.match(mainSrc, /will-navigate/, 'main.cjs should restrict webContents navigation');
  assert.match(mainSrc, /Content-Security-Policy/, 'main.cjs should set CSP header on app:// responses');
  assert.doesNotMatch(
    mainSrc,
    /manifestUrl\.startsWith\(serverBase\)|bundleUrl\.startsWith\(serverBase\)|exeUrl\.startsWith\(serverBase\)/,
    'main.cjs must use origin comparison instead of startsWith',
  );
  // Check both suite-meta.txt and suite-latest.bin receive headers
  assert.doesNotMatch(
    mainSrc,
    /fetch\(`\$\{base\}\/suite-(?:meta\.txt|latest\.bin)`,\s*\{\s*signal:/,
    'main.cjs must pass Basic Auth headers when fetching suite-meta.txt and suite-latest.bin',
  );
});

test('Electron harukiUpload.cjs emits +08:00 uploadedAt and rejects CRLF in uploadCode', async () => {
  const { uploadSuiteToHaruki } = require('../app/electron/harukiUpload.cjs');
  const bytes = Buffer.alloc(1500, 0x22);
  let called = false;
  const bad = await uploadSuiteToHaruki({
    bytes,
    uid: '1000000000000000001',
    uploadCode: 'bad\r\nX-Injected: 1',
    postChunk: async () => {
      called = true;
      return { status: 200, bodyText: '{}', retryAfter: '' };
    },
  });
  assert.equal(bad.status, 'error');
  assert.equal(called, false);

  const ok = await uploadSuiteToHaruki({
    bytes,
    uid: '1000000000000000001',
    uploadCode: 'valid-code',
    postChunk: async () => ({ status: 200, bodyText: '{"status":200}', retryAfter: '' }),
  });
  assert.equal(ok.status, 'uploaded');
  assert.match(ok.uploadedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/);
});

test('dl_icons.js blocks path traversal in iconAssetbundleName before fetching or writing', async () => {
  const { downloadMissingIcons } = require('../dl_icons.js');
  const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mysekai-icons-sec-'));
  const outDir = path.join(baseTmp, 'nested', 'icons');
  fs.mkdirSync(outDir, { recursive: true });

  const pngPayload = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(128, 0x33),
  ]);
  const origFetch = global.fetch;
  const fetchedUrls = [];
  global.fetch = async (url) => {
    fetchedUrls.push(String(url));
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => pngPayload,
    };
  };

  try {
    const res = await downloadMissingIcons(
      {
        mysekaiMaterials: [
          { id: 1, iconAssetbundleName: '../../escaped_icon' },
          { id: 2, iconAssetbundleName: '..\\..\\escaped_win' },
          { id: 3, iconAssetbundleName: 'sub/dir' },
          { id: 4, iconAssetbundleName: 'item_wood_1' },
        ],
      },
      { outDir, force: true },
    );

    assert.equal(res.downloaded, 1);
    assert.equal(res.failed, 3);
    assert.equal(fs.existsSync(path.join(outDir, 'item_wood_1.png')), true);
    assert.equal(fs.existsSync(path.join(baseTmp, 'escaped_icon.png')), false);
    assert.equal(fs.existsSync(path.join(baseTmp, 'escaped_win.png')), false);
    assert.equal(
      fetchedUrls.every((u) => u.endsWith('/item_wood_1.png')),
      true,
      `Must never fetch invalid icon names, got: ${fetchedUrls.join(', ')}`,
    );
  } finally {
    global.fetch = origFetch;
    fs.rmSync(baseTmp, { recursive: true, force: true });
  }
});

test('Android manifest & MysekaiNativePlugin enforce allowBackup=false, mandatory 64-hex SHA-256, zip caps, and prev->active rollback', () => {
  const manifestXml = fs.readFileSync(
    path.join(rootDir, 'app', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
    'utf8',
  );
  assert.match(manifestXml, /android:allowBackup="false"/);

  const javaSrc = fs.readFileSync(
    path.join(
      rootDir,
      'app',
      'android',
      'app',
      'src',
      'main',
      'java',
      'com',
      'pjsk',
      'cnmysekai',
      'tool',
      'MysekaiNativePlugin.java',
    ),
    'utf8',
  );
  // Must require 64-hex SHA-256 (not skip when empty)
  assert.match(javaSrc, /\[0-9a-fA-F\]\{64\}/, 'Java plugin must enforce 64-hex SHA-256');
  assert.doesNotMatch(
    javaSrc,
    /if\s*\(\s*expectedSha\s*!=\s*null\s*&&\s*!expectedSha\.isEmpty\(\)\s*&&/,
    'Java plugin must not skip SHA-256 verification when expectedSha is empty',
  );
  // Must restore prev -> active in catch block
  assert.match(javaSrc, /prev\.renameTo\(active\)/, 'Java plugin must roll back prev -> active on failure');
  // Must enforce zip size / entry caps
  assert.match(javaSrc, /MAX_ZIP_ENTRIES|MAX_UNCOMPRESSED_BYTES|MAX_OTA_BYTES/);
});
