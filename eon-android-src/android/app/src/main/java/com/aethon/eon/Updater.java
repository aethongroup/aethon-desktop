package com.aethon.eon;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.util.Log;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * EON updates itself inside the app.
 *
 * The page asks, the wrapper answers. The page never fetches an APK and never sees a file path: it calls
 * updateCheck(), gets one JSON line back, and if there is a newer build it calls updateApply() and polls
 * updateState() while the download runs. The installer is the system's own, handed a URI the download
 * manager owns - the same route CORTEX takes, and deliberately not a FileProvider, because a provider
 * means a dependency and a manifest entry for a file the system already has a URI for.
 *
 * Nur's updater is the reference for the parts that are not obvious: a download that finishes while the app
 * is behind cannot start the installer (Android 10+ refuses), so the file waits for the next resume; and a
 * check that could not reach the feed says so instead of reporting "up to date".
 */
final class Updater {

    private static final String TAG = "EON-UPDATE";
    // The router answers one flat row per product and platform: product, os, version, tag, repo, file, url,
    // sha256. Asking for the row directly is the whole lookup - there is no tree to walk.
    // 2026-12-13: this named the Worker host. The Worker is a routing layer that has been rate-limited
    // and allowance-limited twice this week - it answered 429 to every path, including its own root - and
    // an address compiled into a shipped app is the worst thing to point at one, because the app cannot
    // change it from the field. datum-dl.pages.dev answers the same flat row as a static route and costs
    // no Worker requests. An installed build keeps the old address until it updates itself, so the Worker
    // route has to keep answering until the field has moved; do not remove it early.
    private static final String VERSIONS = "https://datum-dl.pages.dev/version/eon/android";

    /**
     * The address the check asks, which a proof may point elsewhere.
     *
     * The production row is a constant above. A proof needs the app to find a newer version while it is not the
     * newest build - and the newest build is the one the router serves - so the address is overridable from a file
     * inside the app's own external files directory. Only this app and adb can write there: it is not a setting, it
     * is a seam a harness uses, and with no file present the production address is the only one ever asked.
     */
    private static String versionsUrl(Context ctx) {
        try {
            java.io.File f = new java.io.File(ctx.getExternalFilesDir(null), "feed-base.txt");
            if (f.isFile() && f.length() > 0 && f.length() < 512) {
                String base = new String(java.nio.file.Files.readAllBytes(f.toPath()), "UTF-8").trim();
                if (base.startsWith("http://") || base.startsWith("https://")) {
                    if (!base.endsWith("/")) base = base + "/";
                    Log.i(TAG, "feed base overridden for this run: " + base);
                    return base + "version/eon/android";
                }
            }
        } catch (Throwable t) {
            Log.i(TAG, "feed base override unreadable, using production: " + t);
        }
        return VERSIONS;
    }

    // One update at a time, and the state the page polls. Static because the page's calls and the
    // download receiver arrive on different threads and different moments of the same process.
    private static volatile String state = "idle";
    private static volatile String version = "";
    private static volatile String note = "";
    private static volatile int pct = 0;
    private static volatile long downloadId = -1;
    private static volatile Uri readyUri = null;
    private static boolean inFront = false;
    private static BroadcastReceiver receiver = null;

    private Updater() {
    }

    static void onResume(Activity act) {
        inFront = true;
        // A downloaded APK that the installer has already taken is dead weight in the app's own storage,
        // and a person who opens the folder should not find a stray package there.
        if (readyUri == null && downloadId >= 0 && !"downloading".equals(state)) sweep(act);
        // A download that finished while the app was behind was kept for exactly this moment.
        if (readyUri != null && act != null && !act.isFinishing() && canInstall(act)) {
            Uri uri = readyUri;
            readyUri = null;
            state = "ready";
            install(act, uri);
        }
    }

    static void onPause() {
        inFront = false;
    }

    /** The host answered, and it could not answer this question: a refusal carrying its status. Not a 404
     *  - that is a platform with no published build - and never "you are offline". */
    private static final class Refused extends Exception {
        final int code;
        Refused(int code) {
            super("the release list answered " + code + ", so whether a newer build exists was not measured");
            this.code = code;
        }
    }

    /** Backoff between the three attempts of one check. */
    private static final long[] RETRY_MS = {0L, 1500L, 4000L};

