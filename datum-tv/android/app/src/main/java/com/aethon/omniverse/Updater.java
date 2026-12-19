package com.aethon.omniverse;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;


/* BuildConfig is generated into the namespace, which is com.datum.tv for this package: the class that reads
   the feed base and the version is that one, not a copy of CORTEX's. */
import com.datum.tv.BuildConfig;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * CORTEX updates itself inside the app.
 *
 * The page already carries the whole update panel - "Check for updates", the download bar, "Install and
 * restart" - and it asks for it through window.aethonDesktop.updateCheck() / updateApply() /
 * onUpdateProgress(). Until this file existed there was no such object in an APK: the page called a
 * desktop preload bridge that an Android package does not have, so the panel's own code path never ran
 * and nothing happened. That is the defect this closes, and the page is not touched to close it - the
 * shim in MainActivity turns those three names into real Promises over this class.
 *
 * The reference for the mechanics is Nur's Updater: ask the router for one row for this product and
 * platform, compare it with the installed version, download with DownloadManager, hand the APK to the
 * system installer through the download provider's own content URI, and keep the yes if the person has to leave to allow
 * installs. Three outcomes and no fourth: it found a newer release, it found none, or it could not
 * measure - and "could not measure" is said as itself rather than as "up to date", because an updater
 * that reports current because its read failed is worse than one that says nothing.
 */
final class Updater {

    private static final String TAG = "CORTEX";
    // One flat row per product and platform: product, os, version, tag, repo, file, url, sha256.
    // The base is a build field, not a literal: production by default, and overridable only at build time
    // so the self-update proof can serve a feed on the emulator's own host. A shipped APK names production.
    /* The product this package is, and the row it asks for. CORTEX's file with these two lines changed:
       the updater itself is taken as it is (datum-tv/LANE.md, decision 2), because it is the one component that
       can brick a phone or lie about being current, and it is already measured on a phone and in the gate. */
    private static final String VERSIONS = BuildConfig.FEED_BASE + "/version/datum-tv/android";
    private static final String PRODUCT = "datum-tv";

    /** Where a result goes: the page, through the bridge. Never a dialog - the page owns the look. */
    interface Sink {
        void send(String json);
    }

    private static boolean inFront = false;
    private static boolean downloading = false;
    // The download the person already said yes to, waiting for something outside the app: the
    // "install unknown apps" switch, or the app being in front again.
    private static File pendingApk = null;
    // The content URI DownloadManager hands out for the file it wrote. It is the installer's route to
    // the APK: no FileProvider, no androidx dependency, and no file:// path that Android 7+ refuses.
    private static Uri pendingUri = null;

    private Updater() {
    }

    static void onResume() {
        inFront = true;
    }

    static void onPause() {
        inFront = false;
    }

    /** A yes that was interrupted by Settings is finished here, before anything new is asked. */
    static void resumePending(final Activity act) {
        if (pendingApk == null || act == null || act.isFinishing()) return;
        File apk = pendingApk;
        Uri uri = pendingUri;
        if (apk.exists() && apk.length() > 0 && uri != null && canInstall(act)) {
            pendingApk = null;
            pendingUri = null;
            Log.i(TAG, "update resuming: handing " + apk.getName() + " to the installer");
            install(act, uri, apk);
        }
    }

