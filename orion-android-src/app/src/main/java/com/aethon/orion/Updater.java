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
    private static final String API =
            "https://api.github.com/repos/aethongroup/aethon-desktop/releases";
    private static final String PREFIX = "orion-android-v";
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
        Toast.makeText(act, act.getString(R.string.update_checking), Toast.LENGTH_SHORT).show();
        askedThisRun = false;
        noteRes = 0;
        noteArg = null;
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
                ui.post(new Runnable() {
                    @Override
                    public void run() {
                        if (act.isFinishing()) return;
                        if (failed || found == null) {
                            Log.i(TAG, "manual check: could not reach the release list");
                            note(R.string.update_check_failed, null);
                            applyNote(act);
                            Toast.makeText(act, R.string.update_unreachable, Toast.LENGTH_LONG).show();
                        } else if (isNewer(found.version, BuildConfig.VERSION_NAME)) {
                            Log.i(TAG, "manual check: update available " + found.version);
                            note(R.string.update_available_note, found.version);
                            applyNote(act);
                            prompt(act, found);
                        } else {
                            Log.i(TAG, "manual check: up to date at " + BuildConfig.VERSION_NAME);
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
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                try {
                    rel = newestRelease();
                } catch (Throwable t) {
                    Log.i(TAG, "update check skipped: " + t);
                    note(R.string.update_check_failed, null);
                }
                checking = false;
                if (rel == null) {
                    if (noteRes == 0) note(R.string.update_none_found, null);
                    applyNote(act);
                    return;
                }
                if (!isNewer(rel.version, BuildConfig.VERSION_NAME)) {
                    note(R.string.update_up_to_date, null);
                    applyNote(act);
                    return;
                }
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

    private static Release newestRelease() throws Exception {
        for (int page = 1; page <= PAGES; page++) {
            JSONArray arr = releasesPage(page);
            if (arr == null || arr.length() == 0) return null;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (o.optBoolean("draft") || o.optBoolean("prerelease")) continue;
                String tag = o.optString("tag_name", "");
                if (!tag.startsWith(PREFIX)) continue;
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
                    return rel;
                }
            }
            if (arr.length() < PER_PAGE) return null;
        }
        return null;
    }

    /**
     * One page of the release list, newest first. The repo carries hundreds of
     * releases for every product, so a single page stopped being enough to see
     * this product at all; the walk stops at the first page that has it.
     */
    private static JSONArray releasesPage(int page) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(
                API + "?per_page=" + PER_PAGE + "&page=" + page).openConnection();
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setRequestProperty("User-Agent", "ORION-Android/" + BuildConfig.VERSION_NAME);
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
