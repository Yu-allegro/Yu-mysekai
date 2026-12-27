import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, platformAPI } from './platform';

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
