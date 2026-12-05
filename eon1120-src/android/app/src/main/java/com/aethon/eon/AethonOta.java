package com.aethon.eon;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.Bridge;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * AETHON content updater: fetches a newer web bundle, verifies it, unpacks it next to the app
 * data and serves it instead of the copy inside the APK. Falls back to the bundled copy when
 * offline, when nothing newer exists, or when a bundle fails to boot.
 */
public class AethonOta {

    static final String BASE = "https://aethon-dl.aethongroup.workers.dev";
    static final String PRODUCT = "eon";
    static final String BUNDLED_WEB = "0.42"; // web build shipped inside this APK

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("aethon_ota", Context.MODE_PRIVATE);
    }

    static File root(Context c) {
        File f = new File(c.getFilesDir(), "ota");
        if (!f.exists()) f.mkdirs();
        return f;
    }

    static File dirFor(Context c, String v) {
        return new File(root(c), v.replaceAll("[^0-9A-Za-z._-]", "_"));
    }

    static String active(Context c) {
        return prefs(c).getString("active", null);
    }

    static File activeDir(Context c) {
        String a = active(c);
        if (a == null) return null;
        File d = dirFor(c, a);
        return new File(d, "index.html").exists() ? d : null;
    }

    static String current(Context c) {
        String a = active(c);
        return a != null ? a : BUNDLED_WEB;
    }

    static int cmp(String a, String b) {
        String[] x = a.split("[.\\-+]"), y = b.split("[.\\-+]");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int xi = i < x.length ? num(x[i]) : 0;
            int yi = i < y.length ? num(y[i]) : 0;
            if (xi != yi) return xi < yi ? -1 : 1;
        }
        return 0;
    }

    static int num(String s) {
        try { return Integer.parseInt(s.replaceAll("[^0-9]", "")); } catch (Exception e) { return 0; }
    }

    // ---- native -> JS ----
    static void emit(final Bridge b, String json) {
        if (b == null) return;
        final String js = "window.__aethonOtaState&&window.__aethonOtaState(" + JSONObject.quote(json) + ")";
        new Handler(Looper.getMainLooper()).post(new Runnable() {
            public void run() {
                try { b.getWebView().evaluateJavascript(js, null); } catch (Exception e) {}
            }
        });
    }

    static String state(String state, String version, double pct, String label) {
        JSONObject o = new JSONObject();
        try {
            o.put("state", state);
            if (version != null) o.put("version", version);
            o.put("pct", pct);
            if (label != null) o.put("label", label);
        } catch (Exception e) {}
        return o.toString();
    }

    // ---- check ----
    static void check(final Context c, final Bridge b) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    String body = get(BASE + "/version/" + PRODUCT + "/web");
                    JSONObject o = new JSONObject(body);
                    if (o.has("error")) { emit(b, "{}"); return; }
                    String v = o.getString("version");
                    if (cmp(v, current(c)) > 0) {
                        prefs(c).edit().putString("remote", body).apply();
                        JSONObject s = new JSONObject();
                        s.put("available", true);
                        s.put("version", v);
                        s.put("current", current(c));
                        emit(b, s.toString());
                    } else {
                        emit(b, "{}");
                    }
                } catch (Exception e) {
                    emit(b, "{}");
                }
            }
        }).start();
    }

    // ---- download + apply ----
    static void apply(final Context c, final Bridge b) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    String remote = prefs(c).getString("remote", null);
                    JSONObject o = remote != null ? new JSONObject(remote) : new JSONObject(get(BASE + "/version/" + PRODUCT + "/web"));
                    if (o.has("error")) { emit(b, state("error", null, 0, null)); return; }
                    final String v = o.getString("version");
                    String url = o.getString("url");
                    String shaUrl = o.optString("sha256", null);

                    if (cmp(v, current(c)) <= 0) { emit(b, state("applied", v, 100, null)); return; }

                    File target = dirFor(c, v);
                    if (!new File(target, "index.html").exists()) {
                        String want = null;
                        if (shaUrl != null) {
                            try {
                                String s = get(shaUrl).trim();
                                want = s.split("\\s+")[0].toLowerCase();
                            } catch (Exception e) {}
                        }
                        File tmp = new File(root(c), v + ".zip");
                        download(url, tmp, b, v);
                        String got = sha256(tmp);
                        if (want != null && !want.equals(got)) {
                            tmp.delete();
                            emit(b, state("error", v, 0, "checksum"));
                            return;
                        }
                        unzip(tmp, target);
                        tmp.delete();
                        if (!new File(target, "index.html").exists()) {
                            emit(b, state("error", v, 0, "unpack"));
                            return;
                        }
                    }

                    prefs(c).edit()
                            .putString("active", v)
                            .putInt("boots", 0)
                            .putBoolean("verify", true)
                            .apply();
                    emit(b, state("applied", v, 100, null));
                    new Handler(Looper.getMainLooper()).post(new Runnable() {
                        public void run() {
                            try {
                                File d = activeDir(c);
                                if (d != null) b.setServerBasePath(d.getAbsolutePath());
                            } catch (Exception e) {}
                        }
                    });
                } catch (Exception e) {
                    emit(b, state("error", null, 0, null));
                }
            }
        }).start();
    }

    /** Called after the page loads. Reverts to the bundled copy if an applied bundle does not render. */
    static void verify(final Context c, final Bridge b) {
        if (!prefs(c).getBoolean("verify", false)) return;
        final String activeV = active(c);
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            public void run() {
                try {
                    b.getWebView().evaluateJavascript(
                            "(function(){var a=document.getElementById('app');var n=a?a.children.length:0;return n+':'+document.body.innerText.length})()",
                            new android.webkit.ValueCallback<String>() {
                                public void onReceiveValue(String val) {
                                    String clean = val == null ? "" : val.replace("\"", "");
                                    String[] p = clean.split(":");
                                    int nodes = 0, text = 0;
                                    try { nodes = Integer.parseInt(p[0]); text = Integer.parseInt(p[1]); } catch (Exception e) {}
                                    SharedPreferences.Editor ed = prefs(c).edit();
                                    if (nodes > 0 || text > 40) {
                                        ed.putBoolean("verify", false).putInt("boots", 0).apply();
                                    } else {
                                        int boots = prefs(c).getInt("boots", 0) + 1;
                                        if (boots >= 2 || activeV != null) {
                                            // revert: serve the bundled copy again
                                            ed.putBoolean("verify", false).putInt("boots", 0).remove("active").putString("bad", activeV == null ? "" : activeV).apply();
                                            try { b.setServerAssetPath("public"); } catch (Exception e) {}
                                        } else {
                                            ed.putInt("boots", boots).apply();
                                        }
                                    }
                                }
                            });
                } catch (Exception e) {}
            }
        }, 9000);
    }

    // ---- helpers ----
    static String get(String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(20000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("accept", "application/json, */*");
        int code = conn.getResponseCode();
        InputStream in = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        conn.disconnect();
        return out.toString("UTF-8");
    }

    static void download(String url, File dest, Bridge b, String version) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setInstanceFollowRedirects(true);
        int code = conn.getResponseCode();
        if (code >= 400) throw new Exception("http " + code);
        long total = conn.getContentLengthLong();
        InputStream in = conn.getInputStream();
        OutputStream out = new FileOutputStream(dest);
        byte[] buf = new byte[16384];
        long done = 0;
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            done += n;
            if (total > 0) {
                double pct = Math.min(99, done * 100.0 / total);
                if (((int) pct) % 10 == 0) emit(b, state("progress", version, pct, "downloading"));
            }
        }
        out.close();
        in.close();
        conn.disconnect();
        emit(b, state("progress", version, 100, "downloading"));
    }

    static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new java.io.FileInputStream(f);
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        in.close();
        StringBuilder sb = new StringBuilder();
        for (byte x : md.digest()) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    static void unzip(File zip, File target) throws Exception {
        if (target.exists()) deleteAll(target);
        target.mkdirs();
        ZipInputStream zin = new ZipInputStream(new java.io.FileInputStream(zip));
        ZipEntry e;
        byte[] buf = new byte[16384];
        while ((e = zin.getNextEntry()) != null) {
            String name = e.getName();
            if (name.startsWith("__MACOSX") || name.contains("..")) continue;
            File out = new File(target, name);
            if (e.isDirectory()) { out.mkdirs(); continue; }
            File parent = out.getParentFile();
            if (parent != null) parent.mkdirs();
            FileOutputStream fos = new FileOutputStream(out);
            int n;
            while ((n = zin.read(buf)) > 0) fos.write(buf, 0, n);
            fos.close();
        }
        zin.close();
    }

    static void deleteAll(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteAll(k);
        f.delete();
    }
}
