import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { applyMd3Theme, type ThemeMode } from '../theme/md3';
import { findThemeSeed } from '../theme/seeds';
import {
  assetUrl,
  DEFAULT_CONFIG,
  platformAPI,
} from '../lib/platform';
import { computeProgressSnapshot, type ProgressSnapshot } from '../lib/progress';
import { toBeijingIsoString } from '../lib/timeFormat';
import type {
  AppConfig,
  AppRuntimeInfo,
  CatalogData,
  HarvestSiteId,
  MasterData,
  MasterVersions,
  MySekaiState,
  SyncResult,
} from '../types/mysekai';

export type NavTab = 'map' | 'talks' | 'fixtures' | 'sync';

interface ThemePrefs {
  seedId: string;
  mode: ThemeMode;
}

const LS_THEME_KEY = 'mysekai_theme_prefs_v1';
const LS_ONBOARDING_KEY = 'mysekai_onboarding_done_v1';
const LS_GATE_AUTO = 'mysekai_gate_auto_v1';

const IMPORT_RESOURCE_ARRAY_KEYS = [
  'userMysekaiBlueprints',
  'userMysekaiFixtures',
  'userMysekaiSiteHousingLayouts',
  'userMysekaiCharacterTalks',
  'userMysekaiMaterials',
  'userMysekaiGates',
  'userMysekaiGateCharacters',
] as const;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function useHarvestSelection() {
  const [automatic, setAutomatic] = useState(() => {
    try { return localStorage.getItem(LS_GATE_AUTO) !== 'off'; }
    catch { return true; }
  });
  // Absent site key follows the preference. An empty array is an explicit manual clear for that site.
  const [manualBySite, setManualBySite] = useState<Partial<Record<HarvestSiteId, string[]>>>({});
  const setAuto = useCallback((enabled: boolean) => {
    setAutomatic(enabled);
    setManualBySite({});
    try { localStorage.setItem(LS_GATE_AUTO, enabled ? 'on' : 'off'); }
    catch { /* Storage may be unavailable in a private session. */ }
  }, []);
  const setSiteManual = useCallback((site: HarvestSiteId, keys: string[] | null) => {
    setManualBySite((prev) => {
      if (keys === null) {
        if (!(site in prev)) return prev;
        const next = { ...prev };
        delete next[site];
        return next;
      }
      return { ...prev, [site]: keys };
    });
  }, []);
  const clearAllManual = useCallback(() => {
    setManualBySite((prev) => (Object.keys(prev).length === 0 ? prev : {}));
  }, []);
  return useMemo(
    () => ({ automatic, manualBySite, setAuto, setSiteManual, clearAllManual }),
    [automatic, manualBySite, setAuto, setSiteManual, clearAllManual],
  );
}

function loadInitialTheme(): ThemePrefs {
  try {
    const raw = localStorage.getItem(LS_THEME_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThemePrefs>;
      return {
        seedId: parsed.seedId || 'mysekai_mint',
        mode: parsed.mode || 'light',
      };
    }
  } catch {
    // ignore
  }
  return { seedId: 'mysekai_mint', mode: 'light' };
}

interface AppContextValue {
  harvest: ReturnType<typeof useHarvestSelection>;
  openGatePlan: () => void;
  showGatePlan: boolean;
  navTab: NavTab;
  setNavTab: (tab: NavTab) => void;
  talksFilterChar: string | null;
  setTalksFilterChar: (charName: string | null) => void;
  openTalksForCharacter: (charName: string) => void;

  master: MasterData | null;
  masterVersions: MasterVersions | null;
  catalog: CatalogData | null;
  mysekai: MySekaiState | null;
  progress: ProgressSnapshot | null;
  loading: boolean;
  loadError: string | null;

  config: AppConfig;
  saveConfig: (next: AppConfig) => Promise<void>;
  runtimeInfo: AppRuntimeInfo | null;
  refreshRuntimeInfo: () => Promise<void>;

  syncing: boolean;
  lastSyncResult: SyncResult | null;
  triggerSync: (overrideCfg?: AppConfig) => Promise<SyncResult>;
  importJsonState: (parsed: Record<string, unknown>, persist: boolean) => void;

