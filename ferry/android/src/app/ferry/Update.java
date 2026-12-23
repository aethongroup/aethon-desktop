package app.ferry;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

import org.json.JSONObject;

/* The update path, the same shape the rest of the family uses: read the router's answer for this
   product, prove the package it names is byte for byte the package the router named, then hand it
   to the system installer.

   Two things here are deliberate, and both come from the family's own updater. The download is
   hashed as it arrives, and a file that does not match the published sha256 is deleted before
   anything can install it, because a package that arrives over a network and installs itself is
   the one place a single wrong byte costs the person their data. And nothing installs silently:
   Android shows its own screen and the person taps install. An app that replaces itself without
   that screen would be a worse thing to ship than an app that never updates.

   FERRY adds one condition of its own: it will not start an install while a transfer is running.
   The row says so in a sentence and the transfer is left alone. */
final class Update {
    private static final java.util.regex.Pattern RELEASE_ASSET = java.util.regex.Pattern.compile(
        "^(https://github\\.com/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+/releases/download/[A-Za-z0-9._-]+/[^/]+" +
        "|https://aethon-dl\\.aethongroup\\.workers\\.dev/gh/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+/[^/]+)$");

    static final int REQ_UNKNOWN = 602;

    private static String pendingUrl = null;
    private static String pendingSha = null;
    private static String pendingName = null;
    private static volatile boolean running = false;

    /* Android 8 and up makes "install unknown apps" a per app switch. Below 8 it is one global
       switch the person finds in Settings themselves, so there is nothing to check here. */
    static boolean needsUnknownSources(Activity act) {
        if (Build.VERSION.SDK_INT < 26) return false;
        try {
            return !act.getPackageManager().canRequestPackageInstalls();
        } catch (Throwable e) {
            return false;
        }
    }

