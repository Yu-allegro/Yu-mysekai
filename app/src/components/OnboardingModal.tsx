import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Armchair,
  CheckCircle2,
  CloudDownload,
  Compass,
  FileJson,
  KeyRound,
  MapPin,
  Palette,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { CharacterChip, ServerAuthInputs, TokenImportBox, useModalDialog } from './ui';
import { useApp } from '../context/AppContext';
import {
  decodeConfigToken,
  mergeImportedConfig,
  parseServerJsonObject,
  type ImportedServerConfig,
} from '../lib/configImport';
import { DEFAULT_SERVER_URL, platformAPI } from '../lib/platform';
import { formatStateTimeFull } from '../lib/timeFormat';
import { useIsNarrow } from '../lib/useIsNarrow';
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
  const [importNotice, setImportNotice] = useState('');
  const [cfgNotice, setCfgNotice] = useState('');
  const [showTokenBox, setShowTokenBox] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const isNarrow = useIsNarrow();
  const dataFileInputRef = useRef<HTMLInputElement>(null);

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

  const dialog = useModalDialog(onboardingOpen, () => closeOnboarding(true));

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
    } catch (err) {
      setImportNotice(
        err instanceof Error && err.message.includes('不包含有效')
          ? err.message
          : '无法读取该文件，请确认选择的是有效的游戏数据文件（.json）',
      );
    } finally {
      e.target.value = '';
    }
  };

  const applyImported = async (imported: ImportedServerConfig, notice: string) => {
    const next = mergeImportedConfig({ ...config, serverUrl, username, password }, imported);
    setServerUrl(next.serverUrl);
    setUsername(next.username);
    setPassword(next.password);
    await saveConfig(next);
    setShowTokenBox(false);
    setCfgNotice(notice);
  };

  const handleImportServerJson = async () => {
    setCfgNotice('');
    const res = await platformAPI.importServerJson();
    if (res.canceled) return;
    if (!res.ok) {
      setCfgNotice(res.error || '读取服务器配置文件失败');
      return;
    }
    await applyImported(
      { serverUrl: res.serverUrl, username: res.username, password: res.password },
      '已自动填入服务器连接信息，点击「保存并立即同步」即可获取数据！',
    );
  };

  const handleApplyToken = async () => {
    setCfgNotice('');
    try {
      await applyImported(
        decodeConfigToken(tokenInput),
        '已填入连接口令中的服务器信息，点击「保存并立即同步」即可！',
      );
      setTokenInput('');
    } catch (err) {
      setCfgNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePickConfigFile = async (file: File) => {
    setCfgNotice('');
    try {
      await applyImported(
        parseServerJsonObject(JSON.parse(await file.text())),
        `已从 ${file.name} 填入连接信息，点击「保存并立即同步」即可！`,
      );
    } catch (err) {
      setCfgNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const cleanBase = (serverUrl || '').trim().replace(/\/+$/, '');
  const pacUrl = cleanBase ? `${cleanBase}/proxy.pac` : '填写上方服务器地址后自动生成';

  return (
    <dialog
      {...dialog}
      role={onboardingOpen ? 'dialog' : undefined}
      aria-label="新手引导"
      className="lg-dialog lg-dialog-modal lg-card-elevated max-w-2xl rounded-[28px] p-5 sm:p-6 overflow-hidden text-[var(--lg-ink)]"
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
            className="w-11 h-11 -mr-1.5 -mt-1.5 flex items-center justify-center rounded-full cursor-pointer shrink-0"
          >
            <span className="w-8 h-8 rounded-full bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white flex items-center justify-center lg-interactive">
              <X className="w-4 h-4" />
            </span>
          </button>
        </div>

        {/* Step Indicator Segmented Capsule */}
        <div className="my-3.5 max-w-full">
          <GlassTabs
            aria-label="新手引导步骤"
            size={isNarrow ? 'sm' : 'md'}
            value={String(step)}
            onValueChange={(v) => setStep(Number(v) as 0 | 1 | 2)}
            className="w-full grid grid-cols-3"
            options={[
              { value: '0', label: isNarrow ? '1. 概览' : '1. 功能一览' },
              { value: '1', label: isNarrow ? '2. 数据' : '2. 接入数据' },
              { value: '2', label: isNarrow ? '3. 外观' : '3. 主题外观' },
            ]}
          />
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
                {[
                  {
                    Icon: MapPin,
                    title: '资源地图点位',
                    desc: '覆盖 4 张烤森采集地图，支持滚轮/双指缩放、材料高亮搜索与采集点掉落详情查看。',
                  },
                  {
                    Icon: Armchair,
                    title: '对话与家具检查',
                    desc: '自动区分「已摆放 / 已制作未摆 / 仅蓝图 / 未持有」，并排行推荐优先摆放家具触发新对话。',
                  },
                  {
                    Icon: Sparkles,
                    title: '一键同步与在线更新',
                    desc: '应用内一键获取最新进度并离线保存；支持 26 位角色主题色，功能与资料可免重装在线更新。',
                  },
                ].map(({ Icon, title, desc }) => (
                  <div key={title} className="lg-tile rounded-[16px] p-4 space-y-2">
                    <span className="w-8 h-8 rounded-[10px] bg-[var(--lg-surface)] text-[var(--lg-ink)] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="text-sm font-semibold">{title}</div>
                    <p className="text-xs text-[var(--lg-titanium)] leading-relaxed">{desc}</p>
                  </div>
                ))}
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
                  <div className="flex flex-wrap items-center gap-2">
                    {runtimeInfo?.platform === 'electron' && (
                      <GlassButton
                        id="onboardingImportServerJsonBtn"
                        size="sm"
                        material="tinted"
                        icon={<FileJson />}
                        iconPosition="start"
                        onClick={() => void handleImportServerJson()}
                        title="选择已配置好的服务器配置文件自动填入"
                        className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white"
                      >
                        从本机配置文件读取
                      </GlassButton>
                    )}
                    <GlassButton
                      id="onboardingToggleTokenBtn"
                      size="sm"
                      material="tinted"
                      icon={<KeyRound />}
                      iconPosition="start"
                      onClick={() => setShowTokenBox((v) => !v)}
                      className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white"
                    >
                      粘贴口令 / 选配置文件
                    </GlassButton>
                  </div>
                </div>

                {showTokenBox && (
                  <TokenImportBox
                    compact
                    tokenInput={tokenInput}
                    onTokenInputChange={setTokenInput}
                    onApplyToken={() => void handleApplyToken()}
                    onPickConfigJson={(f) => void handlePickConfigFile(f)}
                    placeholder="粘贴从电脑端「复制连接口令」得到的文本"
                    fileLabel="选配置文件 (.json)"
                  />
                )}

                {cfgNotice && (
                  <div className="text-xs font-semibold text-[var(--lg-jade)]">{cfgNotice}</div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <ServerAuthInputs
                    compact
                    serverUrl={serverUrl}
                    username={username}
                    password={password}
                    onChange={(patch) => {
                      if (patch.serverUrl !== undefined) setServerUrl(patch.serverUrl);
                      if (patch.username !== undefined) setUsername(patch.username);
                      if (patch.password !== undefined) setPassword(patch.password);
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--lg-titanium)]">
                    手机/iPad 抓包代理地址（Wi-Fi 代理→自动 填入）：
                    <code className="px-1.5 py-0.5 rounded bg-[var(--lg-surface)] text-[var(--lg-ink)]">
                      {pacUrl}
                    </code>
                  </span>
                  <GlassButton
                    type="submit"
                    size="md"
                    material="tinted"
                    disabled={syncing}
                    icon={<RefreshCw className={syncing ? 'animate-spin' : ''} />}
                    iconPosition="start"
                    className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)]"
                  >
                    {syncing ? '正在同步…' : '保存并立即同步'}
                  </GlassButton>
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
                <input
                  ref={dataFileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                <GlassButton
                  size="md"
                  material="tinted"
                  icon={<Upload />}
                  iconPosition="start"
                  onClick={() => dataFileInputRef.current?.click()}
                  className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white"
                >
                  选择数据文件 (.json)
                </GlassButton>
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
                <GlassTabs
                  aria-label="明暗模式"
                  size={isNarrow ? 'sm' : 'md'}
                  value={effectiveTheme}
                  onValueChange={(v) => setThemeMode(v)}
                  className="w-full grid grid-cols-2"
                  options={[
                    { value: 'light', label: isNarrow ? '浅色模式' : '浅色模式（推荐日间）' },
                    { value: 'dark', label: isNarrow ? '深色模式' : '深色模式（护眼夜间）' },
                  ]}
                />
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
                        aria-pressed={active}
                        onClick={() => setThemeSeed(seed.id)}
                        className={`rounded-full text-xs lg-interactive cursor-pointer border ${
                          active
                            ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] border-[var(--lg-accent-ring)] font-semibold'
                            : 'bg-[var(--lg-surface)] border-[var(--lg-hair)] font-medium text-[var(--lg-ink)]'
                        }`}
                      >
                        <CharacterChip
                          name={seed.name}
                          colorCode={seed.color}
                          dotSize="w-3.5 h-3.5 ring-1 ring-black/15"
                          className="px-3 py-1.5"
                        />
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
              <GlassButton
                size="md"
                material="tinted"
                icon={<ArrowLeft />}
                iconPosition="start"
                onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
                className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white"
              >
                上一步
              </GlassButton>
            )}

            {step < 2 ? (
              <GlassButton
                id="onboardingNextBtn"
                size="md"
                material="tinted"
                icon={<ArrowRight />}
                iconPosition="end"
                onClick={() => setStep((s) => (s + 1) as 0 | 1 | 2)}
                className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)]"
              >
                下一步
              </GlassButton>
            ) : (
              <GlassButton
                id="onboardingFinishBtn"
                size="md"
                material="tinted"
                onClick={() => closeOnboarding(true)}
                className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)]"
              >
                完成并开始使用
              </GlassButton>
            )}
          </div>
        </div>
    </dialog>
  );
}
