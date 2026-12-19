package com.aethon.orion;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * ORION updates itself inside the app. It asks the public release list for the
 * newest ORION Android build, compares it with the copy that is installed, and
 * when a newer one exists it downloads the APK and hands it to the Android
 * installer. The person never has to fetch a file by hand.
 */
final class Updater {

    private static final String TAG = "ORION";
    // The version list the whole family publishes to: one entry per product and
    // platform, served as a static file on Pages. The app asks this and nothing
    // else. It used to be a Worker route (aethon-dl.../dl/versions); that host
    // started answering 429 "error code: 1027" to every path, including its own
    // root, which took every updater in the family down at once. The static file
    // costs no Worker requests and the JSON shape is the same. GitHub's API answered 404 to the app's own unauthenticated
    // request (ORION 0.4.9 read "update check failed" on the phone), and a
    // client that needs credentials to learn its own version is the wrong
    // client for an app the person installs by hand.
    // The router answers one row for this product and platform, so the nesting this file used to walk
    // is gone. (The published 0.5.1 asks an older Worker route, /dl/versions, which still answers; this
    // fixes the next build, and the installed copy keeps working until it is replaced.)
    //
    // 2026-12-13: the constant below still named the Worker while the comment above said Pages, so the
    // intent and the address had drifted apart. Measured at 13:09Z today: datum-dl.pages.dev/version/
    // orion/android answered 200 application/json naming orion android 0.5.1, and the Worker answered 429
    // to that path and to /dl/versions. So every installed ORION was reading a host that was refusing it,
    // which is the exact failure the paragraph above records and was written to end. The address is the
    // Pages route now, the same host every other updater in the family asks.
    // What this does NOT do: an installed build keeps asking the address compiled into it, so the Worker
    // route has to keep answering until the copies in the field have replaced themselves. The change
    // reaches a phone only through an update, and the update can only be fetched from the address the old
    // copy already has. Leave the Worker route in place; it costs one static answer, and removing it before
    // the field has moved strands every copy that has not.
    private static final String VERSIONS =
            "https://datum-dl.pages.dev/version/orion/android";

    /** The host answered, and it could not answer this question: a rate limit or its own failure.
     *  Not the same thing as a 404 - that is a platform with no published build - and never "you are
     *  up to date". Before 2026-12-15 this class did not exist here, because the status was never read:
     *  the feed was opened with getInputStream(), which throws on any 4xx or 5xx, so a 404 and a 503
     *  arrived as the same exception and the app could not tell a product with nothing to install from a
     *  host that could not look. */
    static final class CouldNotCheck extends Exception {
        final int code;
        CouldNotCheck(int code) {
            super("the update feed answered " + code + ", so whether a newer version exists was not measured");
            this.code = code;
        }
    }
    private static final String PRODUCT = "orion";
    private static final String PLATFORM = "android";

    private static boolean askedThisRun = false;
    private static boolean autoUpdateWanted = false;
    private static boolean checking = false;

    private Updater() {
    }

    private static final class Release {
        String version;
        String apkUrl;
        String shaUrl;
    }

    static void checkQuietly(final Activity act) {
        checkQuietly(act, false);
    }

    private static File pendingApk;

