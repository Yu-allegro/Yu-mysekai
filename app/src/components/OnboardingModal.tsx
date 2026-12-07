import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Armchair,
  CheckCircle2,
  CloudDownload,
  Compass,
  Eye,
  EyeOff,
  FileJson,
  KeyRound,
  MapPin,
  Palette,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { decodeConfigToken, parseServerJsonObject } from '../lib/configImport';
import { DEFAULT_SERVER_URL, platformAPI } from '../lib/platform';
import { formatStateTimeFull } from '../lib/timeFormat';
import { findThemeSeed } from '../theme/seeds';

const QUICK_SEED_IDS = [
  'mysekai_mint',
  'char_21', // 初音未来
  'char_1',  // 星乃一歌
  'char_17', // 宵崎奏
  'char_26', // KAITO
  'char_13', // 天马司
  'char_7',  // 桃井爱莉
  'char_12', // 青柳冬弥
];

export function OnboardingModal() {
  const {
    onboardingOpen,
    closeOnboarding,
    mysekai,
    config,
    saveConfig,
    runtimeInfo,
    triggerSync,
    syncing,
    lastSyncResult,
    importJsonState,
    seedId,
    setThemeSeed,
    effectiveTheme,
    setThemeMode,
  } = useApp();

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [serverUrl, setServerUrl] = useState(config.serverUrl || DEFAULT_SERVER_URL);
  const [username, setUsername] = useState(config.username || '');
  const [password, setPassword] = useState(config.password || '');
  const [showPwd, setShowPwd] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const [cfgNotice, setCfgNotice] = useState('');
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  useEffect(() => {
    if (onboardingOpen) {
      setStep(0);
      setServerUrl(config.serverUrl || DEFAULT_SERVER_URL);
      setUsername(config.username || '');
      setPassword(config.password || '');
      setImportNotice('');
      setCfgNotice('');
      setShowTokenBox(false);
      setTokenInput('');
    }
  }, [onboardingOpen, config.serverUrl, config.username, config.password]);

  if (!onboardingOpen) return null;

  const handleSyncNow = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextCfg = {
      ...config,
      serverUrl: serverUrl.trim() || DEFAULT_SERVER_URL,
      username: username.trim(),
      password,
    };
    await saveConfig(nextCfg);
    await triggerSync(nextCfg);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      importJsonState(parsed, true);
      setImportNotice(`已成功导入 ${file.name} 并缓存到本地`);
    } catch (err) {
      setImportNotice(`JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleImportServerJson = async () => {
    setCfgNotice('');
    const res = await platformAPI.importServerJson();
    if (res.canceled) return;
    if (!res.ok) {
      setCfgNotice(res.error || '读取 server.json 失败');
      return;
    }
    const nextUrl = res.serverUrl || serverUrl;
    const nextUser = res.username || username;
    const nextPwd = res.password || password;
    setServerUrl(nextUrl);
    setUsername(nextUser);
    setPassword(nextPwd);
    await saveConfig({ ...config, serverUrl: nextUrl, username: nextUser, password: nextPwd });
    setCfgNotice('已自动填入 assets_http 凭据，点击「保存并立即同步」即可！');
  };

  const handleApplyToken = async () => {
    setCfgNotice('');
    try {
      const imported = decodeConfigToken(tokenInput);
      const nextUrl = imported.serverUrl || serverUrl;
      const nextUser = imported.username ?? username;
      const nextPwd = imported.password ?? password;
      setServerUrl(nextUrl);
      setUsername(nextUser);
      setPassword(nextPwd);
      await saveConfig({ ...config, serverUrl: nextUrl, username: nextUser, password: nextPwd });
      setTokenInput('');
      setShowTokenBox(false);
      setCfgNotice('已应用配置口令，点击「保存并立即同步」即可！');
    } catch (err) {
      setCfgNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePickConfigFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCfgNotice('');
    try {
      const imported = parseServerJsonObject(JSON.parse(await file.text()));
      const nextUrl = imported.serverUrl || serverUrl;
      const nextUser = imported.username ?? username;
      const nextPwd = imported.password ?? password;
      setServerUrl(nextUrl);
      setUsername(nextUser);
      setPassword(nextPwd);
      await saveConfig({ ...config, serverUrl: nextUrl, username: nextUser, password: nextPwd });
      setShowTokenBox(false);
      setCfgNotice(`已从 ${file.name} 导入凭据，点击「保存并立即同步」即可！`);
    } catch (err) {
      setCfgNotice(err instanceof Error ? err.message : String(err));
    } finally {
      e.target.value = '';
    }
  };

  const cleanBase = (serverUrl || '').trim().replace(/\/+$/, '');
  const pacUrl = cleanBase ? `${cleanBase}/proxy.pac` : '<服务器地址>/proxy.pac';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center safe-modal-overlay bg-black/45 backdrop-blur-xs"
      onClick={() => closeOnboarding(true)}
    >
      <div
        role="dialog"
        aria-label="新手引导"
        className="glass-thick w-full max-w-2xl rounded-3xl p-5 sm:p-6 max-h-full flex flex-col overflow-hidden text-[var(--md-on-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--md-outline-variant)]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./app-icon.png"
              alt="烤森资源工具"
              className="w-10 h-10 rounded-2xl object-cover shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold leading-tight">
                欢迎使用烤森资源工具 · 新手引导
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                步骤 {step + 1} / 3 ·{' '}
                {step === 0 ? '功能概览' : step === 1 ? '接入游戏数据' : '外观与主题'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => closeOnboarding(true)}
            aria-label="关闭新手引导"
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--md-surface-container-high)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator Pills */}
        <div className="grid grid-cols-3 gap-2 py-3">
          {(['1. 功能一览', '2. 接入数据', '3. 主题外观'] as const).map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx as 0 | 1 | 2)}
              className={`py-1.5 px-2 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                step === idx
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-bold'
                  : idx < step
                    ? 'bg-[var(--md-ok-container)] text-[var(--md-ok)]'
                    : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto py-2 space-y-4">
          {step === 0 && (
            <div className="space-y-3">
              <div className="rounded-2xl p-3.5 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold">当前数据状态</span>
                {mysekai ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--md-ok-container)] text-[var(--md-ok)] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已加载抓包数据（{formatStateTimeFull(mysekai) || '本地缓存'}）
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--md-warn-container)] text-[var(--md-warn)] font-bold">
                    尚未同步数据 · 下一步快速配置
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] space-y-2">
                  <span className="w-8 h-8 rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center">
                    <MapPin className="w-4 h-4" />
                  </span>
                  <div className="text-sm font-bold">资源地图点位</div>
                  <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                    覆盖 4 张烤森采集地图，支持滚轮/双指缩放、材料高亮搜索与采集点掉落详情查看。
                  </p>
                </div>

                <div className="rounded-2xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] space-y-2">
                  <span className="w-8 h-8 rounded-xl bg-[var(--md-warn-container)] text-[var(--md-warn)] flex items-center justify-center">
                    <Armchair className="w-4 h-4" />
                  </span>
                  <div className="text-sm font-bold">对话与家具检查</div>
                  <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                    自动区分「已摆放 / 已制作未摆 / 仅蓝图 / 未持有」，并排行推荐优先摆放家具触发新对话。
                  </p>
                </div>

                <div className="rounded-2xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] space-y-2">
                  <span className="w-8 h-8 rounded-xl bg-[var(--md-info-container)] text-[var(--md-info)] flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div className="text-sm font-bold">一键同步与热更新</div>
                  <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                    应用内直接拉取服务器最新抓包并自动缓存，支持 26 角色主题色及轻量 OTA 在线更新。
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <form
                onSubmit={handleSyncNow}
                className="rounded-2xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <CloudDownload className="w-4 h-4 text-[var(--md-primary)]" />
                    <span>方式一：从你的抓包服务器一键拉取</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {runtimeInfo?.platform === 'electron' && (
                      <button
                        type="button"
                        id="onboardingImportServerJsonBtn"
                        onClick={() => void handleImportServerJson()}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 flex items-center gap-1 cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5" />
                        读取本机 server.json
                      </button>
                    )}
                    <button
                      type="button"
                      id="onboardingToggleTokenBtn"
                      onClick={() => setShowTokenBox((v) => !v)}
                      className="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      口令 / 选文件导入
                    </button>
                  </div>
                </div>

                {showTokenBox && (
                  <div className="rounded-xl p-2.5 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder="粘贴从电脑端复制的 mysekai-cfg:... 口令"
                        className="flex-1 min-w-[180px] h-8 px-2.5 rounded-lg bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleApplyToken()}
                        className="h-8 px-3 rounded-lg font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] cursor-pointer"
                      >
                        应用
                      </button>
                      <label className="h-8 px-2.5 rounded-lg font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center cursor-pointer">
                        选 server.json
                        <input
                          type="file"
                          accept=".json"
                          onChange={handlePickConfigFile}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {cfgNotice && (
                  <div className="text-xs font-semibold text-[var(--md-primary)]">{cfgNotice}</div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="block sm:col-span-2">
                    <span className="font-semibold text-[var(--md-on-surface-variant)]">
                      服务器地址
                    </span>
                    <input
                      type="url"
                      value={serverUrl}
                      onChange={(e) => setServerUrl(e.target.value)}
                      placeholder="http://your-server:8000"
                      className="mt-1 w-full h-9 px-3 rounded-xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-[var(--md-on-surface-variant)]">
                      web_auth 用户名
                    </span>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="填写用户名"
                      className="mt-1 w-full h-9 px-3 rounded-xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-[var(--md-on-surface-variant)]">
                      web_auth 密码
                    </span>
                    <div className="relative mt-1">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="填写密码（仅本机保存）"
                        className="w-full h-9 pl-3 pr-9 rounded-xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        aria-label="切换密码显示"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--md-on-surface-variant)] cursor-pointer"
                      >
                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                    iPad PAC：<code className="px-1.5 py-0.5 rounded bg-[var(--md-surface-container)]">{pacUrl}</code>
                  </span>
                  <button
                    type="submit"
                    disabled={syncing}
                    className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-105 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? '正在拉取…' : '保存并立即同步'}
                  </button>
                </div>

                {lastSyncResult && (
                  <div
                    className={`text-xs font-semibold pt-1 ${
                      lastSyncResult.ok ? 'text-[var(--md-ok)]' : 'text-[var(--md-danger)]'
                    }`}
                  >
                    {lastSyncResult.ok
                      ? '同步成功！已缓存最新烤森数据。'
                      : `同步失败：${lastSyncResult.error}`}
                  </div>
                )}
              </form>

              <div className="rounded-2xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-[var(--md-secondary)]" />
                    <span>方式二：直接导入本地 JSON</span>
                  </div>
                  <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                    已有 <code className="font-mono">mysekai-state.json</code> 或 Haruki Suite JSON 时可直接导入
                  </p>
                </div>
                <label className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 cursor-pointer">
                  选择 JSON 导入
                  <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                </label>
                {importNotice && (
                  <div className="w-full text-xs font-semibold text-[var(--md-primary)]">
                    {importNotice}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-2xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Compass className="w-4 h-4 text-[var(--md-primary)]" />
                  <span>明暗模式</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setThemeMode('light')}
                    className={`py-2 rounded-2xl text-xs font-bold transition cursor-pointer border ${
                      effectiveTheme === 'light'
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-[var(--md-primary)]'
                        : 'bg-[var(--md-surface-container-low)] border-[var(--md-outline-variant)]'
                    }`}
                  >
                    浅色模式（推荐日间）
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode('dark')}
                    className={`py-2 rounded-2xl text-xs font-bold transition cursor-pointer border ${
                      effectiveTheme === 'dark'
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-[var(--md-primary)]'
                        : 'bg-[var(--md-surface-container-low)] border-[var(--md-outline-variant)]'
                    }`}
                  >
                    深色模式（护眼夜间）
                  </button>
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <Palette className="w-4 h-4 text-[var(--md-primary)]" />
                    <span>快捷选择角色主题色</span>
                  </div>
                  <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                    右上角可随时切换全部 26 位角色
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_SEED_IDS.map((id) => {
                    const seed = findThemeSeed(id);
                    const active = seedId === seed.id;
                    return (
                      <button
                        key={seed.id}
                        type="button"
                        onClick={() => setThemeSeed(seed.id)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer border ${
                          active
                            ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-[var(--md-primary)] font-bold'
                            : 'bg-[var(--md-surface-container-low)] border-[var(--md-outline-variant)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: seed.color }}
                        />
                        <span>{seed.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-[var(--md-outline-variant)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => closeOnboarding(true)}
            className="px-3 py-2 rounded-xl text-xs font-semibold text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] cursor-pointer"
          >
            跳过引导
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
                className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                上一步
              </button>
            )}

            {step < 2 ? (
              <button
                type="button"
                id="onboardingNextBtn"
                onClick={() => setStep((s) => (s + 1) as 0 | 1 | 2)}
                className="px-5 py-2 rounded-2xl text-xs font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-105 flex items-center gap-1 cursor-pointer"
              >
                下一步
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                id="onboardingFinishBtn"
                onClick={() => closeOnboarding(true)}
                className="px-5 py-2 rounded-2xl text-xs font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-105 cursor-pointer"
              >
                完成并开始使用
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
