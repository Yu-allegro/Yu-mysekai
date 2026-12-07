import { describe, expect, it, vi } from 'vitest';
import {
  base64ToBytes,
  buildHarukiOriginalUrl,
  buildHarukiUploadUrl,
  bytesToBase64,
  HARUKI_CHUNK_SIZE,
  parseUidFromMeta,
  resolveSuiteUid,
  sha256Hex,
  sha256HexSync,
  uploadSuiteBytes,
  type ChunkPostRequest,
} from './harukiUpload';

describe('harukiUpload', () => {
  it('parses UID from suite-meta.txt and falls back cleanly', () => {
    const meta = '抓取时间: 2026-12-07 20:00:00\n文件大小: 1.50 MB\n游戏 UID: 1000000000000000001\n';
    expect(parseUidFromMeta(meta)).toBe('1000000000000000001');
    expect(resolveSuiteUid(meta, '111')).toBe('1000000000000000001');
    expect(resolveSuiteUid('无UID信息', ' 1000000000000000001 ')).toBe('1000000000000000001');
    expect(resolveSuiteUid('', 'abc')).toBeNull();
  });

  it('builds Haruki URLs cleanly', () => {
    expect(buildHarukiOriginalUrl('1000000000000000001')).toBe(
      'https://mkcn-prod-public-60001-1.dailygn.com/api/suite/user/1000000000000000001',
    );
    expect(buildHarukiUploadUrl('my code/1')).toBe(
      'https://toolbox-api-cdn.haruki.seiunx.com/api/ios/script/my%20code%2F1/upload',
    );
  });

  it('computes standard NIST SHA-256 vectors in both WebCrypto and pure-JS fallback', async () => {
    const empty = new Uint8Array(0);
    const abc = new TextEncoder().encode('abc');
    expect(sha256HexSync(empty)).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(sha256HexSync(abc)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(await sha256Hex(abc)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('round-trips >2MB buffers through base64 without stack overflow', () => {
    const size = 2 * 1024 * 1024 + 12345;
    const src = new Uint8Array(size);
    for (let i = 0; i < size; i++) src[i] = (i * 31) & 0xff;
    const b64 = bytesToBase64(src);
    const dst = base64ToBytes(b64);
    expect(dst.length).toBe(src.length);
    expect(dst[0]).toBe(src[0]);
    expect(dst[size - 1]).toBe(src[size - 1]);
  });

  it('splits >2MB payload into 1MB chunks with official iOS script headers', async () => {
    const totalSize = HARUKI_CHUNK_SIZE * 2 + 50000;
    const bytes = new Uint8Array(totalSize);
    for (let i = 0; i < totalSize; i++) bytes[i] = i & 0xff;

    const calls: ChunkPostRequest[] = [];
    const { result, nextState } = await uploadSuiteBytes({
      bytes,
      uid: '1000000000000000001',
      uploadCode: 'secret-code-123',
      uploadId: 'fixed-upload-id',
      postChunk: async (req) => {
        calls.push(req);
        return {
          status: 200,
          bodyText: '{"status":200,"message":"Successfully uploaded data."}',
          headers: {},
        };
      },
    });

    expect(result.status).toBe('uploaded');
    expect(result.chunks).toBe(3);
    expect(result.bytes).toBe(totalSize);
    expect(nextState?.uid).toBe('1000000000000000001');
    expect(calls).toHaveLength(3);
    expect(calls.map((c) => c.body.length)).toEqual([HARUKI_CHUNK_SIZE, HARUKI_CHUNK_SIZE, 50000]);
    for (let i = 0; i < 3; i++) {
      expect(calls[i].headers['X-Upload-Code']).toBe('secret-code-123');
      expect(calls[i].headers['X-Upload-Id']).toBe('fixed-upload-id');
      expect(calls[i].headers['X-Chunk-Index']).toBe(String(i));
      expect(calls[i].headers['X-Total-Chunks']).toBe('3');
      expect(calls[i].headers['X-Original-Url']).toBe(
        'https://mkcn-prod-public-60001-1.dailygn.com/api/suite/user/1000000000000000001',
      );
    }
  });

  it('skips upload when sha256 + uid match previous state unless force=true', async () => {
    const bytes = new Uint8Array(2048).fill(7);
    const sha256 = await sha256Hex(bytes);
    const postChunk = vi.fn(async () => ({
      status: 200,
      bodyText: '{"status":200}',
      headers: {},
    }));

    const skipped = await uploadSuiteBytes({
      bytes,
      uid: '1000000000000000001',
      uploadCode: 'code',
      prevState: { sha256, uid: '1000000000000000001', uploadedAt: '2026-12-07T00:00:00Z' },
      postChunk,
    });
    expect(skipped.result.status).toBe('skipped');
    expect(postChunk).not.toHaveBeenCalled();

    const forced = await uploadSuiteBytes({
      bytes,
      uid: '1000000000000000001',
      uploadCode: 'code',
      force: true,
      prevState: { sha256, uid: '1000000000000000001', uploadedAt: '2026-12-07T00:00:00Z' },
      postChunk,
    });
    expect(forced.result.status).toBe('uploaded');
    expect(postChunk).toHaveBeenCalledTimes(1);
  });

  it('interprets server skipped, 202 accepted, 401/403/413 errors, and retries 429 on final chunk', async () => {
    const bytes = new Uint8Array(1500).fill(9);

    const srvSkipped = await uploadSuiteBytes({
      bytes,
      uid: '123456',
      uploadCode: 'code',
      postChunk: async () => ({
        status: 200,
        bodyText: '{"status":200,"updatedData":{"upload_result":"skipped"}}',
        headers: {},
      }),
    });
    expect(srvSkipped.result.status).toBe('skipped');
    expect(srvSkipped.nextState).toBeDefined();

    const accepted = await uploadSuiteBytes({
      bytes,
      uid: '123456',
      uploadCode: 'code',
      postChunk: async () => ({ status: 202, bodyText: '', headers: {} }),
    });
    expect(accepted.result.status).toBe('accepted');

    for (const [status, regex] of [
      [401, /上传码无效/],
      [403, /无权上传/],
      [413, /413/],
    ] as const) {
      const errRes = await uploadSuiteBytes({
        bytes,
        uid: '123456',
        uploadCode: 'code',
        postChunk: async () => ({ status, bodyText: '{}', headers: {} }),
      });
      expect(errRes.result.status).toBe('error');
      expect(errRes.result.message).toMatch(regex);
    }

    let attempt = 0;
    const sleepCalls: number[] = [];
    const retried = await uploadSuiteBytes({
      bytes,
      uid: '123456',
      uploadCode: 'code',
      sleep: async (ms) => {
        sleepCalls.push(ms);
      },
      postChunk: async () => {
        attempt += 1;
        if (attempt === 1) {
          return {
            status: 429,
            bodyText: '',
            headers: { 'Retry-After': '2' } as Record<string, string>,
          };
        }
        return { status: 200, bodyText: '{"status":200}', headers: {} as Record<string, string> };
      },
    });
    expect(attempt).toBe(2);
    expect(sleepCalls).toEqual([2000]);
    expect(retried.result.status).toBe('uploaded');
  });
});
