import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  const [navTab, setNavTab] = useState<NavTab>('map');
  const [talksFilterChar, setTalksFilterChar] = useState<string | null>(null);

  const [master, setMaster] = useState<MasterData | null>(null);
  const [masterVersions, setMasterVersions] = useState<MasterVersions | null>(null);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [mysekai, setMysekai] = useState<MySekaiState | null>(null);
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
        setMysekai(cachedState);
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
      setSyncing(true);
      try {
        const res = await platformAPI.syncFromServer(activeCfg);
        setLastSyncResult(res);
        if (res.ok && res.state) {
          setMysekai(res.state);
        }
        return res;
      } finally {
        setSyncing(false);
      }
    },
    [config],
  );

  const importJsonState = useCallback(
    (parsed: Record<string, unknown>, persist: boolean) => {
      const incomingRes = (parsed.updatedResources || parsed) as Record<string, unknown>;
      const hasFullHarvest = Array.isArray(incomingRes.userMysekaiHarvestMaps);
      let nextState: MySekaiState;
      if (hasFullHarvest) {
        nextState = {
          updatedAt: (parsed.updatedAt as string) || toBeijingIsoString(),
          source: 'manual-import',
          updatedResources: incomingRes,
          ...(parsed.userMysekaiGateCharacterVisit &&
          typeof parsed.userMysekaiGateCharacterVisit === 'object'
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
        const cur: MySekaiState = mysekai
          ? {
              ...mysekai,
              updatedResources: { ...(mysekai.updatedResources || {}) },
            }
          : { updatedResources: {} };
        const ur = cur.updatedResources!;
        for (const key of [
          'userMysekaiBlueprints',
          'userMysekaiFixtures',
          'userMysekaiSiteHousingLayouts',
          'userMysekaiCharacterTalks',
          'userMysekaiMaterials',
          'userMysekaiGates',
          'userMysekaiGateCharacters',
        ]) {
          if (Array.isArray(incomingRes[key])) {
            ur[key] = incomingRes[key];
          }
        }
        if (
          parsed.userMysekaiGateCharacterVisit &&
          typeof parsed.userMysekaiGateCharacterVisit === 'object'
        ) {
          cur.userMysekaiGateCharacterVisit =
            parsed.userMysekaiGateCharacterVisit as MySekaiState['userMysekaiGateCharacterVisit'];
        }
        if (typeof parsed.visitUpdatedAt === 'string') {
          cur.visitUpdatedAt = parsed.visitUpdatedAt;
        }
        nextState = cur;
      }
      setMysekai(nextState);
      if (persist) {
        void platformAPI.saveCachedState(nextState);
      }
    },
    [mysekai],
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