  seedId: string;
  themeMode: ThemeMode;
  effectiveTheme: 'light' | 'dark';
  setThemeSeed: (seedId: string) => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleLightDark: () => void;

  onboardingOpen: boolean;
  openOnboarding: () => void;
  closeOnboarding: (markDone?: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [navTab, navigate] = useState<NavTab>('map');
  const [showGatePlan, setShowGatePlan] = useState(false);
  const setNavTab = useCallback((tab: NavTab) => {
    setShowGatePlan(false);
    navigate(tab);
  }, []);
  const openGatePlan = useCallback(() => {
    setShowGatePlan(true);
    navigate('fixtures');
  }, []);
  const harvest = useHarvestSelection();
  const { clearAllManual } = harvest;
  // Serialize local writes only. A pending download must never delay an import.
  const writes = useRef(Promise.resolve());
  const revision = useRef(0);
  const persistedSnapshot = useRef<MySekaiState | null>(null);
  const persistSnapshot = useCallback((state: MySekaiState) => {
    const pending = writes.current.then(() => platformAPI.saveCachedState(state));
    writes.current = pending.catch(() => {});
    return pending;
  }, []);
  const [talksFilterChar, setTalksFilterChar] = useState<string | null>(null);

  const [master, setMaster] = useState<MasterData | null>(null);
  const [masterVersions, setMasterVersions] = useState<MasterVersions | null>(null);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [mysekai, setSnapshot] = useState<MySekaiState | null>(null);
  const currentSnapshot = useRef<MySekaiState | null>(null);
  const setMysekai = useCallback((state: MySekaiState | null) => {
    currentSnapshot.current = state;
    setSnapshot(state);
  }, []);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [runtimeInfo, setRuntimeInfo] = useState<AppRuntimeInfo | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null);

  const [themePrefs, setThemePrefs] = useState<ThemePrefs>(loadInitialTheme);
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>('light');
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  useEffect(() => {
    const seed = findThemeSeed(themePrefs.seedId);
    const eff = applyMd3Theme(seed.color, seed.id, themePrefs.mode);
    setEffectiveTheme(eff);
    try {
      localStorage.setItem(LS_THEME_KEY, JSON.stringify(themePrefs));
    } catch {
      // ignore
    }
  }, [themePrefs]);