    /**
     * The feed row, or null when the platform has no published build. Three attempts with backoff: a
     * refusal is a fact about this moment and the next attempt can clear it, and one failure at the moment
     * a phone wakes is not an answer either.
     */
    private static JSONObject fetchRow(final String feedUrl) throws Exception {
        Throwable last = null;
        for (int attempt = 0; attempt < RETRY_MS.length; attempt++) {
            if (RETRY_MS[attempt] > 0) {
                Thread.sleep(RETRY_MS[attempt]);
            }
            try {
                Log.i(TAG, "release list: " + feedUrl + " (attempt " + (attempt + 1) + " of " + RETRY_MS.length + ")");
                HttpURLConnection c = (HttpURLConnection) new URL(feedUrl).openConnection();
                c.setRequestProperty("Accept", "application/json");
                c.setRequestProperty("User-Agent", "EON-Android");
                c.setConnectTimeout(15000);
                c.setReadTimeout(15000);
                /* THE STATUS IS READ BEFORE THE BODY. getInputStream() throws on any 4xx or 5xx, so before
                   this the app could not tell a platform with nothing to install from a host that refused
                   the question - and the caller called both of them "offline". */
                final int code = c.getResponseCode();
                if (code == 404) {
                    c.disconnect();
                    return null;
                }
                if (code < 200 || code >= 300) {
                    c.disconnect();
                    throw new Refused(code);
                }
                StringBuilder sb = new StringBuilder();
                try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                    String line;
                    while ((line = r.readLine()) != null) sb.append(line);
                } finally {
                    c.disconnect();
                }
                return new JSONObject(sb.toString());
            } catch (Throwable t) {
                last = t;
                Log.i(TAG, "update check attempt " + (attempt + 1) + " failed: " + t);
            }
        }
        if (last instanceof Exception) throw (Exception) last;
        throw new Exception(String.valueOf(last));
    }

    /** One JSON line: the page parses it and draws from it. Never a dialog, never a shade entry. */
    static String check(final Activity act) {
        if (act == null) return "{\"ok\":false,\"reason\":\"no-activity\"}";
        if ("downloading".equals(state)) return "{\"ok\":true,\"available\":false,\"state\":\"downloading\"}";
        state = "checking";
        try {
            final String feedUrl = versionsUrl(act);
            JSONObject row = fetchRow(feedUrl);
            if (row == null) {
                state = "none";
                version = "";
                Log.i(TAG, "release list: eon/android answered 404, so this platform has no published build");
                return "{\"ok\":true,\"available\":false,\"version\":\"\"}";
            }
            String v = row.optString("version", "");
            String url = row.optString("url", "");
            if (v.isEmpty() || url.isEmpty()) {
                // A row without a version or a url is not "no update": it is a feed that did not answer the
                // question, and saying so is what stops it reading as up to date forever.
                state = "offline";
                note = "the feed row carries no version or no url";
                Log.i(TAG, "update check could not measure: " + note);
                return "{\"ok\":false,\"offline\":true,\"reason\":" + JSONObject.quote(note) + "}";
            }
            Log.i(TAG, "release list: eon android " + v + " at " + url);
            if (!isNewer(v, installedVersion(act))) {
                state = "none";
                version = v;
                return "{\"ok\":true,\"available\":false,\"version\":" + JSONObject.quote(v) + "}";
            }
            state = "available";
            version = v;
            rowUrl = url;
            return "{\"ok\":true,\"available\":true,\"version\":" + JSONObject.quote(v)
                    + ",\"installed\":" + JSONObject.quote(installedVersion(act)) + "}";
        } catch (Throwable t) {
            /* A REFUSAL IS NOT "OFFLINE". Until 2026-12-19 every failure landed in one branch and the app
               told the person it was offline, so a host answering 1027 for a spent daily allowance - on a
               phone with full signal - read as no network at all. A refusal now carries its status and is
               reported as a refusal, retried three times above before it is reported. */
            if (t instanceof Refused) {
                final int code = ((Refused) t).code;
                state = "refused";
                note = String.valueOf(t);
                Log.i(TAG, "update check refused with HTTP " + code + " - this is not offline");
                return "{\"ok\":false,\"refused\":true,\"status\":" + code
                        + ",\"reason\":" + JSONObject.quote(note) + "}";
            }
            // Not "up to date". A check that read nothing has not measured anything.
            state = "offline";
            note = String.valueOf(t);
            Log.i(TAG, "update check could not measure: " + t);
            return "{\"ok\":false,\"offline\":true,\"reason\":" + JSONObject.quote(note) + "}";
        }
    }

    /** Starts the download and returns at once; the page polls updateState() for the rest. */
    static String apply(final Activity act) {
        if (act == null) return "{\"ok\":false,\"reason\":\"no-activity\"}";
        if (readyUri != null) {
            if (!canInstall(act)) return "{\"ok\":false,\"reason\":\"unknown-sources\"}";
            Uri uri = readyUri;
            readyUri = null;
            install(act, uri);
            return "{\"ok\":true,\"installing\":true}";
        }
        if ("downloading".equals(state)) return "{\"ok\":true,\"downloading\":true}";
        if (version.isEmpty()) return "{\"ok\":false,\"reason\":\"no-version\"}";
        try {
            final String url = rowUrl;
            if (url == null || url.isEmpty()) return "{\"ok\":false,\"reason\":\"no-url\"}";
            final String fileName = "EON-" + version + ".apk";
            DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) return "{\"ok\":false,\"reason\":\"no-download-manager\"}";
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle("EON " + version);
            req.setMimeType("application/vnd.android.package-archive");
            // VISIBILITY_HIDDEN, because our apps do not appear in the notification shade: the only entry
            // we are allowed there is a media session while audio plays. The card's own progress line is
            // the progress. If a shade entry appears anyway on the image this is tested on, that is a FAIL
            // and the download moves in-app rather than a notification being tolerated.
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_HIDDEN);
            req.setDestinationInExternalFilesDir(act, Environment.DIRECTORY_DOWNLOADS, fileName);
            final Activity activity = act;
            downloadId = dm.enqueue(req);
            state = "downloading";
            pct = 0;
            Log.i(TAG, "update downloading " + url + " as " + fileName);
            watch(activity);
            return "{\"ok\":true,\"downloading\":true}";
        } catch (Throwable t) {
            state = "failed";
            note = String.valueOf(t);
            Log.i(TAG, "update could not be queued: " + t);
            return "{\"ok\":false,\"reason\":\"queue\"}";
        }
    }

    /** What the page draws. Cheap enough to poll once a second while a download runs. */
    static String stateJson() {
        StringBuilder sb = new StringBuilder("{");
        sb.append("\"state\":").append(JSONObject.quote(state));
        sb.append(",\"version\":").append(JSONObject.quote(version));
        sb.append(",\"pct\":").append(pct);
        if (!note.isEmpty()) sb.append(",\"note\":").append(JSONObject.quote(note));
        return sb.append("}").toString();
    }

    private static volatile String rowUrl = "";

    private static void watch(final Activity act) {
        if (receiver != null) return;
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (id != downloadId) return;
                try {
                    context.unregisterReceiver(this);
                } catch (Throwable ignored) {
                }
                receiver = null;
                DownloadManager dm = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
                Uri uri = dm == null ? null : dm.getUriForDownloadedFile(id);
                if (uri == null) {
                    state = "failed";
                    note = "the download produced no file";
                    Log.i(TAG, "update download produced no file");
                    return;
                }
                pct = 100;
                Log.i(TAG, "update downloaded " + uri);
                if (!inFront) {
                    // Android 10+ refuses to start an activity from behind, and the installer is an
                    // activity: kept for the next resume rather than dropped.
                    readyUri = uri;
                    state = "ready";
                    Log.i(TAG, "update downloaded while the app is behind: installer waits for resume");
                    return;
                }
                state = "ready";
                install(act, uri);
            }
        };
        ContextCompat.registerReceiver(act, receiver,
                new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED);
    }

    private static boolean canInstall(Activity act) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || act.getPackageManager().canRequestPackageInstalls();
    }

    private static void install(Activity act, Uri apkUri) {
        if (!canInstall(act)) {
            readyUri = apkUri;
            state = "ready";
            Log.i(TAG, "update blocked: install-unknown-apps is off, kept the file");
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + act.getPackageName()));
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(settings);
            } catch (Throwable t) {
                Log.i(TAG, "could not open the unknown-sources screen: " + t);
            }
            return;
        }
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(apkUri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Log.i(TAG, "update installer starting for " + apkUri);
        try {
            act.startActivity(i);
        } catch (Throwable t) {
            state = "failed";
            note = String.valueOf(t);
            Log.i(TAG, "installer would not start: " + t);
        }
    }

    /* What is installed, read from the package manager rather than from BuildConfig: this wrapper does not
       generate BuildConfig (AGP 8 leaves it off unless a module asks for it), and a version that has to be
       generated to exist is a version the updater would fail to compile without. The package manager is the
       same answer the installer and the system already agree on. */
    /* Remove the packages this updater downloaded on earlier runs. App-private external storage, so nobody
       else can see them, and the current download is left alone while it is running. */
    private static void sweep(Context ctx) {
        try {
            java.io.File dir = ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir == null) return;
            java.io.File[] files = dir.listFiles();
            if (files == null) return;
            for (java.io.File f : files) {
                if (!f.getName().startsWith("EON-") || !f.getName().endsWith(".apk")) continue;
                if (f.delete()) Log.i(TAG, "removed a finished update package: " + f.getName());
            }
        } catch (Throwable t) {
            Log.i(TAG, "could not sweep old packages: " + t);
        }
    }

    private static String installedVersion(Context ctx) {
        try {
            return ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionName;
        } catch (Throwable t) {
            Log.i(TAG, "installed version unreadable: " + t);
            return "";
        }
    }

    private static boolean isNewer(String candidate, String installed) {
        int[] a = parts(candidate);
        int[] b = parts(installed);
        int n = Math.max(a.length, b.length);
        for (int i = 0; i < n; i++) {
            int x = i < a.length ? a[i] : 0;
            int y = i < b.length ? b[i] : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    private static int[] parts(String v) {
        String[] bits = v.split("[^0-9]+");
        int n = 0;
        for (String b : bits) if (!b.isEmpty()) n++;
        int[] out = new int[n];
        int k = 0;
        for (String b : bits) if (!b.isEmpty()) out[k++] = Integer.parseInt(b);
        return out;
    }
}
