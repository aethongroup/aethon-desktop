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
 * ORION updates itself inside the app. It asks the public release list for the
 * newest ORION Android build, compares it with the copy that is installed, and
 * when a newer one exists it downloads the APK and hands it to the Android
 * installer. The person never has to fetch a file by hand.
 */
final class Updater {

    private static final String TAG = "ORION";
    private static final String API =
            "https://api.github.com/repos/aethongroup/aethon-desktop/releases?per_page=40";
    private static final String PREFIX = "orion-android-v";

    private static boolean askedThisRun = false;
    private static boolean autoUpdateWanted = false;
    private static boolean checking = false;

    private Updater() {
    }

    private static final class Release {
        String version;
        String apkUrl;
    }

    static void checkQuietly(final Activity act) {
        checkQuietly(act, false);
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
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                try {
                    rel = newestRelease();
                } catch (Throwable t) {
                    Log.i(TAG, "update check skipped: " + t);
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

    private static Release newestRelease() throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(API).openConnection();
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
        JSONArray arr = new JSONArray(sb.toString());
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
                return rel;
            }
        }
        return null;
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
                install(act, apk);
            }
        };
        ContextCompat.registerReceiver(act, done,
                new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED);
    }

    private static void install(Activity act, File apk) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !act.getPackageManager().canRequestPackageInstalls()) {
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
        act.startActivity(i);
    }
}