    /** Asks the router on a thread of its own; the page gets one JSON object back through the sink. */
    static void check(final Activity act, final Sink sink) {
        if (act == null) {
            sink.send("{\"offline\":true}");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                String json;
                try {
                    JSONObject row = newestRelease(act);
                    String version = row.optString("version", "");
                    if (version.isEmpty() || row.optString("url", "").isEmpty()) {
                        throw new Exception("the router's row carries no version or no url; it has " + row);
                    }
                    if (isNewer(version, BuildConfig.VERSION_NAME)) {
                        Log.i(TAG, "update available " + version + " (installed " + BuildConfig.VERSION_NAME + ")");
                        json = "{\"available\":true,\"version\":" + JSONObject.quote(version) + "}";
                    } else {
                        Log.i(TAG, "update check: " + version + " is not newer than " + BuildConfig.VERSION_NAME);
                        json = "{\"available\":false}";
                    }
                } catch (Throwable t) {
                    // Not "up to date". A read that failed has measured nothing, and the page has a
                    // separate word for it - "Could not check for updates" - which is the true one.
                    Log.i(TAG, "update check could not measure: " + t);
                    json = "{\"offline\":true}";
                }
                sink.send(json);
            }
        }).start();
    }

    private static JSONObject newestRelease(Activity act) throws Exception {
        Log.i(TAG, "release list: " + VERSIONS);
        HttpURLConnection c = (HttpURLConnection) new URL(VERSIONS).openConnection();
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "CORTEX-Android/" + BuildConfig.VERSION_NAME);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        } finally {
            c.disconnect();
        }
        return new JSONObject(sb.toString());
    }

    static boolean isNewer(String candidate, String installed) {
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

    /** The page's "Download": fetch the APK, then hand it over. The answer arrives when it is here. */
    static void apply(final Activity act, final Sink sink) {
        if (act == null) {
            sink.send("{\"ok\":false,\"reason\":\"no-activity\"}");
            return;
        }
        if (downloading) {
            sink.send("{\"ok\":false,\"reason\":\"busy\"}");
            return;
        }
        final String version;
        final String url;
        try {
            JSONObject row = newestRelease(act);
            version = row.optString("version", "");
            url = row.optString("url", "");
            if (version.isEmpty() || url.isEmpty()) throw new Exception("no url in the row");
        } catch (Throwable t) {
            Log.i(TAG, "update could not be fetched: " + t);
            sink.send("{\"ok\":false,\"reason\":\"offline\"}");
            return;
        }
        final String fileName = "CORTEX-" + version + ".apk";
        Log.i(TAG, "update downloading " + url);
        DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) {
            sink.send("{\"ok\":false,\"reason\":\"no-download-manager\"}");
            return;
        }
        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
        req.setTitle("CORTEX " + version);
        req.setMimeType("application/vnd.android.package-archive");
        req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        req.setDestinationInExternalFilesDir(act, Environment.DIRECTORY_DOWNLOADS, fileName);
        final long id;
        try {
            id = dm.enqueue(req);
        } catch (Throwable t) {
            Log.i(TAG, "update could not be queued: " + t);
            sink.send("{\"ok\":false,\"reason\":\"queue\"}");
            return;
        }
        downloading = true;
        final DownloadManager manager = dm;
        final Handler ui = new Handler(Looper.getMainLooper());
        BroadcastReceiver done = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                try {
                    context.unregisterReceiver(this);
                } catch (Throwable ignored) {
                }
                downloading = false;
                File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                File apk = new File(dir, fileName);
                Log.i(TAG, "update downloaded " + (apk.exists() ? apk.length() : 0) + " bytes");
                if (!apk.exists() || apk.length() == 0) {
                    sink.send("{\"ok\":false,\"reason\":\"empty\"}");
                    return;
                }
                // The download provider owns the file; its content URI is what the installer can read.
                Uri uri = null;
                try {
                    uri = manager.getUriForDownloadedFile(id);
                } catch (Throwable t) {
                    Log.i(TAG, "no content uri for the download: " + t);
                }
                if (uri == null) {
                    sink.send("{\"ok\":false,\"reason\":\"uri\"}");
                    return;
                }
                // Android 10+ will not start the installer from an app that is not in front, and the
                // installer is an activity: started from the background it simply never appears. Keep
                // the file and finish on the next resume.
                if (!inFront) {
                    Log.i(TAG, "update downloaded while the app is behind: installer waits for resume");
                    pendingApk = apk;
                    pendingUri = uri;
                    sink.send("{\"ok\":true}");
                    return;
                }
                install(act, uri, apk);
                sink.send("{\"ok\":true}");
            }
        };
        // Framework only, not ContextCompat.registerReceiver: that overload arrived in androidx.core 1.9
        // and this module pins an older core through core-splashscreen, so a compile that depends on it
        // would fail on a dependency nothing here declares. Android 13 wants the flag said out loud.
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) {
            act.registerReceiver(done, filter, Context.RECEIVER_EXPORTED);
        } else {
            act.registerReceiver(done, filter);
        }
    }

    private static boolean canInstall(Activity act) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || act.getPackageManager().canRequestPackageInstalls();
    }

    private static void install(Activity act, Uri uri, File apk) {
        if (!canInstall(act)) {
            pendingApk = apk;
            pendingUri = uri;
            Log.i(TAG, "update blocked: install-unknown-apps is off, kept " + apk.getName());
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + act.getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(settings);
            return;
        }
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Log.i(TAG, "update installer starting for " + apk.getName() + " (" + apk.length() + " bytes)");
        act.startActivity(i);
    }
}
