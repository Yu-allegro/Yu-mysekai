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
      setImportNotice(`已成功导入 ${file.name} 并保存在本机`);
    } catch {
      setImportNotice('无法读取该文件，请确认选择的是有效的游戏数据文件（.json）');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportServerJson = async () => {
    setCfgNotice('');
    const res = await platformAPI.importServerJson();
    if (res.canceled) return;
    if (!res.ok) {
      setCfgNotice(res.error || '读取服务器配置文件失败');
      return;
    }
    const nextUrl = res.serverUrl || serverUrl;
    const nextUser = res.username || username;
    const nextPwd = res.password || password;
    setServerUrl(nextUrl);
    setUsername(nextUser);
    setPassword(nextPwd);
    await saveConfig({ ...config, serverUrl: nextUrl, username: nextUser, password: nextPwd });
    setCfgNotice('已自动填入服务器连接信息，点击「保存并立即同步」即可获取数据！');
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
      setCfgNotice('已填入连接口令中的服务器信息，点击「保存并立即同步」即可！');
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
      setCfgNotice(`已从 ${file.name} 填入连接信息，点击「保存并立即同步」即可！`);
    } catch (err) {
      setCfgNotice(err instanceof Error ? err.message : String(err));
    } finally {
      e.target.value = '';
    }
  };

  const cleanBase = (serverUrl || '').trim().replace(/\/+$/, '');
  const pacUrl = cleanBase ? `${cleanBase}/proxy.pac` : '填写上方服务器地址后自动生成';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center safe-modal-overlay bg-black/30 backdrop-blur-xs"
      onClick={() => closeOnboarding(true)}
    >
      <div
        role="dialog"
        aria-label="新手引导"
        className="lg-card-elevated w-full max-w-2xl rounded-[28px] p-5 sm:p-6 max-h-full flex flex-col overflow-hidden text-[var(--lg-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--lg-hair)]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./app-icon.png"
              alt="烤森资源工具"
              className="w-10 h-10 rounded-[12px] object-cover ring-1 ring-black/5 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold leading-tight tracking-tight">
                欢迎使用烤森资源工具 · 新手引导
              </h2>
              <p className="text-xs text-[var(--lg-titanium)] mt-0.5 tabular-nums">
                步骤 {step + 1} / 3 ·{' '}
                {step === 0 ? '功能概览' : step === 1 ? '接入游戏数据' : '外观与主题'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => closeOnboarding(true)}
            aria-label="关闭新手引导"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--lg-tile)] hover:bg-[var(--lg-tile-hover)] text-[var(--lg-titanium)] hover:text-[var(--lg-ink)] lg-interactive cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator Segmented Capsule */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-full lg-tile my-3.5">
          {(['1. 功能一览', '2. 接入数据', '3. 主题外观'] as const).map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx as 0 | 1 | 2)}
              className={`py-1.5 px-2 rounded-full text-xs lg-interactive cursor-pointer ${
                step === idx
                  ? 'bg-[var(--lg-accent)] text-[var(--lg-on-accent)] font-semibold'
                  : idx < step
                    ? 'bg-[var(--lg-jade-wash)] text-[var(--lg-jade)] font-medium'
                    : 'font-medium text-[var(--lg-titanium)] hover:text-[var(--lg-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto py-1 space-y-4">
          {step === 0 && (
            <div className="space-y-3">
              <div className="lg-tile rounded-[16px] p-3.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--lg-ink)]">当前数据状态</span>
                {mysekai ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--lg-jade-wash)] text-[var(--lg-jade)] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已同步游戏数据（{formatStateTimeFull(mysekai) || '上次保存'}）
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--lg-amber-wash)] text-[var(--lg-amber)] font-semibold">
                    尚未同步数据 · 下一步快速配置
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="lg-tile rounded-[16px] p-4 space-y-2">
                  <span className="w-8 h-8 rounded-[10px] bg-[var(--lg-surface)] text-[var(--lg-ink)] flex items-center justify-center">
                    <MapPin className="w-4 h-4" />
                  </span>
                  <div className="text-sm font-semibold">资源地图点位</div>
                  <p className="text-xs text-[var(--lg-titanium)] leading-relaxed">
                    覆盖 4 张烤森采集地图，支持滚轮/双指缩放、材料高亮搜索与采集点掉落详情查看。
                  </p>
                </div>

                <div className="lg-tile rounded-[16px] p-4 space-y-2">
                  <span className="w-8 h-8 rounded-[10px] bg-[var(--lg-surface)] text-[var(--lg-ink)] flex items-center justify-center">
                    <Armchair className="w-4 h-4" />
                  </span>
                  <div className="text-sm font-semibold">对话与家具检查</div>
                  <p className="text-xs text-[var(--lg-titanium)] leading-relaxed">
                    自动区分「已摆放 / 已制作未摆 / 仅蓝图 / 未持有」，并排行推荐优先摆放家具触发新对话。
                  </p>
                </div>

                <div className="lg-tile rounded-[16px] p-4 space-y-2">
                  <span className="w-8 h-8 rounded-[10px] bg-[var(--lg-surface)] text-[var(--lg-ink)] flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <div className="text-sm font-semibold">一键同步与在线更新</div>
                  <p className="text-xs text-[var(--lg-titanium)] leading-relaxed">
                    应用内一键获取最新进度并离线保存；支持 26 位角色主题色，功能与资料可免重装在线更新。
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3.5">
              <form onSubmit={handleSyncNow} className="lg-tile rounded-[16px] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <CloudDownload className="w-4 h-4 text-[var(--lg-ink)]" />
                    <span>方式一：连接同步服务器（推荐）</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {runtimeInfo?.platform === 'electron' && (
                      <button
                        type="button"
                        id="onboardingImportServerJsonBtn"
                        onClick={() => void handleImportServerJson()}
                        title="选择已配置好的服务器配置文件自动填入"
                        className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--lg-surface)] border border-[var(--lg-hair)] hover:bg-[var(--lg-tile-hover)] flex items-center gap-1 cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5" />
                        从本机配置文件读取
                      </button>
                    )}
                    <button
                      type="button"
                      id="onboardingToggleTokenBtn"
                      onClick={() => setShowTokenBox((v) => !v)}
                      className="px-3 py-1 rounded-full text-[11px] font-medium bg-[var(--lg-surface)] border border-[var(--lg-hair)] hover:bg-[var(--lg-tile-hover)] flex items-center gap-1 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      粘贴口令 / 选配置文件
                    </button>
                  </div>
                </div>

                {showTokenBox && (
                  <div className="rounded-[12px] p-2.5 bg-[var(--lg-surface)] border border-[var(--lg-hair)] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder="粘贴从电脑端「复制连接口令」得到的文本"
                        className="flex-1 min-w-[180px] h-8 px-3 rounded-full lg-tile border border-transparent outline-none focus:border-[var(--lg-hair)]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleApplyToken()}
                        className="h-8 px-3.5 rounded-full font-semibold bg-[var(--lg-accent)] text-[var(--lg-on-accent)] whitespace-nowrap cursor-pointer"
                      >
                        填入配置
                      </button>
                      <label className="h-8 px-3 rounded-full font-medium lg-tile hover:bg-[var(--lg-tile-hover)] inline-flex items-center cursor-pointer">
                        选配置文件 (.json)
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
                  <div className="text-xs font-semibold text-[var(--lg-jade)]">{cfgNotice}</div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="block sm:col-span-2">
                    <span className="font-medium text-[var(--lg-titanium)]">服务器地址</span>
                    <input
                      type="url"
                      value={serverUrl}
                      onChange={(e) => setServerUrl(e.target.value)}
                      placeholder="例如 http://192.168.1.10:8000"
                      className="mt-1 w-full h-9 px-3 rounded-[12px] bg-[var(--lg-surface)] border border-[var(--lg-hair)] outline-none focus:border-[var(--lg-ink)]/35"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[var(--lg-titanium)]">同步账号</span>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="填写服务器访问账号"
                      className="mt-1 w-full h-9 px-3 rounded-[12px] bg-[var(--lg-surface)] border border-[var(--lg-hair)] outline-none focus:border-[var(--lg-ink)]/35"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-[var(--lg-titanium)]">同步密码</span>
                    <div className="relative mt-1">
                      <input
                        type={showPwd ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="填写访问密码（仅保存在本机）"
                        className="w-full h-9 pl-3 pr-9 rounded-[12px] bg-[var(--lg-surface)] border border-[var(--lg-hair)] outline-none focus:border-[var(--lg-ink)]/35"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        aria-label="切换密码显示"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--lg-titanium)] cursor-pointer"
                      >
                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--lg-titanium)]">
                    手机/iPad 抓包代理地址（Wi-Fi 代理→自动 填入）：
                    <code className="px-1.5 py-0.5 rounded bg-[var(--lg-surface)] text-[var(--lg-ink)]">
                      {pacUrl}
                    </code>
                  </span>
                  <button
                    type="submit"
                    disabled={syncing}
                    className="px-4 py-2 rounded-full text-xs font-semibold bg-[var(--lg-accent)] text-[var(--lg-on-accent)] whitespace-nowrap lg-interactive flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? '正在同步…' : '保存并立即同步'}
                  </button>
                </div>

                {lastSyncResult && (
                  <div
                    className={`text-xs font-semibold pt-1 ${
                      lastSyncResult.ok ? 'text-[var(--lg-jade)]' : 'text-[var(--lg-ember)]'
                    }`}
                  >
                    {lastSyncResult.ok
                      ? '同步成功！已更新最新烤森数据并保存在本机。'
                      : `同步失败：${lastSyncResult.error}`}
                  </div>
                )}
              </form>

              <div className="lg-tile rounded-[16px] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-[var(--lg-ink)]" />
                    <span>方式二：导入本地数据文件</span>
                  </div>
                  <p className="text-xs text-[var(--lg-titanium)] mt-0.5">
                    已有导出的烤森数据文件，或从 Haruki 工具箱下载的数据文件（.json）时可直接导入
                  </p>
                </div>
                <label className="px-4 py-2 rounded-full text-xs font-semibold bg-[var(--lg-surface)] border border-[var(--lg-hair)] hover:bg-[var(--lg-tile-hover)] cursor-pointer">
                  选择数据文件 (.json)
                  <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
                </label>
                {importNotice && (
                  <div className="w-full text-xs font-semibold text-[var(--lg-jade)]">
                    {importNotice}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3.5">
              <div className="lg-tile rounded-[16px] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Compass className="w-4 h-4 text-[var(--lg-ink)]" />
                  <span>明暗模式</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setThemeMode('light')}
                    className={`py-2 rounded-full text-xs font-semibold lg-interactive cursor-pointer border ${
                      effectiveTheme === 'light'
                        ? 'bg-[var(--lg-accent)] text-[var(--lg-on-accent)] border-transparent'
                        : 'bg-[var(--lg-surface)] border-[var(--lg-hair)] text-[var(--lg-ink)]'
                    }`}
                  >
                    浅色模式（推荐日间）
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeMode('dark')}
                    className={`py-2 rounded-full text-xs font-semibold lg-interactive cursor-pointer border ${
                      effectiveTheme === 'dark'
                        ? 'bg-[var(--lg-accent)] text-[var(--lg-on-accent)] border-transparent'
                        : 'bg-[var(--lg-surface)] border-[var(--lg-hair)] text-[var(--lg-ink)]'
                    }`}
                  >
                    深色模式（护眼夜间）
                  </button>
                </div>
              </div>

              <div className="lg-tile rounded-[16px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Palette className="w-4 h-4 text-[var(--lg-ink)]" />
                    <span>快捷选择角色主题色</span>
                  </div>
                  <span className="text-[11px] text-[var(--lg-titanium)]">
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
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs lg-interactive cursor-pointer border ${
                          active
                            ? 'bg-[var(--lg-accent)] text-[var(--lg-on-accent)] border-transparent font-semibold'
                            : 'bg-[var(--lg-surface)] border-[var(--lg-hair)] font-medium text-[var(--lg-ink)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full ring-1 ring-black/15"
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
        <div className="pt-4 mt-2 border-t border-[var(--lg-hair)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => closeOnboarding(true)}
            className="px-3 py-2 rounded-full text-xs font-medium text-[var(--lg-titanium)] hover:bg-[var(--lg-tile)] hover:text-[var(--lg-ink)] cursor-pointer"
          >
            跳过引导
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
                className="px-4 py-2 rounded-full text-xs font-semibold lg-tile hover:bg-[var(--lg-tile-hover)] text-[var(--lg-ink)] flex items-center gap-1 lg-interactive cursor-pointer"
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
                className="lg-glass-accent lg-interactive px-5 py-2 rounded-full text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                下一步
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                id="onboardingFinishBtn"
                onClick={() => closeOnboarding(true)}
                className="lg-glass-accent lg-interactive px-5 py-2 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer"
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
