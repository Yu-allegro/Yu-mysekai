import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Filesystem } from '@capacitor/filesystem';
import { DEFAULT_CONFIG, platformAPI, loadSavedRegion, saveRegion } from './platform';

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: vi.fn(() => false) },
  CapacitorHttp: { get: vi.fn(), post: vi.fn() },
  registerPlugin: () => ({}),
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' }, Encoding: { UTF8: 'utf8' },
  Filesystem: { readFile: vi.fn(), writeFile: vi.fn() },
}));
vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn().mockResolvedValue({ value: null }), set: vi.fn() },
}));

function mockBrowserEnv(initialStorage: Record<string, string> = {}) {
  const store = new Map(Object.entries(initialStorage));
  const localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', localStorage);
  return { store };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
});

describe('platformAPI cache and Electron shell guards', () => {
  it('prefers valid localStorage cache over static /data/mysekai-state.json on Web', async () => {
    const cached = { updatedResources: { now: 1800000000000, userMysekaiMaterials: [{ mysekaiMaterialId: 1, quantity: 99 }] } };
    mockBrowserEnv({ mysekai_cached_state_v1: JSON.stringify(cached) });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const loaded = await platformAPI.loadCachedState();
    expect(loaded).toEqual(cached);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores corrupted primitive localStorage cache and falls back to valid static feed', async () => {
    const staticSave = { updatedResources: { now: 1700000000000 } };
    mockBrowserEnv({ mysekai_cached_state_v1: '123' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => staticSave }));
    expect(await platformAPI.loadCachedState()).toEqual(staticSave);
  });

  it('rejects invalid HTTP 200 payload returned by an older Electron shell', async () => {
    vi.stubGlobal('window', {
      mysekaiDesktop: {
        syncFromServer: vi.fn().mockResolvedValue({ ok: true, state: { error: 'invalid' } }),
      },
    });
    const res = await platformAPI.syncFromServer({ ...DEFAULT_CONFIG, serverUrl: 'http://127.0.0.1:9999' });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('缺少游戏数据');
    expect((res as { _shellClobbered?: boolean })._shellClobbered).toBe(true);
  });
});

const jpState = { updatedResources: { now: 1800000000000 } };
const cfg = {
  ...DEFAULT_CONFIG, serverUrl: 'https://example.org/base/',
  harukiUid: '111111', harukiUploadCode: 'cn-demo',
  jpHarukiUid: '222222', jpHarukiUploadCode: 'jp-demo', jpHarukiAutoUpload: true,
};
const jpHeaders = {
  'X-Original-Url': 'https://production-game-api.sekai.colorfulpalette.org/api/suite/user/222222',
  'X-Upload-Code': 'jp-demo',
};

function desktopWith(capabilities?: { jpSync?: boolean; jpHarukiUpload?: boolean }) {
  const desktop = {
    getInfo: async () => ({ capabilities }),
    syncFromServer: vi.fn().mockResolvedValue({ ok: true, state: jpState }),
    uploadSuiteToHaruki: vi.fn().mockResolvedValue({ status: 'uploaded' }),
    loadCachedState: vi.fn().mockResolvedValue(jpState),
    saveCachedState: vi.fn().mockResolvedValue({ ok: true }),
  };
  vi.stubGlobal('window', { mysekaiDesktop: desktop });
  return desktop;
}

it('blocks JP IPC on old Electron and uses only isolated local storage', async () => {
  const { store } = mockBrowserEnv({ mysekai_cached_state_v1: '{}' });
  const desktop = desktopWith();
  expect(await platformAPI.syncFromServer(cfg, 'jp')).toEqual({
    ok: false, error: '当前电脑客户端版本较旧，不支持日服数据同步，请先在「同步与更新」页下载安装新版桌面客户端',
  });
  expect(await platformAPI.uploadSuiteToHaruki(cfg, { region: 'jp' })).toEqual({
    status: 'error', message: '当前电脑客户端版本较旧，不支持日服存档上传，请先在「同步与更新」页下载安装新版桌面客户端',
  });
  expect(await platformAPI.loadCachedState('jp')).toBeNull();
  await platformAPI.saveCachedState(jpState, 'jp');
  expect(await platformAPI.loadCachedState('jp')).toEqual(jpState);
  expect(store.get('mysekai_cached_state_jp_v1')).toBe(JSON.stringify(jpState));
  expect(store.get('mysekai_cached_state_v1')).toBe('{}');
  expect(desktop.syncFromServer).not.toHaveBeenCalled();
  expect(desktop.uploadSuiteToHaruki).not.toHaveBeenCalled();
  expect(desktop.loadCachedState).not.toHaveBeenCalled();
  expect(desktop.saveCachedState).not.toHaveBeenCalled();
  expect((await platformAPI.syncFromServer(cfg)).ok).toBe(true);
  expect((await platformAPI.uploadSuiteToHaruki(cfg)).status).toBe('uploaded');
});

it('migrates legacy-Electron JP localStorage save into native storage after shell upgrade', async () => {
  const { store } = mockBrowserEnv();
  const legacyDesktop = desktopWith();
  await platformAPI.saveCachedState(jpState, 'jp');
  expect(store.get('mysekai_cached_state_jp_v1')).toBe(JSON.stringify(jpState));
  expect(legacyDesktop.saveCachedState).not.toHaveBeenCalled();

  const upgradedDesktop = desktopWith({ jpSync: true, jpHarukiUpload: true });
  upgradedDesktop.loadCachedState.mockResolvedValueOnce(null);
  expect(await platformAPI.loadCachedState('jp')).toEqual(jpState);
  expect(upgradedDesktop.saveCachedState).toHaveBeenCalledWith(jpState, 'jp');
  expect(store.has('mysekai_cached_state_jp_v1')).toBe(false);
});

