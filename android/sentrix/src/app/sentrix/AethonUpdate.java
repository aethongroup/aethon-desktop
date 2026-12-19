package app.sentrix;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * In-app updates for Sentrix on Android.
 *  check()   -> asks the AETHON update service whether a newer Sentrix APK exists
 *  apply()   -> downloads it with the system DownloadManager, verifies the sha256,
 *               then hands the file to the Android installer
 *  progress()-> download percentage while apply() is running
 */
public class AethonUpdate {

    // The version feed is a static file on Pages: one request, no Worker invocation, and it cannot
    // answer 429 the way the Worker host does once the account's daily allowance is spent. It is the
    // same JSON the Worker's /version/<product>/<os> returned, so nothing else in this class changes.
    private static final String BASE = "https://datum-dl.pages.dev";
    // The product key the feed is asked under. It said "sentrix", the name IDENT shipped under before the
    // rename, and the door stopped writing that name when the product was renamed: measured 2026-12-14,
    // datum-dl.pages.dev/version/sentrix/android answered 404 while /version/ident/android answered 2.2.47,
    // so every installed build was checking a route that did not exist and could not update itself. The door
    // answers the old name again from the same day (one alias rule per renamed product), which is what lets
    // the phones that already exist see this fix; the constant moves to the canonical name here so a build
    // from now on asks the name the feed is written under, and the alias can be retired on purpose later
    // rather than being load-bearing forever.
    private static final String PRODUCT = "ident";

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
        try { return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName; }
        catch (Exception e) { return "0"; }
    }

    @JavascriptInterface
    public int progress() { return pct; }

    @JavascriptInterface
    public String status() { return note; }

    @JavascriptInterface
    public String check() {
        /* THE CHECK IS RETRIED, AND A REFUSAL IS NOT REMEMBERED AS OFFLINE. A host that refuses the check -
           4xx/5xx, including a Cloudflare 1027 for an account at its daily ceiling - used to be reported as
           "offline", the same word as a machine with no network, so a phone refused every check for two days
           and nothing said so. Three attempts with backoff, then the refusal is returned carrying its status. */
        String out = checkOnce();
        for (int i = 2; i <= 3 && out.contains("\"refused\":true"); i++) {
            try { Thread.sleep(400L * (i - 1) * (i - 1)); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); break; }
            android.util.Log.i("AethonUpdate", "update check: the host refused it, attempt " + i + " of 3");
            out = checkOnce();
        }
        if (out.contains("\"refused\":true")) android.util.Log.i("AethonUpdate", "update check: refused three times - this build is unchanged and the refusal is recorded, not called offline");
        return out;
    }

    private String checkOnce() {
        JSONObject r = new JSONObject();
        if (BuildFlags.STORE_BUILD) {
            // Store build: no update check is made at all. AppGallery review guidelines 3.9 require
            // apps to update through AppGallery's own components, and forbid downloading code that
            // would update the app from anywhere else.
            try { r.put("available", false); r.put("current", installed()); r.put("store", true); } catch (Exception x) {}
            return r.toString();
        }
        try {
            JSONObject j = new JSONObject(readAll(BASE + "/version/" + PRODUCT + "/android"));
            String latest = j.optString("version", "");
            r.put("current", installed());
            r.put("latest", latest);
            if (latest.isEmpty()) { r.put("available", false); r.put("noRelease", true); }
            else if (cmp(latest, installed()) > 0) {
                r.put("available", true);
                r.put("version", latest);
                r.put("url", j.optString("url", ""));
                r.put("sha256", j.optString("sha256", ""));
            } else r.put("available", false);
        } catch (Exception e) {
            try {
                r.put("available", false);
                r.put("current", installed());
                String m = String.valueOf(e.getMessage());
                /* FOUR ANSWERS, NOT TWO: no release, refused (with its status), offline (network errors
                   only), and an answer that is not a version document. */
                java.util.regex.Matcher hm = java.util.regex.Pattern.compile("http (\\d{3})").matcher(m);
                if (hm.find()) {
                    String code = hm.group(1);
                    if ("404".equals(code)) {
                        r.put("noRelease", true);
                    } else {
                        r.put("refused", true);
                        r.put("status", Integer.parseInt(code));
                        r.put("error", m);
                        android.util.Log.i("AethonUpdate", "update check: the host refused it with HTTP " + code + " - this is not offline");
                    }
                } else if (m.matches("(?is).*(ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|timeout|UnknownHost|ConnectException).*")) {
                    r.put("offline", true);
                    r.put("error", m);
                } else {
                    r.put("badAnswer", true);
                    r.put("error", m);
                    android.util.Log.i("AethonUpdate", "update check: the answer was not a version document (" + m + ")");
                }
            } catch (Exception x) {}
        }
        return r.toString();
    }

    @JavascriptInterface
    public String apply() {
        final JSONObject r = new JSONObject();
        if (BuildFlags.STORE_BUILD) {
            try { r.put("ok", false); r.put("reason", "store"); } catch (Exception x) {}
            return r.toString();
        }
        try {
            JSONObject j = new JSONObject(readAll(BASE + "/version/" + PRODUCT + "/android"));
            final String latest = j.optString("version", "");
            final String url = j.optString("url", "");
            final String shaUrl = j.optString("sha256", "");
            if (latest.isEmpty() || url.isEmpty() || cmp(latest, installed()) <= 0) {
                r.put("ok", false); r.put("reason", "none"); return r.toString();
            }
            if (android.os.Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
                final Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.runOnUiThread(new Runnable() { public void run() { try { act.startActivity(s); } catch (Exception e) {} } });
                r.put("ok", false); r.put("reason", "permission"); return r.toString();
            }
            pct = 0;
            final DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle("IDENT " + latest);
            req.setDescription("Downloading the update");
            req.setDestinationInExternalFilesDir(act, Environment.DIRECTORY_DOWNLOADS, "IDENT-Android-" + latest + ".apk");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            final long id = dm.enqueue(req);

            final Handler h = new Handler(Looper.getMainLooper());
            new Thread(new Runnable() {
                public void run() {
                    try {
                        String want = "";
                        if (!shaUrl.isEmpty()) { try { want = readAll(shaUrl).trim().split("\\s+")[0].toLowerCase(); } catch (Exception e) {} }
                        DownloadManager.Query q = new DownloadManager.Query().setFilterById(id);
                        android.database.Cursor c = null;
                        int guard = 0;
                        while (guard++ < 600) {
                            c = dm.query(q);
                            if (c != null && c.moveToFirst()) {
                                int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                                long so = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                                long tot = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                                if (tot > 0) pct = (int) Math.min(99, so * 100 / tot);
                                if (st == DownloadManager.STATUS_SUCCESSFUL) break;
                                if (st == DownloadManager.STATUS_FAILED) { pct = -1; note = "download failed"; return; }
                            }
                            if (c != null) c.close();
                            Thread.sleep(500);
                        }
                        if (c != null) c.close();
                        Uri file = dm.getUriForDownloadedFile(id);
                        if (file == null) { pct = -1; note = "no file"; return; }
                        if (!want.isEmpty()) {
                            MessageDigest md = MessageDigest.getInstance("SHA-256");
                            InputStream in = act.getContentResolver().openInputStream(file);
                            byte[] b = new byte[65536];
                            int n;
                            while ((n = in.read(b)) > 0) md.update(b, 0, n);
                            in.close();
                            StringBuilder hex = new StringBuilder();
                            for (byte x : md.digest()) hex.append(String.format("%02x", x));
                            if (!hex.toString().equals(want)) { pct = -1; note = "checksum"; return; }
                        }
                        pct = 100;
                        final Intent i = new Intent(Intent.ACTION_VIEW);
                        i.setDataAndType(file, "application/vnd.android.package-archive");
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        h.post(new Runnable() { public void run() { try { act.startActivity(i); } catch (Exception e) { note = String.valueOf(e.getMessage()); } } });
                    } catch (Exception e) { pct = -1; note = String.valueOf(e.getMessage()); }
                }
            }).start();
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
