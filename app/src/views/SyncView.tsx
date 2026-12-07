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
    setSavedNotice('已从本机 server.json 载入 assets_http 凭据并保存');
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleCopyToken = async () => {
    const token = encodeConfigToken(form);
    try {
      await navigator.clipboard.writeText(token);
      setSavedNotice('已复制配置口令（含服务器密码与 Haruki 上传码，仅限发给自己设备，勿公开）');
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
      setSavedNotice('已应用配置口令并保存到本机');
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
      setSavedNotice(`已从 ${file.name} 导入并保存配置`);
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
        `已导入 ${file.name}（${persistImport ? '已写入本地缓存' : '仅内存临时查看'}）`,
      );
    } catch (err) {
      setImportMsg(`JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`);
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
    setUpdateNotice('正在下载并校验前端热更新包…');
    try {
      const res = await platformAPI.applyWebUpdate(form, updateCheck.manifest);
      if (res.ok) {
        setUpdateNotice(`已热更新至 v${res.version}，正在刷新界面…`);
        await refreshRuntimeInfo();
        setTimeout(() => window.location.reload(), 600);
      } else {
        setUpdateNotice(`热更新失败: ${res.error || '未知错误'}`);
      }
    } finally {
      setApplyingUpdate(false);
    }
  };

  const handleInstallShell = async () => {
    if (!updateCheck?.manifest) return;
    setApplyingUpdate(true);
    setUpdateNotice('正在下载安装包并校验 SHA-256…');
    try {
      const res = await platformAPI.downloadShellUpdate(form, updateCheck.manifest);
      if (res.ok) {
        setUpdateNotice(
          res.filePath ? `已打开安装程序：${res.filePath}` : '已调起系统安装界面',
        );
      } else {
        setUpdateNotice(`下载安装失败: ${res.error || '未知错误'}`);
      }
    } finally {
      setApplyingUpdate(false);
    }
  };

  const handleResetOta = async () => {
    await platformAPI.resetOta();
    await refreshRuntimeInfo();
    setUpdateNotice('已回滚到安装包内置前端资源，正在重载…');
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
                  替代旧版拉取脚本，凭据仅保存在本机设备（Electron 使用系统密钥链加密）
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {runtimeInfo?.platform === 'electron' && (
                <button
                  type="button"
                  id="syncImportServerJsonBtn"
                  onClick={() => void handleImportServerJson()}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] hover:brightness-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  读取 server.json
                </button>
              )}
              <button
                type="button"
                id="syncCopyTokenBtn"
                onClick={() => void handleCopyToken()}
                title="生成包含服务器地址、web_auth 与 Haruki 上传设置的口令，便于粘贴到手机 APK"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                复制配置口令
              </button>
              <button
                type="button"
                id="syncPasteTokenBtn"
                onClick={() => setShowTokenPaste((v) => !v)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                导入配置口令/文件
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
                placeholder="粘贴 mysekai-cfg:... 配置口令，或直接选择 server.json 文件"
                className="flex-1 min-w-[220px] h-9 px-3 rounded-xl bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
              <button
                type="button"
                onClick={() => void handleApplyToken()}
                className="h-9 px-4 rounded-xl font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] cursor-pointer"
              >
                应用口令
              </button>
              <label className="h-9 px-3 rounded-xl font-semibold bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] inline-flex items-center cursor-pointer">
                选择 server.json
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
                placeholder="http://your-server:8000"
                className="mt-1 w-full h-10 px-3 rounded-xl text-sm bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                web_auth 用户名
              </span>
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="服务器 /opt/mitm/web_auth 用户名"
                autoComplete="username"
                className="mt-1 w-full h-10 px-3 rounded-xl text-sm bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] outline-none focus:border-[var(--md-primary)]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                web_auth 密码
              </span>
              <div className="relative mt-1">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="输入密码（不写入安装包）"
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
                  <span>同步时顺带留档 `suite-latest.bin`（仅桌面端）</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.harukiAutoUpload}
                    onChange={(e) => setForm({ ...form, harukiAutoUpload: e.target.checked })}
                  />
                  <span>
                    同步时自动上传 Suite 到 Haruki 工具箱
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
                  {syncing ? '正在拉取…' : '立即同步最新数据'}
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
                        lastSyncResult.suitePath ? ` · 已留档 ${lastSyncResult.suitePath}` : ''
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
                  Haruki Suite：{lastSyncResult.harukiUpload.message}
                  {lastSyncResult.harukiUpload.uid ? `（UID ${lastSyncResult.harukiUpload.uid}` : ''}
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
            <h2 className="text-base font-bold">本地 JSON 导入与 Haruki 工具箱</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              支持导入完整 `mysekai-state.json` 或仅含蓝图/对话字段的 Haruki Suite JSON
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="px-4 py-2 rounded-2xl text-xs font-bold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              选择 JSON 文件导入
              <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)] cursor-pointer">
              <input
                type="checkbox"
                checked={persistImport}
                onChange={(e) => setPersistImport(e.target.checked)}
              />
              <span>写入本地离线缓存</span>
            </label>

            {importMsg && <span className="text-xs text-[var(--md-primary)] font-semibold">{importMsg}</span>}
          </div>

          <div className="pt-3 border-t border-[var(--md-outline-variant)] space-y-2.5 text-xs">
            <div>
              <div className="font-bold text-[var(--md-on-surface)]">
                Haruki 工具箱自动上传（iOS 上传码通道）
              </div>
              <p className="text-[var(--md-on-surface-variant)] mt-0.5">
                在 Haruki 工具箱「上传数据 → iOS 模块」复制上传码，国服账号需先在 Haruki 绑定；有新抓包才上传，自动 SHA-256 去重
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <input
                  type={showHarukiCode ? 'text' : 'password'}
                  value={form.harukiUploadCode}
                  onChange={(e) => setForm({ ...form, harukiUploadCode: e.target.value })}
                  placeholder="粘贴 Haruki iOS 上传码（本机加密保存）"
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
                {uploadingHaruki ? '正在上传…' : '立即上传当前 Suite 到 Haruki'}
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
                {harukiUploadNotice.uid ? `（UID ${harukiUploadNotice.uid}` : ''}
                {harukiUploadNotice.bytes
                  ? ` · ${(harukiUploadNotice.bytes / 1048576).toFixed(2)} MB`
                  : ''}
                {harukiUploadNotice.uid ? '）' : ''}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--md-outline-variant)] flex flex-wrap items-center gap-2.5 text-xs">
            <span className="text-[var(--md-on-surface-variant)] font-semibold">
              Haruki 公开直链（国服 cn）：
            </span>
            <input
              type="text"
              value={form.harukiUid}
              onChange={(e) => setForm({ ...form, harukiUid: e.target.value })}
              placeholder="输入游戏 UID"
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
              MySekai JSON <ExternalLink className="w-3 h-3" />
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
              Suite 对话进度 JSON <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </section>

        {/* Card 3: Dual-Layer Self-Update */}
        <section className="rounded-3xl p-5 bg-[var(--md-surface-container-lowest)] border border-[var(--md-outline-variant)] shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">应用内自更新（热更新 + 壳层整包）</h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                日常 UI 与数据更新走轻量 OTA 热更新包（免重装），原生壳变动再下载 EXE/APK
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {masterVersions?.data_version && (
                <span className="px-2.5 py-1 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-semibold">
                  主数据 v{masterVersions.data_version}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-[var(--md-surface-container)] font-semibold">
                壳层 v{runtimeInfo?.shellVersion || '1.0.0'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-bold">
                前端 v{runtimeInfo?.webVersion || '1.0.0'}
                {runtimeInfo?.otaActive ? ' (OTA)' : ' (内置)'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex-1 min-w-[240px]">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                更新清单地址（留空则默认走服务器 `/app-updates/manifest.json`）
              </span>
              <input
                type="url"
                value={form.updateManifestUrl}
                onChange={(e) => setForm({ ...form, updateManifestUrl: e.target.value })}
                placeholder={manifestPreview || 'http://your-server:8000/app-updates/manifest.json'}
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
                回滚内置版本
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
                      远端前端版本：v{updateCheck.manifest?.webVersion}
                      {shellTarget ? ` · 远端壳层：v${shellTarget.version}` : ''}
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
                        一键热更新前端 (v{updateCheck.manifest?.webVersion})
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl bg-[var(--md-ok-container)] text-[var(--md-ok)] font-semibold">
                        前端已是最新版本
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
