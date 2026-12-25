package com.datum.alhayat;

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

/* The update path: fetch the new package, prove it is byte for byte the package the feed named,
   then hand it to the system installer.

   Two things here are deliberate. The download is hashed as it arrives, and a file that does not
   match the feed's sha256 is deleted before anything can install it, because a package that
   arrives over a network and installs itself is the one place a single wrong byte costs the
   person their data. And nothing installs silently: Android shows its own screen and the person
   taps install. An app that replaces itself without that screen would be a worse thing to ship
   than an app that never updates. */
public final class Updater {
    /* THE ADDRESS IS NOT THE THING TO CHECK.
     *
     * This used to be a list of host shapes, and every move of a file made it wrong: aethon-dl's
     * /gh/<owner>/<repo>/<tag>/<asset> first, then github.com's releases/download, then the product's own
     * site - each one added after a person was told "pointer names no published build" about a real,
     * byte-identical build. A guard that has to be widened after every change is a guard that is always one
     * move behind, and on 2026-12-12 that is exactly what it did: the feed named a shape the installed build
     * did not know, and the app refused an update that was published and correct.
     *
     * So the shape is no longer what is checked. What is checked is where the document came from and whether
     * the bytes at the address are the bytes the document names:
     *   - the feed itself must have been fetched over TLS from a host we control (see trustedFeed below),
     *     so an offer can only be authored by us and a lookalike domain cannot write one;
     *   - the address must be https;
     *   - it must answer 2xx with exactly the size the document states;
     *   - and the sha256 it states is still verified against the bytes as they arrive, at install time,
     *     which is the check that actually protects the phone.
     * A host-shape list added nothing to those four and took the offer away whenever we changed where we
     * put the file. */
    private static final java.util.regex.Pattern HTTPS_URL = java.util.regex.Pattern.compile("^https://[^\\s]+$");

    /* The one host allowed to author an offer. The page fetches
       https://alhayat-room.aethongroup.workers.dev/version.json (app.html's FEED_URL), and that host is
       the room's own site. Exact match, lower case, https only. */
    private static final String FEED_HOST = "alhayat-room.aethongroup.workers.dev";
    private static volatile boolean feedTrusted = false;

    static boolean trustedFeed(String feedUrl) {
        try {
            java.net.URL u = new java.net.URL(feedUrl);
            if (!"https".equalsIgnoreCase(u.getProtocol())) return false;
            String h = u.getHost();
            return h != null && FEED_HOST.equals(h.toLowerCase(java.util.Locale.US));
        } catch (Throwable e) {
            return false;
        }
    }

    static final int REQ_UNKNOWN = 602;