    /**
     * The visible version line is tappable: this is that tap. Unlike the quiet
     * check it always says something, so he can see the result.
     */
    static void checkNow(final Activity act) {
        if (act == null || act.isFinishing()) return;
        Toast.makeText(act, act.getString(R.string.update_checking), Toast.LENGTH_SHORT).show();
        askedThisRun = false;
        noteRes = 0;
        noteArg = null;
        stateName = "checking";
        stateError = "";
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                String err = null;
                try {
                    rel = newestRelease();
                } catch (Throwable t) {
                    err = String.valueOf(t);
                    Log.i(TAG, "manual update check failed: " + t);
                }
                final Release found = rel;
                final boolean failed = err != null;
                final String why = err;
                ui.post(new Runnable() {
                    @Override
                    public void run() {
                        if (act.isFinishing()) return;
                        if (!failed && found == null) {
                            // The list answered and carries no entry for this platform. That is not a
                            // check that failed - there is simply nothing to install yet - and saying
                            // "update check failed" here turned "we have never published one" into a
                            // broken update path on the very first release.
                            // Not "up to date". A check that read nothing has not measured anything,
                            // and an updater that reports current because it found nothing is the
                            // failure nobody ever sees.
                            Log.i(TAG, "manual check: nothing to offer - the release list carries no "
                                    + "products." + PRODUCT + ".platforms." + PLATFORM + " entry; the "
                                    + "installed build is " + BuildConfig.VERSION_NAME);
                            stateName = "none";
                            stateError = "";
                            stateAt = System.currentTimeMillis();
                            note(R.string.update_none_listed, null);
                            applyNote(act);
                            Toast.makeText(act, R.string.update_none_listed, Toast.LENGTH_LONG).show();
                        } else if (failed) {
                            Log.i(TAG, "manual check: could not reach the release list");
                            stateName = "error";
                            stateError = why == null ? "no release published yet" : why;
                            stateAt = System.currentTimeMillis();
                            note(R.string.update_check_failed, null);
                            applyNote(act);
                            Toast.makeText(act, R.string.update_unreachable, Toast.LENGTH_LONG).show();
                        } else if (isNewer(found.version, BuildConfig.VERSION_NAME)) {
                            Log.i(TAG, "manual check: update available " + found.version);
                            stateName = "available";
                            stateVersion = found.version;
                            stateUrl = found.apkUrl;
                            stateError = "";
                            stateAt = System.currentTimeMillis();
                            note(R.string.update_available_note, found.version);
                            applyNote(act);
                            prompt(act, found);
                        } else {
                            Log.i(TAG, "manual check: up to date at " + BuildConfig.VERSION_NAME);
                            stateName = "current";
                            stateVersion = found.version;
                            stateUrl = found.apkUrl;
                            stateError = "";
                            stateAt = System.currentTimeMillis();
                            Toast.makeText(act, act.getString(R.string.update_current,
                                    BuildConfig.VERSION_NAME), Toast.LENGTH_LONG).show();
                        }
                    }
                });
            }
        }).start();
    }

    /** Back from the Settings page: if he allowed installs, carry on with the download. */
    static void resumePendingInstall(Activity act) {
        File apk = pendingApk;
        if (apk == null || act == null || act.isFinishing()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !act.getPackageManager().canRequestPackageInstalls()) {
            return;
        }
        pendingApk = null;
        Log.i(TAG, "install permission now granted, installing the downloaded update");
        install(act, apk);
    }

    /* A cold boot can ask before the phone has a network. On the first launch of
       0.5.1 the name did not resolve, the check logged UnknownHostException, and the
       version line read "update check failed" for the rest of that session. One
       failure at the wrong moment is not an answer, so the quiet check waits and asks
       again; only when every attempt has failed does the line say so, and it says so
       quietly, because a check that did not happen must never read as "you are up to
       date". */
    private static final long[] RETRY_MS = {0L, 6000L, 20000L};

    /**
     * autoUpdate exists for the build gate only: when the app is started with
     * the extra orion_auto_update, it takes the update without waiting for the
     * tap, so the download and the Android installer can be driven headlessly.
     * A normal launch never sets it.
     */
    static void checkQuietly(final Activity act, final boolean autoUpdate) {
        if (askedThisRun || checking || act == null || act.isFinishing()) return;
        autoUpdateWanted = autoUpdate;
        checking = true;
        noteRes = 0;
        noteArg = null;
        stateName = "checking";
        stateError = "";
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                Throwable last = null;
                for (int attempt = 0; attempt < RETRY_MS.length; attempt++) {
                    if (RETRY_MS[attempt] > 0) {
                        try {
                            Thread.sleep(RETRY_MS[attempt]);
                        } catch (InterruptedException stop) {
                            checking = false;
                            return;
                        }
                    }
                    try {
                        rel = newestRelease();
                        last = null;
                        break;
                    } catch (Throwable t) {
                        last = t;
                        Log.i(TAG, "update check attempt " + (attempt + 1) + " failed: " + t);
                    }
                }
                stateAt = System.currentTimeMillis();
                if (last != null) {
                    stateName = "error";
                    stateError = String.valueOf(last);
                    note(R.string.update_check_failed, null);
                }
                checking = false;
                if (rel == null) {
                    // The quiet path says the same thing the visible one does: the list was read and
                    // carries no entry for this platform, which is not a failure to reach it.
                    if (noteRes == 0) note(R.string.update_none_listed, null);
                    if ("idle".equals(stateName) || "checking".equals(stateName)) stateName = "none";
                    applyNote(act);
                    return;
                }
                stateVersion = rel.version;
                stateUrl = rel.apkUrl;
                stateError = "";
                if (!isNewer(rel.version, BuildConfig.VERSION_NAME)) {
                    stateName = "current";
                    note(R.string.update_up_to_date, null);
                    applyNote(act);
                    return;
                }
                stateName = "available";
                note(R.string.update_available_note, rel.version);
                applyNote(act);
                Log.i(TAG, "update available " + rel.version + " (installed "
                        + BuildConfig.VERSION_NAME + ")");
                final Release found = rel;
                ui.post(new Runnable() {
                    @Override
                    public void run() {
                        prompt(act, found);
                    }
                });
            }
        }).start();
    }

    private static TextView verView;
    private static String verBase = "";
    private static int noteRes;
    private static String noteArg;

    /* What the last check found, in the page's own terms. The page cannot ask the
       release list itself: it runs from file:///android_asset, where fetch cannot read
       a file: URL at all, and a cross-origin fetch out of a file page is refused before
       CORS applies. So the wrapper owns the check and hands the page the answer through
       window.ORION_HOST.updateState(), and the page stays quiet instead of running the
       web's own exe branch, which compared the site's desktop version with this app's. */
    private static volatile String stateName = "idle";
    private static volatile String stateVersion = "";
    private static volatile String stateUrl = "";
    private static volatile String stateError = "";
    private static volatile long stateAt = 0L;

    static String stateJson() {
        return "{\"state\":" + JSONObject.quote(stateName)
                + ",\"installed\":" + JSONObject.quote(BuildConfig.VERSION_NAME)
                + ",\"version\":" + JSONObject.quote(stateVersion)
                + ",\"url\":" + JSONObject.quote(stateUrl)
                + ",\"at\":" + stateAt
                + ",\"error\":" + JSONObject.quote(stateError) + "}";
    }

    /**
     * The version line is the only place this app can tell him that an update
     * check went wrong. A quiet check that finds nothing and says nothing reads
     * as "you are up to date", which is the one thing it must never imply when
     * it does not know.
     */
    static void watchVersionLine(TextView v, String base) {
        verView = v;
        verBase = base;
    }

    private static void note(int res, String arg) {
        noteRes = res;
        noteArg = arg;
    }

    private static void applyNote(final Activity act) {
        final TextView v = verView;
        if (v == null || act == null) return;
        final int res = noteRes;
        final String arg = noteArg;
        final String base = verBase;
        final String text = res == 0 ? base
                : base + " \u00b7 " + (arg == null ? act.getString(res) : act.getString(res, arg));
        new Handler(Looper.getMainLooper()).post(new Runnable() {
            @Override
            public void run() {
                v.setText(text);
            }
        });
    }

    /**
     * The newest ORION Android build, as the download host reports it. One
     * request, one product, no pagination: the host answers with the version,
     * the tag it came from and the URL the APK is served at.
     */
    private static Release newestRelease() throws Exception {
        Log.i(TAG, "release list: " + VERSIONS);
        HttpURLConnection c = (HttpURLConnection) new URL(VERSIONS).openConnection();
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "ORION-Android/" + BuildConfig.VERSION_NAME);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        /* THE STATUS IS READ BEFORE THE BODY, and the three answers are kept apart: 404 means this
           platform has no published build (null, which the caller reports as "nothing to offer"); 429 and
           5xx mean the host could not answer (CouldNotCheck, which the caller reports as a failed check
           and never as being current); anything else that is not 2xx is a refusal named with its code. */
        final int code = c.getResponseCode();
        if (code == 404) {
            c.disconnect();
            Log.i(TAG, "release list: " + PRODUCT + "/" + PLATFORM + " answered 404, so this platform has no published build");
            return null;
        }
        /* EVERY NON-2xx OTHER THAN 404 IS A REFUSAL CARRYING ITS STATUS. Until 2026-12-19 only 429 and
           5xx took the CouldNotCheck branch and every other refusal fell through to a plain IOException, so
           a host that answered 403, 410 or Cloudflare's 1027 for a spent daily allowance was logged as a
           failure with no status class: named in a log, not retried as a refusal, and not carried to the
           version line as one. A spent allowance is a refusal the next attempt can clear, so it is the
           same branch whatever number it arrives under. */
        if (code < 200 || code >= 300) {
            c.disconnect();
            throw new CouldNotCheck(code);
        }
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(
                new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        } finally {
            c.disconnect();
        }
        // The address answers the row itself now: one flat object per product and platform - product,
        // os, version, tag, repo, file, url, sha256 - so there is no products.<product>.platforms.
        // <platform> to walk. No fallback to the old shape on purpose: a reader that quietly accepts two
        // shapes hides a shape change instead of reporting it.
        JSONObject root = new JSONObject(sb.toString());
        JSONObject entry = root;
        if (!root.has("version")) {
            throw new Exception("the router's row for " + PRODUCT + "/" + PLATFORM
                    + " carries no version; it has " + keys(root));
        }
        String version = entry.optString("version", "");
        String url = entry.optString("url", "");
        if (version.isEmpty() || url.isEmpty()) {
            throw new Exception("products." + PRODUCT + ".platforms." + PLATFORM
                    + " carries no version or no url; it has " + keys(entry));
        }
        Release rel = new Release();
        rel.version = version;
        rel.apkUrl = url;
        // The host serves the release's own checksum beside the APK, so the
        // digest is read from the same place as the bytes it describes.
        rel.shaUrl = url + ".sha256";
        Log.i(TAG, "release list: " + PRODUCT + " " + PLATFORM + " " + version + " at " + url);
        return rel;
    }

    /** The keys a JSON object actually carries, for a message that says what was there. */
    private static String keys(JSONObject o) {
        StringBuilder sb = new StringBuilder("{");
        java.util.Iterator<String> it = o.keys();
        while (it.hasNext()) {
            if (sb.length() > 1) sb.append(", ");
            sb.append(it.next());
        }
        return sb.append("}").toString();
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

    private static void prompt(final Activity act, final Release rel) {
        if (act.isFinishing()) return;
        askedThisRun = true;
        if (autoUpdateWanted) {
            Log.i(TAG, "auto-update path taken, no prompt");
            download(act, rel);
            return;
        }
        new AlertDialog.Builder(act)
                .setTitle(act.getString(R.string.update_title))
                .setMessage(act.getString(R.string.update_message,
                        rel.version, BuildConfig.VERSION_NAME))
                .setPositiveButton(act.getString(R.string.update_now),
                        new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface d, int which) {
                                download(act, rel);
                            }
                        })
                .setNegativeButton(act.getString(R.string.update_later), null)
                .show();
    }

    private static void download(final Activity act, final Release rel) {
        final String fileName = "ORION-" + rel.version + ".apk";
        Log.i(TAG, "update downloading " + rel.apkUrl);
        DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) return;
        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(rel.apkUrl));
        req.setTitle("ORION " + rel.version);
        req.setMimeType("application/vnd.android.package-archive");
        req.setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        req.setDestinationInExternalFilesDir(act, Environment.DIRECTORY_DOWNLOADS, fileName);
        final long id = dm.enqueue(req);

        BroadcastReceiver done = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                try {
                    context.unregisterReceiver(this);
                } catch (Throwable ignored) {
                }
                File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                File apk = new File(dir, fileName);
                Log.i(TAG, "update downloaded " + (apk.exists() ? apk.length() : 0) + " bytes");
                if (!apk.exists() || apk.length() == 0) {
                    Log.i(TAG, "update download produced no file");
                    return;
                }
                verifyThenInstall(act, rel, apk);
            }
        };
        ContextCompat.registerReceiver(act, done,
                new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED);
    }

    /**
     * The release publishes the APK's sha256 next to it. The download is hashed
     * and compared before anything is handed to the installer; a mismatch is
     * deleted and never installed.
     */
    private static void verifyThenInstall(final Activity act, final Release rel, final File apk) {
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                String want = null;
                try {
                    if (rel.shaUrl != null && !rel.shaUrl.isEmpty()) {
                        HttpURLConnection c = (HttpURLConnection) new URL(rel.shaUrl).openConnection();
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(15000);
                        try (BufferedReader r = new BufferedReader(
                                new InputStreamReader(c.getInputStream(), "UTF-8"))) {
                            String line = r.readLine();
                            if (line != null) want = line.trim().split("\\s+")[0].toLowerCase();
                        } finally {
                            c.disconnect();
                        }
                    }
                } catch (Throwable t) {
                    Log.i(TAG, "update checksum fetch failed: " + t);
                }
                String got = null;
                try {
                    MessageDigest md = MessageDigest.getInstance("SHA-256");
                    try (java.io.FileInputStream in = new java.io.FileInputStream(apk)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
                    }
                    StringBuilder sb = new StringBuilder();
                    for (byte b : md.digest()) sb.append(String.format("%02x", b));
                    got = sb.toString();
                } catch (Throwable t) {
                    Log.i(TAG, "update hashing failed: " + t);
                }
                final boolean ok = want != null && want.equals(got);
                Log.i(TAG, "update checksum " + (ok ? "verified " : "MISMATCH or missing: ")
                        + "want=" + want + " got=" + got);
                ui.post(new Runnable() {
                    @Override
                    public void run() {
                        if (act.isFinishing()) return;
                        if (!ok) {
                            //noinspection ResultOfMethodCallIgnored
                            apk.delete();
                            Toast.makeText(act, R.string.update_bad_checksum, Toast.LENGTH_LONG).show();
                            return;
                        }
                        Toast.makeText(act, R.string.update_verified, Toast.LENGTH_SHORT).show();
                        install(act, apk);
                    }
                });
            }
        }).start();
    }

    private static void install(final Activity act, final File apk) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !act.getPackageManager().canRequestPackageInstalls()) {
            pendingApk = apk;
            Log.i(TAG, "install blocked: explaining the unknown-apps switch");
            new AlertDialog.Builder(act)
                    .setTitle(R.string.install_title)
                    .setMessage(R.string.install_explain)
                    .setPositiveButton(R.string.install_open_settings,
                            new DialogInterface.OnClickListener() {
                                @Override
                                public void onClick(DialogInterface d, int which) {
                                    Intent settings = new Intent(
                                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                            Uri.parse("package:" + act.getPackageName()));
                                    settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                    act.startActivity(settings);
                                }
                            })
                    .setNegativeButton(R.string.update_later, null)
                    .show();
            return;
        }
        Uri uri = FileProvider.getUriForFile(act,
                act.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        act.startActivity(i);
    }
}
