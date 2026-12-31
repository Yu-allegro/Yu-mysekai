import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { uploadSuiteToHaruki, HARUKI_CHUNK_SIZE } = require('./harukiUpload.cjs');

test('electron harukiUpload uploads multi-chunk binary faithfully and deduplicates by SHA-256', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'haruki-upload-test-'));
  const stateFile = path.join(tmpDir, 'haruki-upload-state.json');

  const payloadSize = HARUKI_CHUNK_SIZE + 4096;
  const payload = Buffer.alloc(payloadSize);
  for (let i = 0; i < payloadSize; i++) {
    payload[i] = (i * 17) & 0xff;
  }

  const receivedChunks = new Map();
  let requestCount = 0;
  let force429Once = true;

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (d) => chunks.push(d));
    req.on('end', () => {
      requestCount += 1;
      assert.equal(req.url, '/api/ios/script/my-code/upload');
      assert.equal(req.headers['x-upload-code'], 'my-code');
      assert.equal(
        req.headers['x-original-url'],
        'https://mkcn-prod-public-60001-1.dailygn.com/api/suite/user/1000000000000000001',
      );
      const idx = Number(req.headers['x-chunk-index']);
      const total = Number(req.headers['x-total-chunks']);
      assert.equal(total, 2);
      receivedChunks.set(idx, Buffer.concat(chunks));

      if (idx === 1 && force429Once) {
        force429Once = false;
        res.writeHead(429, { 'Retry-After': '1' });
        res.end('');
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 200, message: 'Successfully uploaded data.' }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const endpoint = `http://127.0.0.1:${port}`;

  try {
    const sleepCalls = [];
    const res1 = await uploadSuiteToHaruki({
      bytes: payload,
      uid: '1000000000000000001',
      uploadCode: 'my-code',
      endpoint,
      stateFile,
      sleep: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    assert.equal(res1.status, 'uploaded');
    assert.equal(res1.chunks, 2);
    assert.deepEqual(sleepCalls, [1000]);
    assert.equal(requestCount, 3);
    const reassembled = Buffer.concat([receivedChunks.get(0), receivedChunks.get(1)]);
    assert.equal(Buffer.compare(reassembled, payload), 0);

    // Second call with identical payload and force=false should skip locally
    const res2 = await uploadSuiteToHaruki({
      bytes: payload,
      uid: '1000000000000000001',
      uploadCode: 'my-code',
      endpoint,
      stateFile,
      force: false,
    });
    assert.equal(res2.status, 'skipped');
    assert.equal(requestCount, 3);

    // Forced call should upload again
    const res3 = await uploadSuiteToHaruki({
      bytes: payload,
      uid: '1000000000000000001',
      uploadCode: 'my-code',
      endpoint,
      stateFile,
      force: true,
    });
    assert.equal(res3.status, 'uploaded');
    assert.equal(requestCount, 5);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('JP uses its own origin and dedup file even for identical bytes and UID', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'haruki-regions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const origins = [];
  const upload = (region) => uploadSuiteToHaruki({
    region, bytes: Buffer.alloc(1500), uid: '123456789', uploadCode: 'demo',
    stateFile: path.join(dir, region === 'jp' ? 'haruki-upload-state-jp.json' : 'haruki-upload-state.json'),
    postChunk: async ({ headers }) => {
      origins.push(headers['X-Original-Url']);
      return { status: 200, bodyText: '{}' };
    },
  });
  assert.equal((await upload('cn')).status, 'uploaded');
  assert.equal((await upload('jp')).status, 'uploaded');
  assert.equal((await upload('jp')).status, 'skipped');
  assert.deepEqual(origins, [
    'https://mkcn-prod-public-60001-1.dailygn.com/api/suite/user/123456789',
    'https://production-game-api.sekai.colorfulpalette.org/api/suite/user/123456789',
  ]);
});
