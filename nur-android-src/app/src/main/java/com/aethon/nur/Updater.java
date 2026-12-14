package com.aethon.nur;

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
import android.widget.Toast;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Nur updates itself inside the app. It asks the public release list for the
 * newest Nur Android build, compares it with the copy that is installed, and
 * when a newer one exists it downloads the APK and hands it to the Android
 * installer. The person never has to fetch a file by hand.
 */
final class Updater {

    private static final String TAG = "NUR";
    // The router answers one row for this product and platform: product, os, version, tag, repo, file,
    // url, sha256. Asking it for the row directly means the nesting this file used to walk is gone.
    // 2026-12-13: this named the Worker host. Measured at 16:12 EET today: datum-dl.pages.dev/version/nur/
    // android answered 200 application/json naming nur android 1.0.8, and the Worker answered 429 to that
    // path - it is a routing layer that has been rate-limited and allowance-limited twice this week, and an
    // address compiled into a shipped app is the worst thing to point at one, because the app cannot change
    // it from the field. datum-dl.pages.dev answers the same flat row as a static route and costs no Worker
    // requests. An installed build keeps the old address until it updates itself, so the Worker route has to
    // keep answering until the field has moved; do not remove it early.
    private static final String VERSIONS = "https://datum-dl.pages.dev/version/nur/android";
    // Where a release asset is served, built from the row's tag and file instead of taken from the row's
    // url. The row's url points at the download router, and the router is a Worker: on a day its daily
    // allowance is spent it answers 429 to every path, so an app that trusts that url can see that an
    // update exists and then fail to fetch it until the reset - measured on 13 Dec, 429 from the router
    // and 200 from this address for the same file in the same minute. This address needs no credentials,
    // costs the Worker nothing, and serves the identical bytes (checked against the row's sha256).
    private static final String RELEASE_BASE =
            "https://github.com/aethongroup/aethon-desktop/releases/download/";
    private static final String PRODUCT = "nur";
    private static final String PLATFORM = "android";

    private static boolean askedThisRun = false;
    private static boolean checking = false;
    // The install the person already said yes to, waiting for something outside the app: the
    // "install unknown apps" switch, or the app being in front again. Static on purpose, one update at
    // a time; a killed process asks again, which is the honest outcome.
    private static File pendingApk = null;
    private static boolean inFront = false;

    private Updater() {
    }

    private static final class Release {
        String version;
        String apkUrl;
    }

    static void onPause() {
        inFront = false;
    }

    /**
     * Called from every onResume, before the check. Accepting "update now" used to be forgotten the
     * moment the person went to Settings to allow installs: the dialog never came back this run, and the
     * downloaded APK was never handed to the installer. Now the yes is kept and finished here.
     */
    static void checkQuietly(final Activity act) {
        inFront = true;
        if (pendingApk != null && act != null && !act.isFinishing()) {
            File apk = pendingApk;
            if (apk.exists() && apk.length() > 0 && canInstall(act)) {
                pendingApk = null;
                Log.i(TAG, "update resuming: handing " + apk.getName() + " to the installer");
                install(act, apk);
                return;
            }
            Log.i(TAG, "update still waiting: exists=" + apk.exists() + " canInstall=" + canInstall(act));
        }
        if (askedThisRun || checking || act == null || act.isFinishing()) return;
        checking = true;
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                try {
                    rel = newestRelease();
                } catch (Throwable t) {
                    // Not "up to date". A check that read nothing has not measured anything, and it
                    // says which path it looked for rather than leaving a quiet line that reads like a
                    // clean result - an updater that reports current because it found nothing is worse
                    // than one that fails, because nobody ever sees it.
                    Log.i(TAG, "update check could not measure: " + t);
                }
                checking = false;
                if (rel == null) return;
                if (!isNewer(rel.version, BuildConfig.VERSION_NAME)) return;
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

    private static Release newestRelease() throws Exception {
        // The static feed the family publishes: one entry per product and platform, on Pages, no
        // Worker and no credentials. This used to walk the GitHub releases API eight pages deep,
        // which is the call ORION's own app got a 404 from on the phone - a client that has to page
        // through hundreds of other products' releases to find its own is the wrong client.
        Log.i(TAG, "release list: " + VERSIONS);
        HttpURLConnection c = (HttpURLConnection) new URL(VERSIONS).openConnection();
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "Nur-Android/" + BuildConfig.VERSION_NAME);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(
                new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        } finally {
            c.disconnect();
        }
        // The address this app asks now answers the row itself: the router publishes one flat object per
        // product and platform - product, os, version, tag, repo, file, url, sha256 - so there is no
        // products.<product>.platforms.<platform> to walk. The old shape is not tried as a fallback on
        // purpose: a reader that quietly accepts two shapes hides a shape change instead of reporting it.
        JSONObject root = new JSONObject(sb.toString());
        JSONObject entry = root;
        if (!root.has("version")) {
            throw new Exception("the router's row for " + PRODUCT + "/" + PLATFORM
                    + " carries no version; it has " + keys(root));
        }
        String version = entry.optString("version", "");
        String tag = entry.optString("tag", "");
        String file = entry.optString("file", "");
        String url = entry.optString("url", "");
        // The release asset, not the router: see RELEASE_BASE. A row that names no tag or no file keeps the
        // url it came with, because a fallback that guesses an address is worse than one that reports the
        // row it cannot use.
        if (!tag.isEmpty() && !file.isEmpty()) {
            url = RELEASE_BASE + tag + "/" + file;
        }
        if (version.isEmpty() || url.isEmpty()) {
            throw new Exception("products." + PRODUCT + ".platforms." + PLATFORM
                    + " carries no version or no url; it has " + keys(entry));
        }
        Release rel = new Release();
        rel.version = version;
        rel.apkUrl = url;
        Log.i(TAG, "release list: " + PRODUCT + " " + PLATFORM + " " + version + " at " + url);
        return rel;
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
        final String fileName = "Nur-" + rel.version + ".apk";
        Log.i(TAG, "update downloading " + rel.apkUrl);
        DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) return;
        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(rel.apkUrl));
        req.setTitle("نور " + rel.version);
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
                // Android 10+ refuses to start an activity from an app that is not in front, and the
                // installer is an activity: started from here with the app in the background it simply
                // never appears. Keep the file and finish on the next resume.
                if (!inFront) {
                    Log.i(TAG, "update downloaded while the app is behind: installer waits for resume");
                    pendingApk = apk;
                    return;
                }
                install(act, apk);
            }
        };
        ContextCompat.registerReceiver(act, done,
                new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED);
    }

    private static boolean canInstall(Activity act) {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || act.getPackageManager().canRequestPackageInstalls();
    }

    private static void install(Activity act, File apk) {
        if (!canInstall(act)) {
            pendingApk = apk;
            Log.i(TAG, "update blocked: install-unknown-apps is off, kept " + apk.getName());
            Toast.makeText(act, R.string.install_blocked, Toast.LENGTH_LONG).show();
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + act.getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(settings);
            return;
        }
        Uri uri = FileProvider.getUriForFile(act,
                act.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Log.i(TAG, "update installer starting for " + apk.getName() + " (" + apk.length() + " bytes)");
        act.startActivity(i);
    }
}
