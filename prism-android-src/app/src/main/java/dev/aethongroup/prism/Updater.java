package dev.aethongroup.prism;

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
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * PRISM updates itself inside the app. It asks the public release list for the
 * newest PRISM Android build, compares it with the copy that is installed, and
 * when a newer one exists it downloads the APK and hands it to the Android
 * installer. The person never has to fetch a file by hand.
 */
final class Updater {

    private static final String TAG = "PRISM";
    private static final String API =
            "https://api.github.com/repos/aethongroup/aethon-desktop/releases";
    private static final String PREFIX = "prism-android-v";
    private static final int PER_PAGE = 100;
    private static final int PAGES = 8;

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
        Ui.toast(act, "ndUpdChecking", null);
        askedThisRun = false;
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                String err = null;
                boolean refused = false;
                Throwable last = null;
                for (int attempt = 0; attempt < RETRY_MS.length; attempt++) {
                    if (RETRY_MS[attempt] > 0) {
                        try {
                            Thread.sleep(RETRY_MS[attempt]);
                        } catch (InterruptedException stop) {
                            return;
                        }
                    }
                    try {
                        rel = newestRelease();
                        last = null;
                        break;
                    } catch (Throwable t) {
                        last = t;
                        Log.i(TAG, "manual update check attempt " + (attempt + 1) + " failed: " + t);
                    }
                }
                if (last != null) {
                    err = String.valueOf(last);
                    refused = last instanceof CouldNotCheck;
                }
                final Release found = rel;
                final boolean failed = err != null;
                final boolean wasRefused = refused;
                ui.post(new Runnable() {
                    @Override
                    public void run() {
                        if (act.isFinishing()) return;
                        if (failed || found == null) {
                            /* A REFUSAL IS SAID AS A REFUSAL. This used to send a person whose server
                               answered 429/5xx/1027 to check their internet, which is the one thing that
                               was working. */
                            if (wasRefused) {
                                Log.i(TAG, "manual check: the release list refused the request - this is not offline");
                                Ui.toast(act, "ndUpdRefused", null);
                            } else {
                                Log.i(TAG, "manual check: could not reach the release list");
                                Ui.toast(act, "ndUpdUnreachable", null);
                            }
                        } else if (isNewer(found.version, BuildConfig.VERSION_NAME)) {
                            Log.i(TAG, "manual check: update available " + found.version);
                            prompt(act, found);
                        } else {
                            Log.i(TAG, "manual check: up to date at " + BuildConfig.VERSION_NAME);
                            Ui.toast(act, "ndUpdCurrent", Ui.args("v", BuildConfig.VERSION_NAME));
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

    /**
     * autoUpdate exists for the build gate only: when the app is started with
     * the extra prism_auto_update, it takes the update without waiting for the
     * tap, so the download and the Android installer can be driven headlessly.
     * A normal launch never sets it.
     */
    static void checkQuietly(final Activity act, final boolean autoUpdate) {
        if (askedThisRun || checking || act == null || act.isFinishing()) return;
        autoUpdateWanted = autoUpdate;
        checking = true;
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                String why = "";
                Throwable last = null;
                /* THREE ATTEMPTS WITH BACKOFF: a refusal is a fact about this moment, so it is retried
                   rather than remembered, and one failure at the moment a phone wakes is not an answer. */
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
                        Lookup look = newestReleaseExplained();
                        rel = look.rel;
                        why = look.why;
                        last = null;
                        break;
                    } catch (Throwable t) {
                        last = t;
                        Log.i(TAG, "update check attempt " + (attempt + 1) + " failed: " + t);
                    }
                }
                if (last != null) {
                    // Not "there is no update": whether there is one was not measured. A refusal is named
                    // as a refusal, because "could not reach" and "was refused" are different facts and
                    // only one of them is about the person's connection.
                    Log.i(TAG, (last instanceof CouldNotCheck
                                    ? "the release list refused the request, so whether there is an update was not measured: "
                                    : "could not reach the release list, so whether there is an update was not measured: ")
                            + last);
                }
                checking = false;
                if (rel == null) {
                    if (why.length() > 0) {
                        Log.i(TAG, "the release list answered and " + why);
                    }
                    return;
                }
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

    /**
     * What a walk of the release list found: a release, or the reason there is none to install.
     *
     * The walk used to answer null for four different facts and the caller turned every one of them into
     * a silent return, so "no update" and "this check established nothing" were the same event. The
     * reason is built by ReleaseLookup, which is pure and proved without a phone.
     */
    private static final class Lookup {
        Release rel;
        String why = "";
        boolean reachedEnd = false;
    }

    /** The release to offer, or null. Kept for callers that only want the release. */
    private static Release newestRelease() throws Exception {
        return newestReleaseExplained().rel;
    }

    private static Lookup newestReleaseExplained() throws Exception {
        Lookup out = new Lookup();
        int seen = 0;
        int ours = 0;
        int pages = 0;
        for (int page = 1; page <= PAGES; page++) {
            JSONArray arr = releasesPage(page);
            pages = page;
            if (arr == null) break;
            if (arr.length() == 0) {
                out.reachedEnd = true;
                break;
            }
            seen += arr.length();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (o.optBoolean("draft") || o.optBoolean("prerelease")) continue;
                String tag = o.optString("tag_name", "");
                if (!ReleaseLookup.namesThisProduct(tag, PREFIX)) continue;
                ours++;
                JSONArray assets = o.optJSONArray("assets");
                if (assets == null) continue;
                for (int j = 0; j < assets.length(); j++) {
                    JSONObject a = assets.getJSONObject(j);
                    String name = a.optString("name", "");
                    if (!name.toLowerCase().endsWith(".apk")) continue;
                    Release rel = new Release();
                    rel.version = tag.substring(PREFIX.length());
                    rel.apkUrl = a.optString("browser_download_url", "");
                    if (rel.apkUrl.isEmpty()) continue;
                    for (int k = 0; k < assets.length(); k++) {
                        JSONObject s2 = assets.getJSONObject(k);
                        if (name.concat(".sha256").equals(s2.optString("name", ""))) {
                            rel.shaUrl = s2.optString("browser_download_url", "");
                        }
                    }
                    out.rel = rel;
                    return out;
                }
            }
            if (arr.length() < PER_PAGE) {
                out.reachedEnd = true;
                break;
            }
        }
        out.why = ReleaseLookup.explain(seen, ours, pages, out.reachedEnd, PREFIX);
        return out;
    }

    /**
     * One page of the release list, newest first. The repo carries hundreds of
     * releases for every product, so a single page stopped being enough to see
     * this product at all; the walk stops at the first page that has it.
     */
    /** The host answered, and it could not answer this question: a rate limit or its own failure.
     *  Its caller already treats every failure as "could not reach the release list, so whether there is
     *  an update was not measured", which is honest; what this adds is the code, and the difference
     *  between being refused for asking too often and the host being broken. */
    /** Backoff between the three attempts of one check. */
    private static final long[] RETRY_MS = {0L, 6000L, 20000L};

    static final class CouldNotCheck extends Exception {
        final int code;
        CouldNotCheck(int code) {
            super("the release list answered " + code + ", so whether there is an update was not measured");
            this.code = code;
        }
    }

    private static JSONArray releasesPage(int page) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(
                API + "?per_page=" + PER_PAGE + "&page=" + page).openConnection();
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setRequestProperty("User-Agent", "PRISM-Android/" + BuildConfig.VERSION_NAME);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        /* THE STATUS IS READ BEFORE THE BODY. Without it getInputStream() threw and every refusal arrived
           as the same anonymous exception: a 403 or a 429 - this app asking too often - read exactly like
           the host being broken, and neither carried the code into the log. A 404 is not "no build for
           this OS" here: this app walks the release list and chooses its own asset, so a page that does
           not exist is a failure and says so. */
        final int code = c.getResponseCode();
        /* EVERY NON-2xx IS A REFUSAL CARRYING ITS STATUS, not only 403 and 429: a 5xx, or a host
           answering 1027 for a spent daily allowance, fell through to a plain IOException and read as a
           broken feed instead of a refusal the next attempt can clear. */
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
        return new JSONArray(sb.toString());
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
        Ui.dialog(act, "ndUpdTitle", "ndUpdMessage",
                Ui.args("v", rel.version, "cur", BuildConfig.VERSION_NAME),
                "ndUpdNow", "ndUpdLater", new Ui.Pick() {
                    @Override
                    public void onPick(boolean positive) {
                        if (positive) download(act, rel);
                    }
                });
    }

    private static void download(final Activity act, final Release rel) {
        final String fileName = "PRISM-" + rel.version + ".apk";
        Log.i(TAG, "update downloading " + rel.apkUrl);
        DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) return;
        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(rel.apkUrl));
        req.setTitle("PRISM " + rel.version);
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
                            Ui.toast(act, "ndUpdBadSum", null);
                            return;
                        }
                        Ui.toast(act, "ndUpdVerified", null);
                        install(act, apk);
                    }
                });
            }
        }).start();
    }

    /**
     * The in-app install is the default: Android asks once whether PRISM may install its own updates,
     * he says yes, and every update after that is one tap inside the app. MANUAL_FALLBACK is the
     * download-and-open path kept for a phone that refuses the in-app one; it is off.
     */
    private static final boolean MANUAL_FALLBACK = false;

    private static void install(final Activity act, final File apk) {
        if (MANUAL_FALLBACK) {
            new AlertDialog.Builder(act)
                    .setTitle(R.string.install_title)
                    .setMessage(act.getString(R.string.update_install_manual, apk.getName()))
                    .setPositiveButton(act.getString(R.string.update_later), null)
                    .show();
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !act.getPackageManager().canRequestPackageInstalls()) {
            pendingApk = apk;
            Log.i(TAG, "install blocked: explaining the unknown-apps switch");
            Ui.dialog(act, "ndInstTitle", "ndInstExplain", null,
                    "ndInstSettings", "ndUpdLater", new Ui.Pick() {
                        @Override
                        public void onPick(boolean positive) {
                            if (!positive) return;
                            Intent settings = new Intent(
                                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + act.getPackageName()));
                            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            act.startActivity(settings);
                        }
                    });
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
