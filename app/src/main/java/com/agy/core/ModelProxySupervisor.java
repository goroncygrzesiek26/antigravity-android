package com.agy.core;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.util.Log;

import com.agy.BuildConfig;
import com.agy.log.LogRingBuffer;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Supervises the pure Node.js Antigravity Add-Model loopback proxy.
 * Gracefully degrades when disabled or when Node.js is not installed in $PREFIX/bin/node.
 */
public final class ModelProxySupervisor {

    private static final String TAG = "ModelProxy";
    private static final String PREFS_NAME = "agy_model_proxy";
    private static final String KEY_ENABLED = "enabled";
    private static final String ASSET_ROOT = "model_proxy";
    private static final String MARKER_FILE = ".version";

    private static volatile boolean sRunning = false;
    private static volatile int sActivePort = 0;
    private static volatile String sToken = null;
    private static volatile String sLastError = null;

    private final Context appContext;
    private final LogRingBuffer logBuffer;
    private volatile Process process;
    private volatile boolean stopped;

    public ModelProxySupervisor(Context context, LogRingBuffer logBuffer) {
        this.appContext = context.getApplicationContext();
        this.logBuffer = logBuffer;
    }

    public static boolean isEnabled(Context context) {
        SharedPreferences prefs = context.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_ENABLED, true);
    }

    public static void setEnabled(Context context, boolean enabled) {
        SharedPreferences prefs = context.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_ENABLED, enabled).apply();
    }

    public static File findNodeBinary(Context context) {
        File files = context.getApplicationContext().getFilesDir();
        File prefixNode = new File(files, "usr/bin/node");
        if (prefixNode.isFile() && prefixNode.canExecute()) {
            return prefixNode;
        }
        File runtimeNode = new File(files, "runtime/bin/node");
        if (runtimeNode.isFile() && runtimeNode.canExecute()) {
            return runtimeNode;
        }
        return null;
    }

    public static boolean isNodeAvailable(Context context) {
        return findNodeBinary(context) != null;
    }

    public static boolean isRunning() {
        return sRunning && sActivePort > 0;
    }

    public static int getActivePort() {
        return sActivePort;
    }

    public static String getProxyBaseUrl() {
        return isRunning() ? ("http://127.0.0.1:" + sActivePort) : null;
    }

    public static String getManagerUrl() {
        if (!isRunning()) {
            return null;
        }
        String base = "http://127.0.0.1:" + sActivePort + "/_addon/";
        if (sToken != null && !sToken.isEmpty()) {
            return base + "#token=" + sToken;
        }
        return base;
    }

    public static String getLastError() {
        return sLastError;
    }

    /**
     * Starts the Node.js proxy and waits up to {@code timeoutMs} for readiness.
     * Never throws; on failure, leaves {@link #isRunning()} false so Core boots directly.
     */
    public void startAndWaitReady(long timeoutMs) {
        sRunning = false;
        sActivePort = 0;
        sToken = null;
        sLastError = null;
        stopped = false;

        if (!isEnabled(appContext)) {
            Log.i(TAG, "Custom Models proxy is disabled by user preference");
            return;
        }

        File nodeBin = findNodeBinary(appContext);
        if (nodeBin == null) {
            sLastError = "Node.js not found ($PREFIX/bin/node). Run: pkg install nodejs";
            Log.i(TAG, sLastError);
            return;
        }

        try {
            File proxyDir = ensureExtracted();
            File entry = new File(proxyDir, "android_entry.js");
            if (!entry.isFile()) {
                sLastError = "Model proxy bundle missing: " + entry.getAbsolutePath();
                Log.w(TAG, sLastError);
                return;
            }

            File files = appContext.getFilesDir();
            File dataDir = new File(files, ".gemini/antigravity");
            if (!dataDir.exists()) {
                dataDir.mkdirs();
            }
            File logsDir = new File(files, "logs");
            if (!logsDir.exists()) {
                logsDir.mkdirs();
            }
            File tokenFile = new File(logsDir, "model_proxy.token");
            int targetPort = BuildConfig.MODEL_PROXY_PORT;

            String home = files.getAbsolutePath();
            String prefix = home + "/usr";
            ProcessBuilder pb = new ProcessBuilder(
                    nodeBin.getAbsolutePath(),
                    entry.getAbsolutePath(),
                    "--port", String.valueOf(targetPort),
                    "--data-dir", dataDir.getAbsolutePath(),
                    "--token-file", tokenFile.getAbsolutePath()
            );
            pb.directory(proxyDir);
            pb.redirectErrorStream(true);
            pb.environment().put("HOME", home);
            pb.environment().put("PREFIX", prefix);
            pb.environment().put("TMPDIR", appContext.getCacheDir().getAbsolutePath());
            pb.environment().put("LD_LIBRARY_PATH", prefix + "/lib");
            pb.environment().put("PATH", home + "/runtime/bin:" + prefix + "/bin:/system/bin:" + System.getenv("PATH"));

            Log.i(TAG, "Starting model proxy on 127.0.0.1:" + targetPort);
            Process p = pb.start();
            this.process = p;

            final CountDownLatch readyLatch = new CountDownLatch(1);
            Thread reader = new Thread(() -> {
                try (BufferedReader br = new BufferedReader(
                        new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) {
                        if (logBuffer != null) {
                            logBuffer.append("model-proxy", "INFO", line);
                        }
                        if (line.startsWith("MODEL_PROXY_READY port=")) {
                            try {
                                sActivePort = Integer.parseInt(line.substring("MODEL_PROXY_READY port=".length()).trim());
                            } catch (NumberFormatException ignored) {
                                sActivePort = targetPort;
                            }
                            sToken = readTokenFile(tokenFile);
                            sRunning = true;
                            readyLatch.countDown();
                        }
                    }
                } catch (Exception e) {
                    if (!stopped) {
                        Log.w(TAG, "Model proxy reader ended: " + e.getMessage());
                    }
                } finally {
                    sRunning = false;
                    sActivePort = 0;
                    readyLatch.countDown();
                }
            }, "AgyModelProxyReader");
            reader.setDaemon(true);
            reader.start();

            boolean signaled = readyLatch.await(timeoutMs, TimeUnit.MILLISECONDS);
            if (!signaled || !sRunning) {
                if (sLastError == null) {
                    sLastError = "Model proxy did not become ready within " + timeoutMs + "ms";
                }
                Log.w(TAG, sLastError);
            } else {
                Log.i(TAG, "Model proxy ready on 127.0.0.1:" + sActivePort);
            }
        } catch (Exception e) {
            sLastError = "Failed to start model proxy: " + e.getMessage();
            Log.w(TAG, sLastError, e);
            stop();
        }
    }

    public void stop() {
        stopped = true;
        sRunning = false;
        sActivePort = 0;
        sToken = null;
        Process p = this.process;
        this.process = null;
        if (p != null) {
            try {
                p.destroy();
                if (!p.waitFor(1500, TimeUnit.MILLISECONDS)) {
                    p.destroyForcibly();
                }
            } catch (Exception ignored) {
            }
        }
    }

    private File ensureExtracted() throws IOException {
        File dstDir = new File(appContext.getFilesDir(), ASSET_ROOT);
        File marker = new File(dstDir, MARKER_FILE);
        String expected = BuildConfig.APP_VERSION_NAME + "-" + BuildConfig.APP_VERSION_CODE + "-r2";
        if (marker.isFile()) {
            String current = readTokenFile(marker);
            if (expected.equals(current) && new File(dstDir, "android_entry.js").isFile()) {
                return dstDir;
            }
        }
        copyAssetTree(appContext.getAssets(), ASSET_ROOT, dstDir);
        try (FileOutputStream fos = new FileOutputStream(marker)) {
            fos.write(expected.getBytes(StandardCharsets.UTF_8));
        }
        return dstDir;
    }

    private static void copyAssetTree(AssetManager am, String assetPath, File dstDir) throws IOException {
        String[] children = am.list(assetPath);
        if (children == null || children.length == 0) {
            File parent = dstDir.getParentFile();
            if (parent != null && !parent.exists()) {
                parent.mkdirs();
            }
            try (InputStream in = am.open(assetPath);
                 FileOutputStream out = new FileOutputStream(dstDir)) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                }
            }
            return;
        }
        if (!dstDir.exists()) {
            dstDir.mkdirs();
        }
        for (String child : children) {
            copyAssetTree(am, assetPath + "/" + child, new File(dstDir, child));
        }
    }

    private static String readTokenFile(File f) {
        if (f == null || !f.isFile()) {
            return null;
        }
        try (FileInputStream fis = new FileInputStream(f)) {
            byte[] buf = new byte[(int) Math.min(f.length(), 4096)];
            int n = fis.read(buf);
            if (n > 0) {
                return new String(buf, 0, n, StandardCharsets.UTF_8).trim();
            }
        } catch (Exception ignored) {
        }
        return null;
    }
}