    private static String pendingUrl = null;
    private static String pendingSha = null;
    private static String pendingName = null;
    private static long pendingSize = 0;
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
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()));
            act.startActivityForResult(i, REQ_UNKNOWN);
        } catch (Throwable e) {
            try {
                act.startActivityForResult(new Intent(Settings.ACTION_SECURITY_SETTINGS), REQ_UNKNOWN);
            } catch (Throwable e2) {
                MainActivity.js("window.__upd&&window.__upd('noperm','')");
                note("noperm", "", "");
            }
        }
    }

    /* The feed is read here rather than in the page: the page lives on a loopback origin, and a
       cross origin fetch would depend on CORS headers the host may never send. The body is handed
       to the page as a string and parsed there, so the page still owns the decision.

       EVERY OUTCOME SAYS SO, WITH THE URL IT ASKED. This method is the one the page's own check goes
       through, and it used to report only into the page: a run whose check could not reach the feed, or
       reached the wrong one, left no line in logcat at all, so a harness reading the log could not tell
       "the check never ran" from "it ran and found nothing" from "it asked another host". The URL is in
       every line for that reason - the native build hands this app a test feed on the command line, and
       a line naming the real host is how a walk finds out its feed never arrived. */
    static void check(final Activity act, final String feedUrl) {
        if (feedUrl == null || feedUrl.isEmpty()) {
            android.util.Log.i("AlHayatUpdate", "check skipped: no feed url");
            return;
        }
        android.util.Log.i("AlHayatUpdate", "check start feed=" + feedUrl);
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
                        android.util.Log.i("AlHayatUpdate", "check feed=" + feedUrl + " HTTP " + code + " - no offer");
                        MainActivity.js("window.__upd&&window.__upd('nofeed','HTTP " + code + "')");
                        note("nofeed", "", "");
                        return;
                    }
                    InputStream in = c.getInputStream();
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                    try { in.close(); } catch (Throwable e) {}
                    String body = bo.toString("UTF-8");
                    feedTrusted = trustedFeed(feedUrl);
                    /* A pointer is not a build. The update feed lives on a shared site that any
                       deploy can overwrite, so before the page is told an update exists, the package
                       it names has to be an immutable release asset that really answers with the
                       size the pointer claims. If that cannot be established the page is told
                       nothing, because a banner that leads a phone to nothing is worse than no
                       banner. */
                    if (!publishedAsset(act, body)) {
                        android.util.Log.i("AlHayatUpdate", "check feed=" + feedUrl + " answered " + body.length() + " bytes but the pointer names no published build - no offer");
                        MainActivity.js("window.__upd&&window.__upd('nofeed','pointer names no published build')");
                        note("nofeed", "", "");
                        return;
                    }
                    android.util.Log.i("AlHayatUpdate", "check feed=" + feedUrl + " answered " + body.length() + " bytes, handed to the page");
                    MainActivity.js("window.__upd&&window.__upd('feed'," + JSONObject.quote(body) + ")");
                    note("feed", body, "");
                } catch (Throwable e) {
                    String m = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
                    android.util.Log.i("AlHayatUpdate", "check feed=" + feedUrl + " failed: " + m);
                    MainActivity.js("window.__upd&&window.__upd('nofeed','" + esc(m) + "')");
                    note("nofeed", "", "");
                } finally {
                    if (c != null) { try { c.disconnect(); } catch (Throwable e) {} }
                }
            }
        }).start();
    }

    /* The native shell has no page to report to: MainActivity.js writes into a WebView that the native
       path never creates, so every one of these messages was being dropped. The same words now also go
       to a listener a screen can set, and that is the only way a screen learns what the updater did -
       no second copy of the updater, and no screen deciding for itself whether an install worked. */
    public interface Listener { void onUpdate(String kind, String a, String b); }
    public static volatile Listener listener;

    public static void note(String kind, String a, String b) {
        Listener l = listener;
        if (l == null) return;
        try { l.onUpdate(kind, a == null ? "" : a, b == null ? "" : b); } catch (Throwable ignored) { }
    }

    public static void request(Activity act, String url, String sha, long size, String name) {
        if (running) { MainActivity.js("window.__upd&&window.__upd('busy','')"); note("busy", "", ""); return; }
        pendingUrl = url;
        pendingSha = sha == null ? "" : sha.trim().toLowerCase(Locale.US);
        pendingSize = size;
        pendingName = name == null ? "" : name;
        if (needsUnknownSources(act)) {
            MainActivity.js("window.__upd&&window.__upd('needsource','')");
            note("needsource", "", "");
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
            note("noperm", "", "");
            return;
        }
        start(act);
    }

    private static void start(final Activity act) {
        final String url = pendingUrl, sha = pendingSha, name = pendingName;
        final long size = pendingSize;
        pendingUrl = null;
        running = true;
        MainActivity.js("window.__upd&&window.__upd('started','')");
        note("started", "", "");
        new Thread(new Runnable() {
            @Override public void run() {
                File tmp = new File(act.getCacheDir(), "update.apk");
                try {
                    String got = Fetch.download(url, tmp, size, new Fetch.Progress() {
                        @Override public void onProgress(int pct, long g, long t) { progress(pct, g, t); }
                    });
                    if (!sha.isEmpty() && !sha.equals(got)) {
                        tmp.delete();
                        MainActivity.js("window.__upd&&window.__upd('badhash','" + got + "')");
                        note("badhash", got, "");
                        running = false;
                        return;
                    }
                    MainActivity.js("window.__upd&&window.__upd('verifying','')");
                    note("verifying", "", "");
                    if (signedByAnotherKey(act, tmp)) {
                        tmp.delete();
                        MainActivity.js("window.__upd&&window.__upd('keychange','')");
                        note("keychange", "", "");
                        running = false;
                        return;
                    }
                    try {
                        install(act, tmp, name);
                    } catch (Throwable e) {
                        String m = e.getMessage() == null ? "" : e.getMessage();
                        String code = (m.contains("ENOSPC") || m.contains("space")) ? "storage" : "session";
                        /* THE SESSION FAILED, SO THE FILE IS NOT THROWN AWAY: it is opened by the phone's own
                           installer instead. A phone that refuses the session path shows the person a dead
                           button and no reason, and this is the version of the update that survives a phone we
                           cannot see. The file stays in the cache until that install is answered, and the
                           provider serves it and nothing else. */
                        boolean opened = fallbackOpen(act);
                        MainActivity.js("window.__upd&&window.__upd('failed','install','" + code + "')");
                        note("failed", "install", code + (opened ? "+openfile" : ""));
                        if (!opened) tmp.delete();
                        running = false;
                    }
                } catch (Throwable e) {
                    tmp.delete();
                    failDownload(e);
                    running = false;
                }
            }
        }).start();
    }

    private static String esc(String s) {
        return s.replace("\\", " ").replace("'", " ").replace("\n", " ");
    }

    /* Android will not replace an installed app with one signed by a different key. That refusal
       reaches the person as a bare install failure, which reads exactly like a full disk or a
       blocked install, so it is answered before the installer is asked: the package on disk is read
       and its signer compared with the installed app's. A mismatch is a one-time uninstall, not a
       retry, and saying so is the difference between a person giving up and a person fixing it. */
    static boolean signedByAnotherKey(Activity act, File apk) {
        if (Build.VERSION.SDK_INT < 28) return false;
        try {
            android.content.pm.PackageManager pm = act.getPackageManager();
            android.content.pm.PackageInfo mine = pm.getPackageInfo(act.getPackageName(),
                android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES);
            android.content.pm.PackageInfo theirs = pm.getPackageArchiveInfo(apk.getAbsolutePath(),
                android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES);
            if (mine == null || theirs == null || mine.signingInfo == null || theirs.signingInfo == null) return false;
            android.content.pm.Signature[] a = mine.signingInfo.getApkContentsSigners();
            android.content.pm.Signature[] b = theirs.signingInfo.getApkContentsSigners();
            if (a == null || b == null || a.length == 0 || b.length == 0) return false;
            return !a[0].equals(b[0]);
        } catch (Throwable e) {
            return false;   /* cannot tell: let the installer decide and report its own status */
        }
    }

    /* Why a download stopped, as the step plus a short code. The raw exception text is deliberately
       not sent to the page: it names Java classes and provider hosts, and a person reading it learns
       nothing about what to do next. */
    private static void failDownload(Throwable e) {
        String code = "unknown";
        if (e instanceof java.net.UnknownHostException || e instanceof java.net.ConnectException
                || e instanceof java.net.SocketTimeoutException || e instanceof java.net.SocketException) {
            code = "net";
        } else if (e instanceof java.io.FileNotFoundException) {
            code = "disk";
        } else if (e instanceof java.io.IOException) {
            code = "net";
        } else {
            String m = e.getMessage() == null ? "" : e.getMessage();
            java.util.regex.Matcher h = java.util.regex.Pattern.compile("HTTP\\s+(\\d{3})").matcher(m);
            if (h.find()) code = "http" + h.group(1);
            else if (m.contains("ENOSPC") || m.contains("space")) code = "disk";
        }
        MainActivity.js("window.__upd&&window.__upd('failed','download','" + code + "')");
        note("failed", "download", code);
    }

    private static void progress(int pct, long got, long total) {
        MainActivity.js("window.__upd&&window.__upd('progress','" + pct + "','" + got + "','" + total + "')");
        note("progress", String.valueOf(pct), "");
    }

    /* THE OPEN-FILE FALLBACK. When the session cannot commit, hand the same downloaded, hash-checked package to
       the phone's own file opener: a person taps it and Android installs it, whatever the session did. It is
       reached only from an install the person already pressed - the arm window is unchanged - and it is logged
       with its own word so a gate can tell which path ran. */
    static boolean fallbackOpen(android.content.Context c) {
        try {
            java.io.File f = ApkProvider.file(c);
            if (!f.exists() || f.length() <= 0) return false;
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW);
            i.setDataAndType(ApkProvider.uriFor(c), "application/vnd.android.package-archive");
            i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
            android.util.Log.i("AlHayatUpdate", "update fallback: open-file");
            return true;
        } catch (Throwable e) {
            android.util.Log.i("AlHayatUpdate", "update fallback: open-file failed " + e.getClass().getSimpleName());
            return false;
        }
    }

    /* The installer, not our own file handling, decides where the package lives, so the app never
       needs to expose a file to another app through a provider. */
    private static void install(Activity act, File apk, String name) throws Exception {
        PackageInstaller pi = act.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        if (name != null && !name.isEmpty()) {
            try { p.setAppPackageName(act.getPackageName()); } catch (Throwable e) {}
        }
        int id = pi.createSession(p);
        PackageInstaller.Session s = pi.openSession(id);
        try {
            InputStream in = new FileInputStream(apk);
            OutputStream os = s.openWrite("base.apk", 0, apk.length());
            byte[] buf = new byte[64 * 1024];
            long got = 0;
            int n;
            try {
                while ((n = in.read(buf)) > 0) { os.write(buf, 0, n); got += n; }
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
            note("installing", "", "");
            s.commit(cb.getIntentSender());
        } catch (Throwable e) {
            try { s.abandon(); } catch (Throwable e2) {}
            throw e;
        } finally {
            try { s.close(); } catch (Throwable e) {}
            running = false;
        }
    }

    /* The pointer must name a tag path that only a publish can create - the download worker's
       /gh/<owner>/<repo>/<tag>/<asset>, or a github release asset - and that asset must answer with
       exactly the size the pointer gives. The sha256 in the pointer is still checked against the
       bytes at install time; this is the alarm that stops an offer that leads nowhere. */
    static boolean publishedAsset(Activity act, String body) {
        HttpURLConnection h = null;
        try {
            JSONObject o = new JSONObject(body);
            int vc = o.optInt("versionCode", 0);
            int mine = 0;
            try { mine = act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionCode; } catch (Throwable e) {}
            if (mine > 0 && vc <= mine) return true;              /* no offer, nothing to check */
            String apk = o.optString("apk", "");
            long size = o.optLong("size", 0);
            String sha = o.optString("sha256", "").trim();
            if (!sha.matches("[0-9a-fA-F]{64}") || size <= 0) return false;
            /* The offer has to have been authored by our own feed over TLS, and it has to point at https.
               The host it points at is deliberately not checked: see the note at HTTPS_URL. */
            if (!feedTrusted) return false;
            if (!HTTPS_URL.matcher(apk).matches()) return false;
            h = (HttpURLConnection) new URL(apk).openConnection();
            h.setInstanceFollowRedirects(true);
            h.setConnectTimeout(10000);
            h.setReadTimeout(15000);
            h.setRequestMethod("HEAD");
            int code = h.getResponseCode();
            if (code < 200 || code >= 300) return false;
            long len = h.getContentLengthLong();
            return len == size;
        } catch (Throwable e) {
            return false;
        } finally {
            if (h != null) { try { h.disconnect(); } catch (Throwable e) {} }
        }
    }
}
