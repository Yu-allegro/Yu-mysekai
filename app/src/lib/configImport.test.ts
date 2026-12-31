import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './platform';
import { mergeImportedConfig, decodeConfigToken, encodeConfigToken, parseServerJsonObject } from './configImport';

describe('configImport', () => {
  it('extracts only assets_http from server.json and ignores SSH credentials', () => {
    const parsed = parseServerJsonObject({
      host: '192.0.2.10',
      user: 'root',
      password: 'ssh-root-password-must-not-be-used',
      host_key_sha256: 'abc123',
      assets_http: {
        base: 'http://192.0.2.10:8000/',
        user: 'pjsk',
        password: 'http-web-auth-password',
      },
    });
    expect(parsed.serverUrl).toBe('http://192.0.2.10:8000');
    expect(parsed.username).toBe('pjsk');
    expect(parsed.password).toBe('http-web-auth-password');
  });

  it('rejects server.json lacking assets_http instead of falling back to SSH password', () => {
    expect(() =>
      parseServerJsonObject({
        host: '192.0.2.10',
        user: 'root',
        password: 'ssh-password',
        host_key_sha256: 'abc123',
      }),
    ).toThrow(/未包含网页同步连接信息/);
  });

  it('round-trips portable config tokens cleanly', () => {
    const token = encodeConfigToken({
      serverUrl: 'http://192.0.2.10:8000',
      username: 'pjsk',
      password: 'p@ss!#中文123',
      updateManifestUrl: '',
      harukiUid: '1000000000000000001',
      harukiAutoUpload: true,
      harukiUploadCode: 'upload-code-xyz',
    });
    expect(token.startsWith('mysekai-cfg:')).toBe(true);
    const decoded = decodeConfigToken(token);
    expect(decoded.serverUrl).toBe('http://192.0.2.10:8000');
    expect(decoded.username).toBe('pjsk');
    expect(decoded.password).toBe('p@ss!#中文123');
    expect(decoded.harukiUid).toBe('1000000000000000001');
    expect(decoded.harukiAutoUpload).toBe(true);
    expect(decoded.harukiUploadCode).toBe('upload-code-xyz');
  });

  it('tolerates line breaks and spaces wrapped inside copied config tokens', () => {
    const token = encodeConfigToken({
      serverUrl: 'http://192.0.2.10:8000',
      username: 'pjsk',
      password: 'wrapped-password',
      updateManifestUrl: '',
    });
    const wrapped = token.slice(0, 24) + '\r\n  ' + token.slice(24, 48) + '\n\t' + token.slice(48);
    const decoded = decodeConfigToken(wrapped);
    expect(decoded.serverUrl).toBe('http://192.0.2.10:8000');
    expect(decoded.username).toBe('pjsk');
    expect(decoded.password).toBe('wrapped-password');
  });
});

it('round trips JP credentials and preserves them when importing a legacy CN token', () => {
  const jp = { jpHarukiUid: '222', jpHarukiUploadCode: 'jp-demo', jpHarukiAutoUpload: false };
  const cfg = { ...DEFAULT_CONFIG, serverUrl: 'https://example.org', harukiUid: '111', ...jp };
  expect(decodeConfigToken(encodeConfigToken(cfg))).toMatchObject({ ...jp, harukiUid: '111' });
  expect(parseServerJsonObject(cfg)).toMatchObject(jp);
  const old = decodeConfigToken('mysekai-cfg:' + btoa('{"username":"old","harukiUid":"333"}'));
  expect(old).toEqual({ username: 'old', harukiUid: '333' });
  expect(mergeImportedConfig(cfg, old)).toMatchObject({ ...jp, harukiUid: '333' });
});
