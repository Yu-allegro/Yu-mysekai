import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FolderOpen,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { Checkbox } from '@/components/liquid-glass/controls/Checkbox';
import { SecretInput, ServerAuthInputs, TokenImportBox } from '../components/ui';
import { getRegionHarukiConfig, patchRegionHarukiConfig } from '../lib/harukiUpload';
import { useApp } from '../context/AppContext';
import {
  decodeConfigToken,
  encodeConfigToken,
  mergeImportedConfig,
  parseServerJsonObject,
} from '../lib/configImport';
import { platformAPI, resolveManifestUrl } from '../lib/platform';
import { formatBeijingTime, formatStateTimeFull } from '../lib/timeFormat';
import type { AppConfig, HarukiUploadResult, UpdateCheckResult } from '../types/mysekai';

export function SyncView() {
  const {
    region,
    config,
    saveConfig,
    runtimeInfo,
    refreshRuntimeInfo,
    masterVersions,
    mysekai,
    lastSyncResult,
    syncing,
    triggerSync,
    importJsonState,
  } = useApp();

  const [form, setForm] = useState<AppConfig>(config);
  const regionName = region === 'jp' ? '日服' : '国服';
  const haruki = getRegionHarukiConfig(form, region);
  const legacyJpElectron =
    runtimeInfo?.platform === 'electron' &&
    region === 'jp' &&
    !runtimeInfo.capabilities?.jpHarukiUpload;
  const [showHarukiCode, setShowHarukiCode] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [syncFeedback, setSyncFeedback] = useState<'idle' | 'ok' | 'err'>('idle');
  const [syncSaveError, setSyncSaveError] = useState('');
  const [showTokenPaste, setShowTokenPaste] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [persistImport, setPersistImport] = useState(true);
  const [importMsg, setImportMsg] = useState('');
  const [uploadingHaruki, setUploadingHaruki] = useState(false);
  const [harukiUploadNotice, setHarukiUploadNotice] = useState<HarukiUploadResult | null>(null);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheck, setUpdateCheck] = useState<UpdateCheckResult | null>(null);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateNotice, setUpdateNotice] = useState('');
  const dataFileInputRef = useRef<HTMLInputElement>(null);
  const timersRef = useRef<Set<number>>(new Set());

  const scheduleTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  };

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    setForm(config);
  }, [config]);

  useEffect(() => {
    setSyncFeedback('idle');
    setSyncSaveError('');
  }, [form.serverUrl, form.username, form.password]);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await saveConfig(form);
    setSavedNotice('配置已保存在本地设备');
    scheduleTimer(() => setSavedNotice(''), 2500);
  };

  const handleSync = async () => {
    setSyncSaveError('');
    try {
      await saveConfig(form);
    } catch (err) {
      setSyncSaveError(`保存配置失败，未能开始同步：${err instanceof Error ? err.message : String(err)}`);
      setSyncFeedback('err');
      scheduleTimer(() => setSyncFeedback('idle'), 2400);
      return;
    }
    const res = await triggerSync(form);
    if (!res.ok) {
      if (res.error === '已切换数据，本次同步结果已忽略') return;
      setSyncFeedback('err');
    } else {
      setSyncFeedback('ok');
    }
    scheduleTimer(() => setSyncFeedback('idle'), 2400);
  };

  const handleImportServerJson = async () => {
    const res = await platformAPI.importServerJson();
    if (res.canceled) return;
    if (!res.ok) {
      setSavedNotice(`读取失败：${res.error}`);
      return;
    }
    const next: AppConfig = {
      ...form,
      serverUrl: res.serverUrl || form.serverUrl,
      username: res.username || form.username,
      password: res.password || form.password,
    };
    setForm(next);
    await saveConfig(next);
    setSavedNotice('已从本机配置文件导入服务器连接信息并保存');
    scheduleTimer(() => setSavedNotice(''), 3500);
  };

  const handleCopyToken = async () => {
    const token = encodeConfigToken(form);
    try {
      await navigator.clipboard.writeText(token);
      setSavedNotice('已复制连接口令（含密码与上传码，仅限发给自己的设备，切勿公开）');
    } catch {
      setTokenInput(token);
      setShowTokenPaste(true);
      setSavedNotice('当前环境不支持自动剪贴板，请在下方输入框手动复制口令');
    }
    scheduleTimer(() => setSavedNotice(''), 4000);
  };

  const handleApplyToken = async () => {
    try {
      const next = mergeImportedConfig(form, decodeConfigToken(tokenInput));
      setForm(next);
      await saveConfig(next);
      setTokenInput('');
      setShowTokenPaste(false);
      setSavedNotice('已填入连接口令中的服务器信息并保存');
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePickConfigJson = async (file: File) => {
    try {
      const next = mergeImportedConfig(form, parseServerJsonObject(JSON.parse(await file.text())));
      setForm(next);
      await saveConfig(next);
      setShowTokenPaste(false);
      setSavedNotice(`已从 ${file.name} 填入配置并保存`);
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      importJsonState(parsed, persistImport);
      setImportMsg(
        `已导入 ${file.name}（${persistImport ? '已保存，下次打开仍保留' : '仅本次查看，关闭后不保存'}）`,
      );
    } catch (err) {
      setImportMsg(
        err instanceof Error && err.message.includes('不包含有效')
          ? err.message
          : '无法读取该文件，请确认选择的是有效的游戏数据文件（.json）',
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCheckUpdate = async () => {
    await saveConfig(form);
    setCheckingUpdate(true);
    setUpdateNotice('');
    try {
      const res = await platformAPI.checkUpdate(form);
      setUpdateCheck(res);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyWebOta = async () => {
    if (!updateCheck?.manifest) return;
    setApplyingUpdate(true);
    setUpdateNotice('正在下载并验证在线更新包…');
    try {
      const res = await platformAPI.applyWebUpdate(form, updateCheck.manifest);
      if (res.ok) {
        setUpdateNotice(`已更新至 v${res.version}，正在重新加载…`);
        await refreshRuntimeInfo();
        scheduleTimer(() => window.location.reload(), 600);
      } else {
        setUpdateNotice(`在线更新失败：${res.error || '请稍后重试'}`);
      }
    } finally {
      setApplyingUpdate(false);
    }
  };

  const handleInstallShell = async () => {
    if (!updateCheck?.manifest) return;
    setApplyingUpdate(true);
    setUpdateNotice('正在下载新版安装包并验证文件完整性…');
    try {
      const res = await platformAPI.downloadShellUpdate(form, updateCheck.manifest);
      if (res.ok) {
        setUpdateNotice(
          res.filePath ? `已打开安装程序：${res.filePath}` : '已调起系统安装界面',
        );
      } else {
        setUpdateNotice(`下载安装失败：${res.error || '请稍后重试'}`);
      }
    } finally {
      setApplyingUpdate(false);
    }
  };

  const handleResetOta = async () => {
    await platformAPI.resetOta();
    await refreshRuntimeInfo();
    setUpdateNotice('已恢复到安装时的初始版本，正在重新加载…');
    scheduleTimer(() => window.location.reload(), 500);
  };

  const handleUploadHarukiNow = async () => {
    await saveConfig(form);
    setUploadingHaruki(true);
    setHarukiUploadNotice(null);
    try {
      const res = await platformAPI.uploadSuiteToHaruki(form, { force: true, region });
      setHarukiUploadNotice(res);
    } finally {
      setUploadingHaruki(false);
    }
  };

  const manifestPreview = resolveManifestUrl(form);
  const shellTarget =
    runtimeInfo?.platform === 'capacitor'
      ? updateCheck?.manifest?.shells?.android
      : updateCheck?.manifest?.shells?.win;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 safe-scroll-view">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Card 1: Server HTTP Sync */}
        <section className="lg-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--lg-ink)]">
                服务器一键同步 · {regionName}
              </h2>
              <p className="text-xs text-[var(--lg-titanium)] mt-0.5">
                国服和日服共用服务器地址和登录账号。存档缓存、地图筛选偏好和 Haruki 上传设置按区服分别保存。
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              {runtimeInfo?.platform === 'electron' && (
                <button
                  type="button"
                  id="syncImportServerJsonBtn"
                  onClick={() => void handleImportServerJson()}
                  title="选择已配置好的服务器配置文件自动填入"
                  className="w-full sm:w-auto lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-9 max-sm:min-h-10 px-3"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  读取本机配置
                </button>
              )}
              <button
                type="button"
                id="syncCopyTokenBtn"
                onClick={() => void handleCopyToken()}
                title="生成一段连接口令，粘贴到手机端即可免手动输入完成配置"
                className="w-full sm:w-auto lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-9 max-sm:min-h-10 px-3"
              >
                <Copy className="w-3.5 h-3.5" />
                复制连接口令
              </button>
              <button
                type="button"
                id="syncPasteTokenBtn"
                onClick={() => setShowTokenPaste((v) => !v)}
                className="w-full sm:w-auto lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-9 max-sm:min-h-10 px-3"
              >
                <KeyRound className="w-3.5 h-3.5" />
                导入口令 / 文件
              </button>
              {runtimeInfo?.platform === 'electron' && (
                <button
                  type="button"
                  onClick={() => void platformAPI.openArchiveDir()}
                  className="w-full sm:w-auto lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-9 max-sm:min-h-10 px-3"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  打开数据目录
                </button>
              )}
            </div>
          </div>

          {showTokenPaste && (
            <TokenImportBox
              tokenInput={tokenInput}
              onTokenInputChange={setTokenInput}
              onApplyToken={() => void handleApplyToken()}
              onPickConfigJson={(f) => void handlePickConfigJson(f)}
              placeholder="粘贴从其他设备复制的连接口令，或点击右侧选择配置文件"
              fileLabel="选择连接配置文件"
            />
          )}

          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ServerAuthInputs
              serverUrl={form.serverUrl}
              username={form.username}
              password={form.password}
              onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
            />

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[var(--lg-hair)]">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-6 gap-y-2.5">
                {runtimeInfo?.platform === 'electron' && (
                  <Checkbox
                    size="sm"
                    shape="circle"
                    checked={form.archiveSuite}
                    onChange={(checked) => setForm({ ...form, archiveSuite: checked })}
                    label="同步时在电脑本地备份一份完整游戏存档"
                  />
                )}

                <Checkbox
                  size="sm"
                  shape="circle"
                  checked={haruki.harukiAutoUpload}
                  disabled={legacyJpElectron}
                  onChange={(checked) => setForm(patchRegionHarukiConfig(form, region, { harukiAutoUpload: checked }))}
                  label="同步后自动上传游戏存档到 Haruki 工具箱"
                  description={
                    legacyJpElectron
                      ? '请先在下方升级桌面客户端后再开启日服自动上传'
                      : haruki.harukiAutoUpload && !haruki.harukiUploadCode.trim()
                        ? '需在下方填写 Haruki 上传码'
                        : undefined
                  }
                />
              </div>

              <div className="w-full sm:w-auto flex items-center justify-start sm:justify-end gap-2.5 flex-nowrap sm:ml-auto">
                <button
                  type="submit"
                  className="lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-10 px-4"
                >
                  <Save className="w-4 h-4" />
                  保存配置
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSync}
                  className="lg-btn-primary h-10 px-5 rounded-full text-sm! font-semibold! inline-flex items-center justify-center gap-2 lg-interactive cursor-pointer"
                >
                  {syncing || syncFeedback !== 'ok' ? (
                    <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {syncing ? '同步中…' : syncFeedback === 'ok' ? '已同步' : syncFeedback === 'err' ? '失败，重试' : '立即同步'}
                </button>
              </div>
            </div>
          </form>

          {(savedNotice || syncSaveError || lastSyncResult) && (
            <div className="lg-tile rounded-2xl p-3.5 text-xs space-y-1">
              {syncSaveError && (
                <div className="text-[var(--lg-ember)] font-semibold">{syncSaveError}</div>
              )}
              {savedNotice && (
                <div className="text-[var(--lg-jade)] font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {savedNotice}
                </div>
              )}
              {lastSyncResult && (
                <div className={lastSyncResult.ok ? 'text-[var(--lg-jade)] font-medium' : 'text-[var(--lg-ember)] font-semibold'}>
                  {lastSyncResult.ok
                    ? `同步成功！当前数据时间：${formatStateTimeFull(mysekai) || '刚刚'}${
                        lastSyncResult.suitePath ? ` · 已本地备份：${lastSyncResult.suitePath}` : ''
                      }`
                    : `同步失败：${lastSyncResult.error}`}
                </div>
              )}
              {lastSyncResult?.harukiUpload && (
                <div
                  className={
                    lastSyncResult.harukiUpload.status === 'error'
                      ? 'text-[var(--lg-ember)]'
                      : lastSyncResult.harukiUpload.status === 'skipped'
                        ? 'text-[var(--lg-titanium)]'
                        : 'text-[var(--lg-jade)]'
                  }
                >
                  Haruki 上传：{lastSyncResult.harukiUpload.message}
                  {lastSyncResult.harukiUpload.uid ? `（游戏 ID ${lastSyncResult.harukiUpload.uid}` : ''}
                  {lastSyncResult.harukiUpload.bytes
                    ? ` · ${(lastSyncResult.harukiUpload.bytes / 1048576).toFixed(2)} MB`
                    : ''}
                  {lastSyncResult.harukiUpload.uid ? '）' : ''}
                </div>
              )}
              {lastSyncResult?.metaText && (
                <div className="text-[var(--lg-titanium-2)] font-mono text-[11px] whitespace-pre-wrap">
                  {lastSyncResult.metaText}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Card 2: Local Import + Haruki */}
        <section className="lg-card rounded-3xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--lg-ink)]">
              手动导入数据与 Haruki 工具箱 · {regionName}
            </h2>
            <p className="text-xs text-[var(--lg-titanium)] mt-0.5">
              支持导入本地保存的烤森数据文件，或从 Haruki 工具箱下载的数据文件（.json）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={dataFileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileImport}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => dataFileInputRef.current?.click()}
              className="lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-10 px-4"
            >
              <Upload className="w-4 h-4" />
              选择游戏存档文件
            </button>

            <Checkbox
              size="sm"
              shape="circle"
              checked={persistImport}
              onChange={setPersistImport}
              label="记住导入的数据（下次打开仍保留）"
            />

            {importMsg && <span className="text-xs text-[var(--lg-jade)] font-semibold">{importMsg}</span>}
          </div>

          <div className="pt-3.5 border-t border-[var(--lg-hair)] space-y-2.5 text-xs">
            <div>
              <div className="font-semibold text-[var(--lg-ink)]">
                上传存档到 Haruki 工具箱（使用上传码，全平台通用）
              </div>
              <p className="text-[var(--lg-titanium)] mt-0.5">
                在 Haruki 工具箱「上传数据 → iOS 模块」复制上传码。请先绑定{regionName}游戏账号。自动上传仅在存档发生变化时进行。
              </p>
            </div>

            {legacyJpElectron && (
              <div className="rounded-xl px-3 py-2 bg-[var(--lg-amber-wash)] text-[var(--lg-amber)] font-semibold">
                当前电脑客户端版本较旧，暂不支持保存日服上传设置或上传日服存档。请先在下方「应用内自更新」下载安装新版桌面客户端。
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex-1 min-w-[220px] max-w-md">
                <SecretInput
                  value={haruki.harukiUploadCode}
                  onChange={(harukiUploadCode) => setForm(patchRegionHarukiConfig(form, region, { harukiUploadCode }))}
                  shown={showHarukiCode}
                  onToggleShown={() => setShowHarukiCode((v) => !v)}
                  placeholder="粘贴 Haruki 上传码（加密保存）"
                  autoComplete="off"
                  toggleAriaLabel="显示或隐藏 Haruki 上传码"
                  inputClassName="w-full h-10 pl-3.5 pr-11 rounded-xl text-sm! lg-tile border border-[var(--lg-hair)] text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] focus:bg-[var(--lg-surface)] focus:border-[var(--lg-accent)] transition"
                  iconClassName="w-4 h-4"
                />
              </div>

              <input
                type="text"
                inputMode="numeric"
                disabled={legacyJpElectron}
                aria-label={`${regionName}游戏 ID（选填）`}
                placeholder={`${regionName}游戏 ID（选填，默认自动识别）`}
                value={haruki.harukiUid}
                onChange={(e) => setForm(patchRegionHarukiConfig(form, region, { harukiUid: e.target.value.trim() }))}
                className="flex-1 min-w-[220px] max-w-md h-11 sm:h-10 px-3.5 rounded-xl text-sm lg-tile border border-[var(--lg-hair)] focus:border-[var(--lg-accent)] disabled:opacity-50"
              />

              <button
                type="button"
                onClick={() => void handleUploadHarukiNow()}
                disabled={uploadingHaruki || legacyJpElectron}
                className="lg-btn-primary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-10 px-4 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${uploadingHaruki ? 'animate-spin' : ''}`} />
                {uploadingHaruki ? '正在上传…' : '立即上传存档到 Haruki'}
              </button>
            </div>

            {harukiUploadNotice && (
              <div
                className={`rounded-xl px-3 py-2 font-semibold ${
                  harukiUploadNotice.status === 'error'
                    ? 'bg-[var(--lg-ember-wash)] text-[var(--lg-ember)]'
                    : harukiUploadNotice.status === 'skipped'
                      ? 'lg-tile text-[var(--lg-titanium)]'
                      : 'bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]'
                }`}
              >
                {harukiUploadNotice.message}
                {harukiUploadNotice.uid ? `（游戏 ID ${harukiUploadNotice.uid}` : ''}
                {harukiUploadNotice.bytes
                  ? ` · ${(harukiUploadNotice.bytes / 1048576).toFixed(2)} MB`
                  : ''}
                {harukiUploadNotice.uid ? '）' : ''}
              </div>
            )}
          </div>
        </section>

        {/* Card 3: Dual-Layer Self-Update */}
        <section className="lg-card rounded-3xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--lg-ink)]">
              应用内自更新（在线更新与新版安装）
            </h2>
            <p className="text-xs text-[var(--lg-titanium)] mt-0.5">
              常规界面与游戏资料可直接在线更新（免重装）；仅底层升级时才需下载新版安装包
            </p>
          </div>

          {/* Concentric 3-Tile Version Spec Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                label: `${regionName}资料版本`,
                value: masterVersions?.data_version ? `v${masterVersions.data_version}` : '默认资料',
              },
              {
                label: '应用主体',
                value: `v${runtimeInfo?.shellVersion || '1.0.0'}`,
              },
              {
                label: '界面与数据',
                value: `v${runtimeInfo?.webVersion || '1.0.0'}`,
                note: runtimeInfo?.otaActive ? '· 在线更新版' : '· 初始内置',
              },
            ].map((tile) => (
              <div key={tile.label} className="lg-tile rounded-2xl px-3.5 py-2.5">
                <div className="text-[11px] font-medium text-[var(--lg-titanium)]">{tile.label}</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--lg-ink)]">
                  {tile.value}
                  {tile.note && (
                    <span className="ml-1.5 text-[11px] font-medium text-[var(--lg-titanium)]">
                      {tile.note}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <details className="text-xs text-[var(--lg-titanium)]">
            <summary className="cursor-pointer font-medium">高级设置：自定义更新源地址</summary>
            <label className="block mt-2">
              留空时使用同步服务器的默认更新源
              <input
                type="url"
                value={form.updateManifestUrl}
                onChange={(e) => setForm({ ...form, updateManifestUrl: e.target.value })}
                placeholder={manifestPreview || '留空即自动使用上方同步服务器的默认更新源'}
                className="mt-1.5 w-full h-10 px-3.5 rounded-xl text-sm! lg-tile border border-[var(--lg-hair)] text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] focus:bg-[var(--lg-surface)] focus:border-[var(--lg-accent)] transition"
              />
            </label>
          </details>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCheckUpdate}
              disabled={checkingUpdate}
              className="lg-btn-primary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-10 px-4"
            >
              <RefreshCw className={`w-4 h-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {checkingUpdate ? '检查中…' : '检查更新'}
            </button>

            {runtimeInfo?.otaActive && (
              <button
                type="button"
                onClick={handleResetOta}
                className="lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-10 px-4"
              >
                <RotateCcw className="w-4 h-4" />
                恢复初始版本
              </button>
            )}
          </div>

          {updateCheck && (
            <div className="lg-tile rounded-2xl p-4 space-y-2.5 text-xs">
              {!updateCheck.ok ? (
                <div className="text-[var(--lg-ember)] font-semibold">
                  检查失败：{updateCheck.error}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-sm tabular-nums text-[var(--lg-ink)]">
                      最新界面版本：v{updateCheck.manifest?.webVersion}
                      {shellTarget ? ` · 最新客户端：v${shellTarget.version}` : ''}
                    </span>
                    <span className="text-[var(--lg-titanium-2)] tabular-nums">
                      {formatBeijingTime(updateCheck.manifest?.releasedAt)}
                    </span>
                  </div>

                  {updateCheck.manifest?.changelog?.length ? (
                    <ul className="list-disc pl-5 space-y-0.5 text-[var(--lg-titanium)]">
                      {updateCheck.manifest.changelog.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {updateCheck.hasWebUpdate ? (
                      <button
                        type="button"
                        onClick={handleApplyWebOta}
                        disabled={applyingUpdate}
                        className="bg-[var(--lg-jade)] text-white lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-10 px-4"
                      >
                        <Download className="w-4 h-4" />
                        立即在线更新 (v{updateCheck.manifest?.webVersion})
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 rounded-full bg-[var(--lg-jade-wash)] text-[var(--lg-jade)] font-semibold">
                        当前已是最新版本
                      </span>
                    )}

                    {updateCheck.hasShellUpdate && shellTarget && (
                      <button
                        type="button"
                        onClick={handleInstallShell}
                        disabled={applyingUpdate}
                        className="bg-[var(--lg-amber)] text-white lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-10 px-4"
                      >
                        <Download className="w-4 h-4" />
                        下载安装新版应用 (v{shellTarget.version})
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {updateNotice && (
            <div className="text-xs font-semibold text-[var(--lg-jade)]">{updateNotice}</div>
          )}
        </section>
      </div>
    </div>
  );
}