  useEffect(() => {
    if (themePrefs.mode !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      const seed = findThemeSeed(themePrefs.seedId);
      setEffectiveTheme(applyMd3Theme(seed.color, seed.id, 'system'));
    };
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, [themePrefs.mode, themePrefs.seedId]);

  const refreshRuntimeInfo = useCallback(async () => {
    const info = await platformAPI.getAppInfo();
    setRuntimeInfo(info);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      setLoading(true);
      setLoadError(null);
      try {
        const [masterRes, versionsRes, catalogRes, cachedState, loadedCfg, info] = await Promise.all([
          fetch(assetUrl('master/master.json')).then((r) => {
            if (!r.ok) throw new Error(`基础资源表加载失败（错误码 ${r.status}），请重新打开应用`);
            return r.json() as Promise<MasterData>;
          }),
          fetch(assetUrl('master/versions.json'))
            .then((r) => (r.ok ? (r.json() as Promise<MasterVersions>) : null))
            .catch(() => null),
          fetch(assetUrl('master/catalog-cn.min.json')).then((r) => {
            if (!r.ok) throw new Error(`家具与对话目录加载失败（错误码 ${r.status}），请重新打开应用`);
            return r.json() as Promise<CatalogData>;
          }),
          platformAPI.loadCachedState(),
          platformAPI.loadConfig(),
          platformAPI.getAppInfo(),
        ]);
        if (cancelled) return;
        setMaster(masterRes);
        setMasterVersions(versionsRes);
        setCatalog(catalogRes);
        if (!revision.current) {
          persistedSnapshot.current = cachedState;
          setMysekai(cachedState);
        }
        setConfig(loadedCfg);
        setRuntimeInfo(info);
        try {
          if (!cachedState && localStorage.getItem(LS_ONBOARDING_KEY) !== '1') {
            setOnboardingOpen(true);
          }
        } catch {
          // ignore
        }
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const progress = useMemo(() => {
    if (!catalog) return null;
    return computeProgressSnapshot(catalog, mysekai, master);
  }, [catalog, mysekai, master]);

  const saveConfig = useCallback(async (next: AppConfig) => {
    setConfig(next);
    await platformAPI.saveConfig(next);
  }, []);

  const triggerSync = useCallback(
    async (overrideCfg?: AppConfig): Promise<SyncResult> => {
      const activeCfg = overrideCfg || config;
      const request = ++revision.current;
      setSyncing(true);
      try {
        const res = await platformAPI.syncFromServer(activeCfg)
          .catch((): SyncResult => ({ ok: false, error: '同步失败，请检查连接后重试' }));
        const shellClobbered = Boolean((res as SyncResult & { _shellClobbered?: boolean })._shellClobbered);
        if (request !== revision.current) {
          // Old Electron shells lack main-process revision guards and may overwrite disk with a stale pull.
          if (platformAPI.kind === 'electron' && (res.ok || shellClobbered) && persistedSnapshot.current) {
            void persistSnapshot(persistedSnapshot.current).catch(() => {});
          }
          return { ok: false, error: '已切换数据，本次同步结果已忽略' };
        }
        if (platformAPI.kind === 'electron' && shellClobbered && persistedSnapshot.current) {
          void persistSnapshot(persistedSnapshot.current).catch(() => {});
        }
        setLastSyncResult(res);
        if (res.ok && res.state) {
          setMysekai(res.state);
          clearAllManual();
          // Electron commits the original JSON in the main process to preserve numeric IDs.
          if (platformAPI.kind === 'electron') {
            persistedSnapshot.current = res.state;
          } else {
            try {
              await persistSnapshot(res.state);
              persistedSnapshot.current = res.state;
            } catch {
              if (request === revision.current) {
                setLastSyncResult({ ok: false, error: '已同步，但未能保存到本机' });
              }
            }
          }
        }
        return res;
      } finally {
        if (request === revision.current) setSyncing(false);
      }
    },
    [config, clearAllManual, setMysekai, persistSnapshot],
  );

  const importJsonState = useCallback(
    (parsed: Record<string, unknown>, persist: boolean) => {
      if (!isPlainObject(parsed)) {
        throw new Error('该文件不包含有效的烤森游戏数据，已保留当前数据');
      }
      if (parsed.updatedResources !== undefined && !isPlainObject(parsed.updatedResources)) {
        throw new Error('该文件不包含有效的烤森游戏数据，已保留当前数据');
      }
      const incomingRes = (isPlainObject(parsed.updatedResources) ? parsed.updatedResources : parsed) as Record<string, unknown>;
      const hasFullHarvest = Array.isArray(incomingRes.userMysekaiHarvestMaps);
      const hasAnyKnownField =
        hasFullHarvest ||
        IMPORT_RESOURCE_ARRAY_KEYS.some((key) => Array.isArray(incomingRes[key])) ||
        isPlainObject(parsed.userMysekaiGateCharacterVisit);
      if (!hasAnyKnownField) {
        throw new Error('该文件不包含有效的烤森游戏数据，已保留当前数据');
      }
      const safeUpdatedAt = typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim().length > 0
        ? parsed.updatedAt
        : toBeijingIsoString();
      let nextState: MySekaiState;
      if (hasFullHarvest) {
        nextState = {
          updatedAt: safeUpdatedAt,
          source: 'manual-import',
          updatedResources: incomingRes,
          ...(isPlainObject(parsed.userMysekaiGateCharacterVisit)
            ? {
                userMysekaiGateCharacterVisit:
                  parsed.userMysekaiGateCharacterVisit as MySekaiState['userMysekaiGateCharacterVisit'],
              }
            : {}),
          ...(typeof parsed.visitUpdatedAt === 'string'
            ? { visitUpdatedAt: parsed.visitUpdatedAt }
            : {}),
        };
      } else {
        // File reading can finish after a sync. Merge into the latest accepted snapshot.
        const latest = currentSnapshot.current;
        const cur: MySekaiState = latest
          ? {
              ...latest,
              updatedResources: { ...(isPlainObject(latest.updatedResources) ? latest.updatedResources : {}) },
            }
          : { updatedResources: {} };
        const ur = cur.updatedResources!;
        for (const key of IMPORT_RESOURCE_ARRAY_KEYS) {
          if (Array.isArray(incomingRes[key])) {
            ur[key] = incomingRes[key];
          }
        }
        if (isPlainObject(parsed.userMysekaiGateCharacterVisit)) {
          cur.userMysekaiGateCharacterVisit =
            parsed.userMysekaiGateCharacterVisit as MySekaiState['userMysekaiGateCharacterVisit'];
        }
        if (typeof parsed.visitUpdatedAt === 'string') {
          cur.visitUpdatedAt = parsed.visitUpdatedAt;
        }
        nextState = cur;
      }
      if (!hasFullHarvest && typeof incomingRes.now === 'number') nextState.updatedResources!.now = incomingRes.now;
      if (typeof parsed.now === 'number') nextState.now = parsed.now;
      const request = ++revision.current;
      setSyncing(false);
      setMysekai(nextState);
      clearAllManual();
      if (persist) {
        persistedSnapshot.current = nextState;
        void persistSnapshot(nextState).catch(() => {
          if (request === revision.current) setLastSyncResult({ ok: false, error: '已导入，但未能保存到本机' });
        });
      }
    },
    [clearAllManual, setMysekai, persistSnapshot],
  );

  const openTalksForCharacter = useCallback((charName: string) => {
    setTalksFilterChar(charName);
    setNavTab('talks');
  }, []);

  const setThemeSeed = useCallback((seedId: string) => {
    setThemePrefs((p) => ({ ...p, seedId }));
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemePrefs((p) => ({ ...p, mode }));
  }, []);

  const toggleLightDark = useCallback(() => {
    setThemePrefs((p) => {
      const eff = p.mode === 'system' ? effectiveTheme : p.mode;
      return { ...p, mode: eff === 'dark' ? 'light' : 'dark' };
    });
  }, [effectiveTheme]);

  const openOnboarding = useCallback(() => {
    setOnboardingOpen(true);
  }, []);

  const closeOnboarding = useCallback((markDone = true) => {
    setOnboardingOpen(false);
    if (markDone) {
      try {
        localStorage.setItem(LS_ONBOARDING_KEY, '1');
      } catch {
        // ignore
      }
    }
  }, []);

  const contextValue = useMemo<AppContextValue>(
    () => ({
      harvest,
      openGatePlan,
      showGatePlan,
      navTab,
      setNavTab,
      talksFilterChar,
      setTalksFilterChar,
      openTalksForCharacter,
      master,
      masterVersions,
      catalog,
      mysekai,
      progress,
      loading,
      loadError,
      config,
      saveConfig,
      runtimeInfo,
      refreshRuntimeInfo,
      syncing,
      lastSyncResult,
      triggerSync,
      importJsonState,
      seedId: themePrefs.seedId,
      themeMode: themePrefs.mode,
      effectiveTheme,
      setThemeSeed,
      setThemeMode,
      toggleLightDark,
      onboardingOpen,
      openOnboarding,
      closeOnboarding,
    }),
    [
      harvest,
      openGatePlan,
      showGatePlan,
      navTab,
      talksFilterChar,
      openTalksForCharacter,
      master,
      masterVersions,
      catalog,
      mysekai,
      progress,
      loading,
      loadError,
      config,
      saveConfig,
      runtimeInfo,
      refreshRuntimeInfo,
      syncing,
      lastSyncResult,
      triggerSync,
      importJsonState,
      themePrefs.seedId,
      themePrefs.mode,
      effectiveTheme,
      setThemeSeed,
      setThemeMode,
      toggleLightDark,
      onboardingOpen,
      openOnboarding,
      closeOnboarding,
    ],
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
