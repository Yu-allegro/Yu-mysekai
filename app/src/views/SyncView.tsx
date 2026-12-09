import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  HelpCircle,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { decodeConfigToken, encodeConfigToken, parseServerJsonObject } from '../lib/configImport';
import { platformAPI, resolveManifestUrl } from '../lib/platform';
import { formatStateTimeFull } from '../lib/timeFormat';
import type { AppConfig, HarukiUploadResult, UpdateCheckResult } from '../types/mysekai';

export function SyncView() {
  const {
    config,
    saveConfig,
    runtimeInfo,
    refreshRuntimeInfo,
    masterVersions,
    mysekai,
    syncing,
    lastSyncResult,
    triggerSync,
    importJsonState,
    openOnboarding,
  } = useApp();

  const [form, setForm] = useState<AppConfig>(config);
  const [showPwd, setShowPwd] = useState(false);
  const [showHarukiCode, setShowHarukiCode] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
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

  useEffect(() => {
    setForm(config);
  }, [config]);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await saveConfig(form);
    setSavedNotice('配置已保存在本地设备');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleSync = async () => {
    await saveConfig(form);
    await triggerSync(form);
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
    setTimeout(() => setSavedNotice(''), 3500);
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
    setTimeout(() => setSavedNotice(''), 4000);
  };

  const handleApplyToken = async () => {
    try {
      const imported = decodeConfigToken(tokenInput);
      const next: AppConfig = {
        ...form,
        ...(imported.serverUrl ? { serverUrl: imported.serverUrl } : {}),
        ...(imported.username !== undefined ? { username: imported.username } : {}),
        ...(imported.password !== undefined ? { password: imported.password } : {}),
        ...(imported.updateManifestUrl ? { updateManifestUrl: imported.updateManifestUrl } : {}),
        ...(imported.harukiUid !== undefined ? { harukiUid: imported.harukiUid } : {}),
        ...(imported.harukiAutoUpload !== undefined
          ? { harukiAutoUpload: imported.harukiAutoUpload }
          : {}),
        ...(imported.harukiUploadCode !== undefined
          ? { harukiUploadCode: imported.harukiUploadCode }
          : {}),
      };
      setForm(next);
      await saveConfig(next);
      setTokenInput('');
      setShowTokenPaste(false);
      setSavedNotice('已填入连接口令中的服务器信息并保存');
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePickConfigJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = parseServerJsonObject(JSON.parse(await file.text()));
      const next: AppConfig = {
        ...form,
        ...(imported.serverUrl ? { serverUrl: imported.serverUrl } : {}),
        ...(imported.username !== undefined ? { username: imported.username } : {}),
        ...(imported.password !== undefined ? { password: imported.password } : {}),
      };
      setForm(next);
      await saveConfig(next);
      setShowTokenPaste(false);
      setSavedNotice(`已从 ${file.name} 填入配置并保存`);
    } catch (err) {
      setSavedNotice(err instanceof Error ? err.message : String(err));
    } finally {
      e.target.value = '';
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
    } catch {
      setImportMsg('无法读取该文件，请确认选择的是有效的游戏数据文件（.json）');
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
        setTimeout(() => window.location.reload(), 600);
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
    setTimeout(() => window.location.reload(), 500);
  };

  const handleUploadHarukiNow = async () => {
    await saveConfig(form);
    setUploadingHaruki(true);
    setHarukiUploadNotice(null);
    try {
      const res = await platformAPI.uploadSuiteToHaruki(form, { force: true });
      setHarukiUploadNotice(res);
    } finally {
      setUploadingHaruki(false);
    }
  };

  const uid = (form.harukiUid || '').trim();
  const harukiMysekaiUrl = uid
    ? `https://haruki.seiunx.com/public/cn/mysekai/${encodeURIComponent(uid)}`
    : '#';
  const harukiSuiteUrl = uid
    ? `https://haruki.seiunx.com/public/cn/suite/${encodeURIComponent(uid)}?key=userMysekaiCharacterTalks,upload_time`
    : '#';

  const manifestPreview = resolveManifestUrl(form);
  const shellTarget =
    runtimeInfo?.platform === 'capacitor'
      ? updateCheck?.manifest?.shells?.android
      : updateCheck?.manifest?.shells?.win;

  return (
    <div className="h-full overflow-y-auto px-3 sm:px-6 safe-scroll-view pt-2">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Card 1: Server HTTP Sync */}
        <section className="rounded-3xl p-5 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center">
                <CloudDownload className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold">服务器一键同步</h2>
                <p className="text-xs text-[var(--md-on-surface-variant)]">
                  一键从服务器获取最新烤森进度；账号密码仅加密保存在本机，不会外传
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {runtimeInfo?.platform === 'electron' && (
                <button
                  type="button"
                  id="syncImportServerJsonBtn"
                  onClick={() => void handleImportServerJson()}
                  title="选择已配置好的服务器配置文件自动填入"
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] hover:brightness-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  读取本机配置文件
                </button>
              )}
              <button
                type="button"
                id="syncCopyTokenBtn"
                onClick={() => void handleCopyToken()}
                title="生成一段连接口令，粘贴到手机端即可免手动输入完成配置"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                复制连接口令
              </button>
              <button
                type="button"
                id="syncPasteTokenBtn"
                onClick={() => setShowTokenPaste((v) => !v)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                导入连接口令 / 文件
              </button>
              <button
                type="button"
                onClick={openOnboarding}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 flex items-center gap-1.5 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                新手引导
              </button>
              {runtimeInfo?.platform === 'electron' && (
                <button
                  type="button"
                  onClick={() => void platformAPI.openArchiveDir()}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  打开数据目录
                </button>
              )}
            </div>
          </div>

          {showTokenPaste && (
            <div className="rounded-2xl p-3 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="粘贴从其他设备复制的连接口令，或点击右侧选择配置文件"
                className="flex-1 min-w-[220px] h-9 px-3 rounded-xl bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
              <button
                type="button"
                onClick={() => void handleApplyToken()}
                className="h-9 px-4 rounded-xl font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] cursor-pointer"
              >
                填入配置
              </button>
              <label className="h-9 px-3 rounded-xl font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center cursor-pointer">
                选择配置文件 (.json)
                <input type="file" accept=".json" onChange={handlePickConfigJson} className="hidden" />
              </label>
            </div>
          )}

          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block sm:col-span-2">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                服务器地址
              </span>
              <input
                type="url"
                value={form.serverUrl}
                onChange={(e) => setForm({ ...form, serverUrl: e.target.value })}
                placeholder="例如 http://192.168.1.10:8000"
                className="mt-1 w-full h-10 px-3 rounded-xl text-sm bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                同步账号
              </span>
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="填写服务器访问账号"
                autoComplete="username"
                className="mt-1 w-full h-10 px-3 rounded-xl text-sm bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                同步密码
              </span>
              <div className="relative mt-1">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="填写访问密码（仅保存在本机）"
                  autoComplete="current-password"
                  className="w-full h-10 pl-3 pr-10 rounded-xl text-sm bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label="显示或隐藏密码"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--md-on-surface-variant)] cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.archiveSuite}
                    onChange={(e) => setForm({ ...form, archiveSuite: e.target.checked })}
                  />
                  <span>同步时在电脑本地备份一份完整游戏存档（仅电脑端）</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.harukiAutoUpload}
                    onChange={(e) => setForm({ ...form, harukiAutoUpload: e.target.checked })}
                  />
                  <span>
                    同步后自动上传游戏存档到 Haruki 工具箱
                    {form.harukiAutoUpload && !form.harukiUploadCode.trim() && (
                      <span className="ml-1 text-[var(--md-warn)]">(需在下方填写上传码)</span>
                    )}
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  保存配置
                </button>
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing}
                  className="px-5 py-2 rounded-2xl text-xs font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-105 flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? '正在同步…' : '立即同步最新数据'}
                </button>
              </div>
            </div>
          </form>

          {(savedNotice || lastSyncResult) && (
            <div className="rounded-2xl p-3 text-xs bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] space-y-1">
              {savedNotice && (
                <div className="text-[var(--md-ok)] font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {savedNotice}
                </div>
              )}
              {lastSyncResult && (
                <div className={lastSyncResult.ok ? 'text-[var(--md-ok)]' : 'text-[var(--md-danger)]'}>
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
                      ? 'text-[var(--md-danger)]'
                      : lastSyncResult.harukiUpload.status === 'skipped'
                        ? 'text-[var(--md-on-surface-variant)]'
                        : 'text-[var(--md-ok)]'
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
                <div className="text-[var(--md-on-surface-variant)] font-mono text-[11px] whitespace-pre-wrap">
                  {lastSyncResult.metaText}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Card 2: Local Import + Haruki */}
        <section className="rounded-3xl p-5 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold">手动导入数据与 Haruki 工具箱</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              支持导入本地保存的烤森数据文件，或从 Haruki 工具箱下载的数据文件（.json）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              选择数据文件 (.json)
              <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)] cursor-pointer">
              <input
                type="checkbox"
                checked={persistImport}
                onChange={(e) => setPersistImport(e.target.checked)}
              />
              <span>记住导入的数据（下次打开仍保留）</span>
            </label>

            {importMsg && <span className="text-xs text-[var(--md-primary)] font-semibold">{importMsg}</span>}
          </div>

          <div className="pt-3 border-t border-[var(--md-outline-variant)] space-y-2.5 text-xs">
            <div>
              <div className="font-bold text-[var(--md-on-surface)]">
                上传存档到 Haruki 工具箱（使用上传码，全平台通用）
              </div>
              <p className="text-[var(--md-on-surface-variant)] mt-0.5">
                在 Haruki 工具箱「上传数据 → iOS 模块」复制上传码（国服账号需先在 Haruki 绑定）；仅当存档有变化时才上传，自动避免重复提交
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <input
                  type={showHarukiCode ? 'text' : 'password'}
                  value={form.harukiUploadCode}
                  onChange={(e) => setForm({ ...form, harukiUploadCode: e.target.value })}
                  placeholder="粘贴 Haruki 上传码（仅加密保存在本机）"
                  autoComplete="off"
                  className="w-full h-9 pl-3 pr-9 rounded-xl text-xs bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowHarukiCode((v) => !v)}
                  aria-label="显示或隐藏 Haruki 上传码"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--md-on-surface-variant)] cursor-pointer"
                >
                  {showHarukiCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleUploadHarukiNow()}
                disabled={uploadingHaruki}
                className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-105 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${uploadingHaruki ? 'animate-spin' : ''}`} />
                {uploadingHaruki ? '正在上传…' : '立即上传存档到 Haruki'}
              </button>
            </div>

            {harukiUploadNotice && (
              <div
                className={`rounded-xl px-3 py-2 font-semibold ${
                  harukiUploadNotice.status === 'error'
                    ? 'bg-[var(--md-danger-container,rgba(220,38,38,0.1))] text-[var(--md-danger)]'
                    : harukiUploadNotice.status === 'skipped'
                      ? 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]'
                      : 'bg-[var(--md-ok-container)] text-[var(--md-ok)]'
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

          <div className="pt-3 border-t border-[var(--md-outline-variant)] flex flex-wrap items-center gap-2.5 text-xs">
            <span className="text-[var(--md-on-surface-variant)] font-semibold">
              在浏览器查看 Haruki 公开数据（国服）：
            </span>
            <input
              type="text"
              value={form.harukiUid}
              onChange={(e) => setForm({ ...form, harukiUid: e.target.value })}
              placeholder="输入国服数字 ID（UID）"
              className="h-8 px-2.5 w-44 rounded-xl bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
            />
            <a
              href={harukiMysekaiUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 font-semibold ${
                uid
                  ? 'text-[var(--md-primary)] hover:underline'
                  : 'text-[var(--md-on-surface-variant)] pointer-events-none opacity-60'
              }`}
            >
              烤森数据 (.json) <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={harukiSuiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 font-semibold ${
                uid
                  ? 'text-[var(--md-primary)] hover:underline'
                  : 'text-[var(--md-on-surface-variant)] pointer-events-none opacity-60'
              }`}
            >
              对话进度 (.json) <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </section>

        {/* Card 3: Dual-Layer Self-Update */}
        <section className="rounded-3xl p-5 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">应用内自更新（在线更新与新版安装）</h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                常规界面与游戏资料可直接在线更新（免重装）；仅底层升级时才需下载新版安装包
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {masterVersions?.data_version && (
                <span className="px-2.5 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-semibold">
                  游戏资料 v{masterVersions.data_version}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-[var(--md-surface-container)] font-semibold">
                客户端 v{runtimeInfo?.shellVersion || '1.0.0'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-bold">
                界面与数据 v{runtimeInfo?.webVersion || '1.0.0'}
                {runtimeInfo?.otaActive ? '（在线更新版）' : '（初始内置）'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[240px]">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                自定义更新源地址（通常留空，默认跟随上方同步服务器）
              </span>
              <input
                type="url"
                value={form.updateManifestUrl}
                onChange={(e) => setForm({ ...form, updateManifestUrl: e.target.value })}
                placeholder={manifestPreview || '留空即自动使用上方同步服务器的默认更新源'}
                className="mt-1 w-full h-10 px-3 rounded-xl text-sm bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
            </label>

            <button
              type="button"
              onClick={handleCheckUpdate}
              disabled={checkingUpdate}
              className="h-10 px-4 rounded-2xl text-xs font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-105 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {checkingUpdate ? '检查中…' : '检查更新'}
            </button>

            {runtimeInfo?.otaActive && (
              <button
                type="button"
                onClick={handleResetOta}
                className="h-10 px-3.5 rounded-2xl text-xs font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                恢复初始版本
              </button>
            )}
          </div>

          {updateCheck && (
            <div className="rounded-2xl p-4 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] space-y-2.5 text-xs">
              {!updateCheck.ok ? (
                <div className="text-[var(--md-danger)] font-semibold">
                  检查失败：{updateCheck.error}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-sm">
                      最新界面版本：v{updateCheck.manifest?.webVersion}
                      {shellTarget ? ` · 最新客户端：v${shellTarget.version}` : ''}
                    </span>
                    <span className="text-[var(--md-on-surface-variant)]">
                      {updateCheck.manifest?.releasedAt || ''}
                    </span>
                  </div>

                  {updateCheck.manifest?.changelog?.length ? (
                    <ul className="list-disc pl-5 space-y-0.5 text-[var(--md-on-surface-variant)]">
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
                        className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-ok)] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        立即在线更新 (v{updateCheck.manifest?.webVersion})
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl bg-[var(--md-ok-container)] text-[var(--md-ok)] font-semibold">
                        当前已是最新版本
                      </span>
                    )}

                    {updateCheck.hasShellUpdate && shellTarget && (
                      <button
                        type="button"
                        onClick={handleInstallShell}
                        disabled={applyingUpdate}
                        className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-warn)] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        下载安装新版应用 (v{shellTarget.version})
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {updateNotice && (
            <div className="text-xs font-semibold text-[var(--md-primary)]">{updateNotice}</div>
          )}
        </section>
      </div>
    </div>
  );
}
