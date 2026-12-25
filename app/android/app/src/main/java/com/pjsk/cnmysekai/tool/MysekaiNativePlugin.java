package com.pjsk.cnmysekai.tool;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.AssetManager;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONObject;

@CapacitorPlugin(name = "MysekaiNative")
public class MysekaiNativePlugin extends Plugin {
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private static final long MAX_OTA_BYTES = 50L * 1024 * 1024;
    private static final long MAX_APK_BYTES = 200L * 1024 * 1024;
    private static final int MAX_ZIP_ENTRIES = 1500;
    private static final long MAX_UNCOMPRESSED_BYTES = 100L * 1024 * 1024;
    private static final Pattern SHA256_PATTERN = Pattern.compile("^[0-9a-fA-F]{64}$");
    private static final Pattern SEMVER_PATTERN = Pattern.compile("^\\d+\\.\\d+\\.\\d+$");

    @PluginMethod
    public void getOtaInfo(PluginCall call) {
        JSObject ret = new JSObject();
        Context ctx = getContext();
        String shellVersion = "1.0.0";
        try {
            PackageInfo pInfo = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (pInfo.versionName != null) shellVersion = pInfo.versionName;
        } catch (Exception ignored) {}

        File activeIndex = new File(ctx.getFilesDir(), "ota/active/index.html");
        File metaFile = new File(ctx.getFilesDir(), "ota/meta.json");
        boolean otaActive = false;
        String otaVersion = null;
        if (activeIndex.exists() && metaFile.exists()) {
            try {
                String raw = readFileText(metaFile);
                JSONObject meta = new JSONObject(raw);
                otaVersion = meta.optString("version", null);
                if (otaVersion != null && !otaVersion.isEmpty()) {
                    otaActive = true;
                }
            } catch (Exception ignored) {}
        }

        ret.put("shellVersion", shellVersion);
        ret.put("otaActive", otaActive);
        if (otaVersion != null) ret.put("otaVersion", otaVersion);
        call.resolve(ret);
    }

