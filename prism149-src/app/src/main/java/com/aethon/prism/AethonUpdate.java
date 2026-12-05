package com.aethon.prism;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * In-app updates for PRISM on Android.
 *  check()    -> asks the AETHON update service whether a newer PRISM APK exists
 *  apply()    -> downloads it, verifies the sha256, then hands it to the Android installer
 *  progress() -> download percentage while apply() is running
 *
 * The methods are called from the page as window.AethonUpdate.* and run on the WebView's
 * Java bridge thread, so the network work does not touch the UI thread.
 */
public class AethonUpdate {

    private static final String BASE = "https://aethon-dl.aethongroup.workers.dev";

    private final Activity act;
    private volatile int pct = -1;
    private volatile String note = "";

    AethonUpdate(Activity a) { this.act = a; }

    private static String readAll(String url) throws Exception {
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
        for (int i = 0; i < 4; i++) if (x[i] != y[i]) return x[i] < y[i] ? -1 : 1;
        return 0;
    }

    @JavascriptInterface
    public String installed() {
        try {
            return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName;
        } catch (Exception e) { return "0"; }
    }

    @JavascriptInterface
    public int progress() { return pct; }

    @JavascriptInterface
    public String status() { return note; }

    @JavascriptInterface
    public String check() {
        try {
            JSONObject j = new JSONObject(readAll(BASE + "/version/prism/android"));
            String latest = j.optString("version", "");
            JSONObject r = new JSONObject();
            r.put("current", installed());
            r.put("latest", latest);
            if (latest.isEmpty()) { r.put("available", false); r.put("noRelease", true); }
            else if (cmp(latest, installed()) > 0) {
                r.put("available", true);
                r.put("version", latest);
                r.put("url", j.optString("url", ""));
                r.put("sha256", j.optString("sha256", ""));
            } else r.put("available", false);
            return r.toString();
        } catch (Exception e) {
            try {
                JSONObject r = new JSONObject();
                r.put("available", false);
                r.put("current", installed());
                String m = String.valueOf(e.getMessage());
                if (m.contains("http 404")) r.put("noRelease", true); else { r.put("offline", true); r.put("error", m); }
                return r.toString();
            } catch (Exception x) { return "{\"available\":false}"; }
        }
    }

    @JavascriptInterface
    public String apply() {
        JSONObject r = new JSONObject();
        try {
            JSONObject j = new JSONObject(readAll(BASE + "/version/prism/android"));
            String latest = j.optString("version", "");
            String url = j.optString("url", "");
            String shaUrl = j.optString("sha256", "");
            if (latest.isEmpty() || url.isEmpty() || cmp(latest, installed()) <= 0) {
                r.put("ok", false); r.put("reason", "none"); return r.toString();
            }
            pct = 0;
            File dir = new File(act.getCacheDir(), "updates");
            if (!dir.exists()) dir.mkdirs();
            File apk = new File(dir, "PRISM-Android-" + latest + ".apk");

            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("user-agent", "aethon-updater");
            c.setInstanceFollowRedirects(true);
            int code = c.getResponseCode();
            if (code >= 400) { c.disconnect(); pct = -1; r.put("ok", false); r.put("reason", "http " + code); return r.toString(); }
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
                    int p = (int) Math.min(99, (done * 100L) / total);
                    if (p != last) { last = p; pct = p; }
                }
            }
            out.close(); in.close(); c.disconnect();

            StringBuilder hex = new StringBuilder();
            for (byte x : md.digest()) hex.append(String.format("%02x", x));
            String got = hex.toString();
            String want = "";
            if (!shaUrl.isEmpty()) {
                try { want = readAll(shaUrl).trim().split("\\s+")[0].toLowerCase(); } catch (Exception e) {}
            }
            if (!want.isEmpty() && !want.equals(got)) {
                apk.delete(); pct = -1;
                r.put("ok", false); r.put("reason", "checksum"); return r.toString();
            }
            pct = 100;

            if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
                final Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.runOnUiThread(new Runnable() { public void run() { try { act.startActivity(s); } catch (Exception e) {} } });
                r.put("ok", false); r.put("reason", "permission"); return r.toString();
            }

            final Intent i = new Intent(Intent.ACTION_VIEW);
            if (Build.VERSION.SDK_INT >= 29) {
                // Publish the APK through MediaStore so the installer can read it without a FileProvider.
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.DISPLAY_NAME, apk.getName());
                cv.put(MediaStore.MediaColumns.MIME_TYPE, "application/vnd.android.package-archive");
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri u = act.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                OutputStream os = act.getContentResolver().openOutputStream(u);
                byte[] buf = new byte[65536];
                java.io.FileInputStream fin = new java.io.FileInputStream(apk);
                int k;
                while ((k = fin.read(buf)) > 0) os.write(buf, 0, k);
                fin.close(); os.close();
                i.setDataAndType(u, "application/vnd.android.package-archive");
            } else {
                i.setDataAndType(Uri.fromFile(apk), "application/vnd.android.package-archive");
            }
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            act.runOnUiThread(new Runnable() { public void run() { try { act.startActivity(i); } catch (Exception e) { note = String.valueOf(e.getMessage()); } } });
            r.put("ok", true);
            r.put("installing", true);
            r.put("version", latest);
        } catch (Exception e) {
            pct = -1;
            try { r.put("ok", false); r.put("reason", String.valueOf(e.getMessage())); } catch (Exception x) {}
        }
        return r.toString();
    }
}