it('forwards JP operations to capable Electron clients', async () => {
  const desktop = desktopWith({ jpSync: true, jpHarukiUpload: true });
  expect((await platformAPI.syncFromServer(cfg, 'jp')).ok).toBe(true);
  expect((await platformAPI.uploadSuiteToHaruki(cfg, { region: 'jp' })).status).toBe('uploaded');
  expect(await platformAPI.loadCachedState('jp')).toEqual(jpState);
  await platformAPI.saveCachedState(jpState, 'jp');
  expect(desktop.syncFromServer).toHaveBeenCalledWith(cfg, 'jp');
  expect(desktop.uploadSuiteToHaruki).toHaveBeenCalledWith(cfg, { region: 'jp' });
  expect(desktop.loadCachedState).toHaveBeenCalledWith('jp');
  expect(desktop.saveCachedState).toHaveBeenCalledWith(jpState, 'jp');
});

it('persists region and never reads the CN static fallback for JP on Web', async () => {
  mockBrowserEnv({ mysekai_active_region_v1: 'invalid', mysekai_cached_state_v1: '{}' });
  expect(loadSavedRegion()).toBe('cn');
  saveRegion('jp');
  expect(loadSavedRegion()).toBe('jp');
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  expect(await platformAPI.loadCachedState('jp')).toBeNull();
  expect(request).not.toHaveBeenCalled();
  await platformAPI.saveCachedState(jpState, 'jp');
  expect(await platformAPI.loadCachedState()).toEqual({});
  expect(await platformAPI.loadCachedState('jp')).toEqual(jpState);
  request.mockResolvedValueOnce(Response.json(jpState));
  const syncRes = await platformAPI.syncFromServer(cfg, 'jp');
  expect(syncRes.ok).toBe(true);
  expect(syncRes.harukiUpload).toBeUndefined();
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    'https://example.org/base/jp/mysekai-state.json',
  ]);
  expect((await platformAPI.uploadSuiteToHaruki(cfg, { region: 'jp' })).status).toBe('error');
});

it('uses JP cache, metadata, feed, bytes and headers on Capacitor', async () => {
  mockBrowserEnv();
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  await platformAPI.saveCachedState(jpState, 'jp');
  expect(Filesystem.writeFile).toHaveBeenCalledWith(expect.objectContaining({ path: 'mysekai-state-cache-jp.json' }));
  vi.mocked(Filesystem.readFile).mockResolvedValue({ data: JSON.stringify(jpState) });
  expect(await platformAPI.loadCachedState('jp')).toEqual(jpState);
  expect(Filesystem.readFile).toHaveBeenCalledWith(expect.objectContaining({ path: 'mysekai-state-cache-jp.json' }));
  const ok = { status: 200, headers: {}, url: '' };
  vi.mocked(CapacitorHttp.get).mockResolvedValueOnce({ ...ok, data: '' })
    .mockResolvedValueOnce({ ...ok, data: jpState })
    .mockResolvedValueOnce({ ...ok, data: btoa('a'.repeat(1500)) });
  vi.mocked(CapacitorHttp.post).mockResolvedValue({ ...ok, data: {} });
  expect((await platformAPI.syncFromServer(cfg, 'jp')).harukiUpload?.status).toBe('uploaded');
  expect(vi.mocked(CapacitorHttp.get).mock.calls.map(([req]) => req.url)).toEqual([
    'https://example.org/base/jp/suite-meta.txt',
    'https://example.org/base/jp/mysekai-state.json',
    'https://example.org/base/jp/suite-latest.bin',
  ]);
  expect(vi.mocked(CapacitorHttp.post).mock.calls[0][0].headers).toMatchObject(jpHeaders);
});

it('checks each Electron capability independently', async () => {
  const syncOnly = desktopWith({ jpSync: true });
  expect((await platformAPI.uploadSuiteToHaruki(cfg, { region: 'jp' })).status).toBe('error');
  expect(syncOnly.uploadSuiteToHaruki).not.toHaveBeenCalled();
  const uploadOnly = desktopWith({ jpHarukiUpload: true });
  expect((await platformAPI.syncFromServer(cfg, 'jp')).ok).toBe(false);
  expect(uploadOnly.syncFromServer).not.toHaveBeenCalled();
});

it('never uses CN credentials for a manual JP upload on Capacitor', async () => {
  mockBrowserEnv();
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  const ok = { status: 200, headers: {}, url: '' };
  vi.mocked(CapacitorHttp.get)
    .mockResolvedValueOnce({ ...ok, data: '' })
    .mockResolvedValueOnce({ ...ok, data: btoa('a'.repeat(1500)) });
  vi.mocked(CapacitorHttp.post).mockResolvedValue({ ...ok, data: {} });
  const missing = await platformAPI.uploadSuiteToHaruki({ ...cfg, jpHarukiUploadCode: '' }, { region: 'jp' });
  expect(missing.status).toBe('error');
  expect(CapacitorHttp.get).not.toHaveBeenCalled();
  expect((await platformAPI.uploadSuiteToHaruki(cfg, { region: 'jp' })).status).toBe('uploaded');
  expect(vi.mocked(CapacitorHttp.get).mock.calls.map(([req]) => req.url)).toEqual([
    'https://example.org/base/jp/suite-meta.txt',
    'https://example.org/base/jp/suite-latest.bin',
  ]);
  expect(vi.mocked(CapacitorHttp.post).mock.calls[0][0].headers).toMatchObject(jpHeaders);
});