    /* the exact screen for this app, not the general list of every app that can install things */
    static void openUnknownSources(Activity act) {
        try {
            act.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + act.getPackageName())), REQ_UNKNOWN);
        } catch (Throwable e) {
            try {
                act.startActivityForResult(new Intent(Settings.ACTION_SECURITY_SETTINGS), REQ_UNKNOWN);
            } catch (Throwable e2) {
                MainActivity.js("window.__upd&&window.__upd('noperm','')");
            }
        }
    }

    /* The feed is read here rather than in the page: the page lives on a loopback origin, and a
       cross origin fetch would depend on CORS headers the host may never send. The body is handed
       to the page as a string and parsed there, so the page still owns the decision. */
    static void check(final Activity act, final String feedUrl) {
        if (feedUrl == null || feedUrl.isEmpty()) return;
        new Thread(new Runnable() {
            @Override public void run() {
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(feedUrl).openConnection();
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(15000);
                    c.setRequestProperty("Accept", "application/json");
                    c.setInstanceFollowRedirects(true);
                    int code = c.getResponseCode();
                    if (code < 200 || code >= 300) {
                        MainActivity.js("window.__upd&&window.__upd('nofeed','HTTP " + code + "')");
                        return;
                    }
                    InputStream in = c.getInputStream();
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                    try { in.close(); } catch (Throwable e) {}
                    String body = bo.toString("UTF-8");
                    /* A pointer is not a build. Before the page is told an update exists, the
                       package the router names has to be a release asset that really answers.
                       If that cannot be established the page is told nothing, because a banner
                       that leads a phone to nothing is worse than no banner. */
                    if (!publishedAsset(body)) {
                        MainActivity.js("window.__upd&&window.__upd('nofeed','the router names no published build')");
                        return;
                    }
                    MainActivity.js("window.__upd&&window.__upd('feed'," + JSONObject.quote(body) + ")");
                } catch (Throwable e) {
                    String m = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
                    MainActivity.js("window.__upd&&window.__upd('nofeed','" + esc(m) + "')");
                } finally {
                    if (c != null) { try { c.disconnect(); } catch (Throwable e) {} }
                }
            }
        }).start();
    }

    static void request(Activity act, String url, String sha, long size, String name) {
        if (running) { MainActivity.js("window.__upd&&window.__upd('busy','')"); return; }
        /* the one condition FERRY adds: a transfer in flight is never replaced by an installer
           screen, and the person is told why rather than being queued behind it */
        if (FerryService.inFlightNow() > 0) { MainActivity.js("window.__upd&&window.__upd('transfer','')"); return; }
        pendingUrl = url;
        pendingSha = sha == null ? "" : sha.trim().toLowerCase(Locale.US);
        pendingName = name == null ? "" : name;
        if (needsUnknownSources(act)) {
            MainActivity.js("window.__upd&&window.__upd('needsource','')");
            openUnknownSources(act);
            return;
        }
        start(act);
    }

    /* called when the person comes back from the switch: continue the install they already asked
       for, without making them find the button again */
    static void resume(Activity act) {
        if (pendingUrl == null || running) return;
        if (needsUnknownSources(act)) {
            MainActivity.js("window.__upd&&window.__upd('noperm','')");
            return;
        }
        start(act);
    }

    private static void start(final Activity act) {
        final String url = pendingUrl, sha = pendingSha, name = pendingName;
        pendingUrl = null;
        running = true;
        MainActivity.js("window.__upd&&window.__upd('started','')");
        new Thread(new Runnable() {
            @Override public void run() {
                File tmp = new File(act.getCacheDir(), "update.apk");
                try {
                    String got = Fetch.download(url, tmp, 0, new Fetch.Progress() {
                        @Override public void onProgress(int pct, long g, long t) { progress(pct, g, t); }
                    });
                    if (!sha.isEmpty() && !sha.equals(got)) {
                        tmp.delete();
                        MainActivity.js("window.__upd&&window.__upd('badhash','" + got + "')");
                        running = false;
                        return;
                    }
                    MainActivity.js("window.__upd&&window.__upd('verifying','')");
                    install(act, tmp, name);
                } catch (Throwable e) {
                    tmp.delete();
                    String m = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
                    MainActivity.js("window.__upd&&window.__upd('failed','" + esc(m) + "')");
                    running = false;
                }
            }
        }).start();
    }

    private static String esc(String s) {
        return s.replace("\\", " ").replace("'", " ").replace("\n", " ");
    }

    private static void progress(int pct, long got, long total) {
        MainActivity.js("window.__upd&&window.__upd('progress','" + pct + "','" + got + "','" + total + "')");
    }

    /* The installer, not our own file handling, decides where the package lives, so the app never
       needs to expose a file to another app through a provider. */
    private static void install(Activity act, File apk, String name) throws Exception {
        PackageInstaller pi = act.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        /* this app's own package and nothing else: the permission is never a way to install
           anything a feed happens to name */
        try { p.setAppPackageName(act.getPackageName()); } catch (Throwable e) {}
        int id = pi.createSession(p);
        PackageInstaller.Session s = pi.openSession(id);
        try {
            InputStream in = new FileInputStream(apk);
            OutputStream os = s.openWrite("base.apk", 0, apk.length());
            byte[] buf = new byte[64 * 1024];
            int n;
            try {
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                os.flush();
            } finally {
                try { in.close(); } catch (Throwable e) {}
                try { os.close(); } catch (Throwable e) {}
            }
            Intent done = new Intent(act, InstallReceiver.class).setAction(InstallReceiver.ACTION);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
            PendingIntent cb = PendingIntent.getBroadcast(act, id, done, flags);
            MainActivity.js("window.__upd&&window.__upd('installing','')");
            s.commit(cb.getIntentSender());
        } catch (Throwable e) {
            try { s.abandon(); } catch (Throwable e2) {}
            throw e;
        } finally {
            try { s.close(); } catch (Throwable e) {}
            running = false;
        }
    }

    /* The pointer must name a release asset on a path only a publish can create, and that asset
       must answer. The sha256 in the pointer is still checked against the bytes at install time;
       this is the alarm that stops an offer that leads nowhere. */
    static boolean publishedAsset(String body) {
        HttpURLConnection h = null;
        try {
            JSONObject o = new JSONObject(body);
            String apk = o.optString("url", "");
            String sha = o.optString("sha256", "").trim();
            if (!sha.matches("[0-9a-fA-F]{64}")) return false;
            if (!RELEASE_ASSET.matcher(apk).matches()) return false;
            h = (HttpURLConnection) new URL(apk).openConnection();
            h.setInstanceFollowRedirects(true);
            h.setConnectTimeout(10000);
            h.setReadTimeout(15000);
            h.setRequestMethod("HEAD");
            int code = h.getResponseCode();
            return code >= 200 && code < 300;
        } catch (Throwable e) {
            return false;
        } finally {
            if (h != null) { try { h.disconnect(); } catch (Throwable e) {} }
        }
    }
}
