package com.aethon.lucid;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * In-app updates for LUCID on Android.
 *  - check()  : asks the shared AETHON version endpoint whether a newer APK exists for android
 *  - apply()  : downloads that APK into the app cache, verifies its sha256, then hands it to the
 *               system package installer (REQUEST_INSTALL_PACKAGES + FileProvider). The installer
 *               replaces the running app in place, so the user never leaves the app for the site.
 */
@CapacitorPlugin(name = "AethonUpdater")
public class AethonUpdaterPlugin extends Plugin {

    private static final String BASE = "https://aethon-dl.aethongroup.workers.dev";

    private String text(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("user-agent", "aethon-updater");
        c.setInstanceFollowRedirects(true);
        int code = c.getResponseCode();
        if (code >= 400) { c.disconnect(); throw new Exception("http " + code); }
        InputStream in = c.getInputStream();
        StringBuilder sb = new StringBuilder();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) sb.append(new String(b, 0, n, "UTF-8"));
        in.close();
        c.disconnect();
        return sb.toString();
    }

    private static int[] ver(String v) {
        String[] p = String.valueOf(v == null ? "0" : v).split("[.\\-+]");
        int[] out = new int[4];
        for (int i = 0; i < 4 && i < p.length; i++) {
            String d = p[i].replaceAll("\\D", "");
            out[i] = d.isEmpty() ? 0 : Integer.parseInt(d);
        }
        return out;
    }

    private static int cmp(String a, String b) {
        int[] x = ver(a), y = ver(b);
        for (int i = 0; i < 4; i++) { if (x[i] != y[i]) return x[i] < y[i] ? -1 : 1; }
        return 0;
    }

    private String installed() {
        try {
            return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName;
        } catch (Exception e) { return "0"; }
    }

    @PluginMethod
    public void check(PluginCall call) {
        JSObject r = new JSObject();
        try {
            JSONObject j = new JSONObject(text(BASE + "/version/lucid/android"));
            String latest = j.optString("version", "");
            r.put("current", installed());
            r.put("latest", latest);
            if (latest.isEmpty()) { r.put("available", false); r.put("noRelease", true); }
            else if (cmp(latest, installed()) > 0) {
                r.put("available", true);
                r.put("version", latest);
                r.put("url", j.optString("url", ""));
                r.put("sha256", j.optString("sha256", ""));
            } else { r.put("available", false); }
        } catch (Exception e) {
            String m = String.valueOf(e.getMessage());
            r.put("available", false);
            if (m.contains("http 404")) r.put("noRelease", true); else { r.put("offline", true); r.put("error", m); }
            r.put("current", installed());
        }
        call.resolve(r);
    }

    @PluginMethod
    public void apply(PluginCall call) {
        JSObject r = new JSObject();
        try {
            JSONObject j = new JSONObject(text(BASE + "/version/lucid/android"));
            String latest = j.optString("version", "");
            String url = j.optString("url", "");
            String shaUrl = j.optString("sha256", "");
            if (latest.isEmpty() || url.isEmpty() || cmp(latest, installed()) <= 0) {
                r.put("ok", false); r.put("reason", "none"); call.resolve(r); return;
            }
            File dir = new File(getContext().getCacheDir(), "updates");
            if (!dir.exists()) dir.mkdirs();
            File apk = new File(dir, "LUCID-Android-" + latest + ".apk");

            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("user-agent", "aethon-updater");
            c.setInstanceFollowRedirects(true);
            int code = c.getResponseCode();
            if (code >= 400) { c.disconnect(); r.put("ok", false); r.put("reason", "http " + code); call.resolve(r); return; }
            int total = c.getContentLength();
            InputStream in = c.getInputStream();
            FileOutputStream out = new FileOutputStream(apk);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[65536];
            int n, done = 0, last = -1;
            while ((n = in.read(b)) > 0) {
                out.write(b, 0, n);
                md.update(b, 0, n);
                done += n;
                if (total > 0) {
                    int pct = (int) Math.min(99, (done * 100L) / total);
                    if (pct != last) {
                        last = pct;
                        JSObject p = new JSObject();
                        p.put("pct", pct);
                        notifyListeners("progress", p);
                    }
                }
            }
            out.close(); in.close(); c.disconnect();

            StringBuilder hex = new StringBuilder();
            for (byte x : md.digest()) hex.append(String.format("%02x", x));
            String got = hex.toString();
            String want = "";
            if (!shaUrl.isEmpty()) {
                try { want = text(shaUrl).trim().split("\\s+")[0].toLowerCase(); } catch (Exception e) {}
            }
            if (!want.isEmpty() && !want.equals(got)) {
                apk.delete();
                r.put("ok", false); r.put("reason", "checksum"); call.resolve(r); return;
            }

            if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                // The system wants the user to allow installs from this app once.
                try {
                    Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
                    s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(s);
                } catch (Exception e) {}
                r.put("ok", false); r.put("reason", "permission"); call.resolve(r); return;
            }

            Uri u = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(u, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            r.put("ok", true);
            r.put("installing", true);
            r.put("version", latest);
        } catch (Exception e) {
            r.put("ok", false);
            r.put("reason", String.valueOf(e.getMessage()));
        }
        call.resolve(r);
    }
}