    @PluginMethod
    public void applyOtaBundle(PluginCall call) {
        String urlStr = call.getString("url");
        String authHeader = call.getString("authHeader");
        String expectedSha = call.getString("expectedSha256", "");
        String version = call.getString("version", "");
        boolean includesBg = Boolean.TRUE.equals(call.getBoolean("includesBg", false));

        if (urlStr == null || urlStr.isEmpty() || version == null || !SEMVER_PATTERN.matcher(version).matches()) {
            JSObject err = new JSObject();
            err.put("ok", false);
            err.put("error", "缺少有效的更新包地址或版本号");
            call.resolve(err);
            return;
        }
        if (expectedSha == null || !SHA256_PATTERN.matcher(expectedSha.trim()).matches()) {
            JSObject err = new JSObject();
            err.put("ok", false);
            err.put("error", "更新包缺少有效的完整性校验信息，为保证安全已取消更新");
            call.resolve(err);
            return;
        }
        final String requiredSha = expectedSha.trim();

        EXECUTOR.execute(() -> {
            Context ctx = getContext();
            File otaRoot = new File(ctx.getFilesDir(), "ota");
            File tmpZip = new File(ctx.getCacheDir(), "ota-bundle-" + System.currentTimeMillis() + ".zip");
            File staging = new File(otaRoot, "staging-" + System.currentTimeMillis());
            File active = new File(otaRoot, "active");
            File prev = new File(otaRoot, "prev");
            boolean movedActiveToPrev = false;
            try {
                if (!otaRoot.exists()) otaRoot.mkdirs();
                String actualSha = downloadToFile(urlStr, authHeader, tmpZip, MAX_OTA_BYTES);
                if (!actualSha.equalsIgnoreCase(requiredSha)) {
                    throw new IOException("更新文件完整性校验未通过，为保证安全已取消更新");
                }

                unzipSafe(tmpZip, staging);
                File idx = new File(staging, "index.html");
                if (!idx.exists()) {
                    throw new IOException("更新包内容不完整，已取消更新");
                }

                if (!includesBg) {
                    copyBundledBg(ctx.getAssets(), "public/static/bg", new File(staging, "static/bg"));
                }

                if (prev.exists()) deleteRecursive(prev);
                if (active.exists()) {
                    if (!active.renameTo(prev)) {
                        throw new IOException("无法备份当前版本目录，已取消更新");
                    }
                    movedActiveToPrev = true;
                }
                if (!staging.renameTo(active)) {
                    throw new IOException("应用更新时发生错误，请稍后重试");
                }
                if (prev.exists()) deleteRecursive(prev);

                JSONObject meta = new JSONObject();
                meta.put("version", version);
                writeFileText(new File(otaRoot, "meta.json"), meta.toString());

                final String activePath = active.getAbsolutePath();
                getActivity().runOnUiThread(() -> {
                    getBridge().setServerBasePath(activePath);
                    JSObject ok = new JSObject();
                    ok.put("ok", true);
                    ok.put("version", version);
                    call.resolve(ok);
                });
            } catch (Exception e) {
                deleteRecursive(staging);
                if (movedActiveToPrev && !active.exists() && prev.exists()) {
                    prev.renameTo(active);
                }
                JSObject err = new JSObject();
                err.put("ok", false);
                err.put("error", e.getMessage() != null ? e.getMessage() : e.toString());
                call.resolve(err);
            } finally {
                if (tmpZip.exists()) tmpZip.delete();
            }
        });
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String urlStr = call.getString("url");
        String authHeader = call.getString("authHeader");
        String expectedSha = call.getString("expectedSha256", "");
        String fileName = call.getString("fileName", "update.apk");

        if (urlStr == null || urlStr.isEmpty()) {
            JSObject err = new JSObject();
            err.put("ok", false);
            err.put("error", "未找到新版安装包下载地址，请先检查更新");
            call.resolve(err);
            return;
        }
        if (expectedSha == null || !SHA256_PATTERN.matcher(expectedSha.trim()).matches()) {
            JSObject err = new JSObject();
            err.put("ok", false);
            err.put("error", "安装包缺少有效的完整性校验信息，为保证安全已取消安装");
            call.resolve(err);
            return;
        }
        final String requiredSha = expectedSha.trim();

        EXECUTOR.execute(() -> {
            Context ctx = getContext();
            File updatesDir = new File(ctx.getCacheDir(), "updates");
            if (!updatesDir.exists()) updatesDir.mkdirs();
            String normalized = fileName != null ? fileName.replace('\\', '/') : "";
            String baseName = new File(normalized).getName();
            String safeName = baseName.replaceAll("[^A-Za-z0-9._-]", "_");
            if (safeName.isEmpty() || ".".equals(safeName) || "..".equals(safeName)) {
                safeName = "update.apk";
            }
            File apkFile = new File(updatesDir, safeName);
            try {
                String actualSha = downloadToFile(urlStr, authHeader, apkFile, MAX_APK_BYTES);
                if (!actualSha.equalsIgnoreCase(requiredSha)) {
                    apkFile.delete();
                    throw new IOException("安装包完整性校验未通过，为保证安全已取消安装");
                }
                Uri contentUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);

                JSObject ok = new JSObject();
                ok.put("ok", true);
                call.resolve(ok);
            } catch (Exception e) {
                if (apkFile.isFile()) apkFile.delete();
                JSObject err = new JSObject();
                err.put("ok", false);
                err.put("error", e.getMessage() != null ? e.getMessage() : e.toString());
                call.resolve(err);
            }
        });
    }

    @PluginMethod
    public void resetOta(PluginCall call) {
        Context ctx = getContext();
        File otaRoot = new File(ctx.getFilesDir(), "ota");
        deleteRecursive(otaRoot);
        getActivity().runOnUiThread(() -> {
            getBridge().setServerBasePath("public");
            JSObject ok = new JSObject();
            ok.put("ok", true);
            call.resolve(ok);
        });
    }

    private static String downloadToFile(String urlStr, String authHeader, File dest, long maxBytes) throws Exception {
        URL parsedUrl = new URL(urlStr);
        String proto = parsedUrl.getProtocol();
        if (!"http".equalsIgnoreCase(proto) && !"https".equalsIgnoreCase(proto)) {
            throw new IOException("不支持的下载地址协议");
        }
        HttpURLConnection conn = (HttpURLConnection) parsedUrl.openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(60000);
        if (authHeader != null && !authHeader.isEmpty()) {
            conn.setRequestProperty("Authorization", authHeader);
        }
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            throw new IOException("HTTP " + code);
        }
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        long totalRead = 0;
        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             FileOutputStream fos = new FileOutputStream(dest);
             BufferedOutputStream out = new BufferedOutputStream(fos)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                totalRead += n;
                if (totalRead > maxBytes) {
                    throw new IOException("下载文件大小超过安全上限，已取消更新");
                }
                md.update(buf, 0, n);
                out.write(buf, 0, n);
            }
        } finally {
            conn.disconnect();
        }
        byte[] digest = md.digest();
        StringBuilder sb = new StringBuilder();
        for (byte b : digest) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void unzipSafe(File zipFile, File destDir) throws IOException {
        if (!destDir.exists()) destDir.mkdirs();
        String canonicalDest = destDir.getCanonicalPath() + File.separator;
        int entryCount = 0;
        long totalBytes = 0;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            byte[] buf = new byte[16384];
            while ((entry = zis.getNextEntry()) != null) {
                if (entry.isDirectory()) continue;
                entryCount += 1;
                if (entryCount > MAX_ZIP_ENTRIES) {
                    throw new IOException("更新包内文件数量超过安全上限，已取消更新");
                }
                File target = new File(destDir, entry.getName());
                if (!target.getCanonicalPath().startsWith(canonicalDest)) {
                    throw new IOException("非法路径: " + entry.getName());
                }
                File parent = target.getParentFile();
                if (parent != null && !parent.exists()) parent.mkdirs();
                try (BufferedOutputStream out = new BufferedOutputStream(new FileOutputStream(target))) {
                    int n;
                    while ((n = zis.read(buf)) != -1) {
                        totalBytes += n;
                        if (totalBytes > MAX_UNCOMPRESSED_BYTES) {
                            throw new IOException("更新包解压后大小超过安全上限，已取消更新");
                        }
                        out.write(buf, 0, n);
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private static void copyBundledBg(AssetManager am, String assetDir, File outDir) throws IOException {
        String[] list = am.list(assetDir);
        if (list == null || list.length == 0) return;
        if (!outDir.exists()) outDir.mkdirs();
        for (String name : list) {
            String assetPath = assetDir + "/" + name;
            File outFile = new File(outDir, name);
            try (InputStream in = am.open(assetPath);
                 FileOutputStream out = new FileOutputStream(outFile)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
            }
        }
    }

    private static void deleteRecursive(File f) {
        if (!f.exists()) return;
        if (f.isDirectory()) {
            File[] children = f.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        f.delete();
    }

    private static String readFileText(File f) throws IOException {
        try (FileInputStream fis = new FileInputStream(f)) {
            byte[] data = new byte[(int) f.length()];
            int read = fis.read(data);
            return new String(data, 0, Math.max(0, read), StandardCharsets.UTF_8);
        }
    }

    private static void writeFileText(File f, String content) throws IOException {
        try (FileOutputStream fos = new FileOutputStream(f)) {
            fos.write(content.getBytes(StandardCharsets.UTF_8));
        }
    }
}
