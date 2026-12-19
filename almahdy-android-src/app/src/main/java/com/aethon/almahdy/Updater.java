package com.aethon.almahdy;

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

/**
 * Almahdy updates itself inside the app. It asks the public release list for the
 * newest Almahdy Android build, compares it with the copy that is installed, and
 * when a newer one exists it downloads the APK and hands it to the Android
 * installer. The person never has to fetch a file by hand.
 */
final class Updater {

    private static final String TAG = "ALMAHDY";
    private static final String API =
            "https://api.github.com/repos/aethongroup/aethon-desktop/releases";
    private static final String PREFIX = "almahdy-android-v";
    private static final int PER_PAGE = 100;
    // The repository held 1,157 releases on 2026-12-14 and this product's newest tag sat on page 6, so
    // a walk bounded at 8 pages was two pages - about 200 releases - from never finding itself again.
    // The bound is raised, and running past it is now its own outcome rather than a silent null: an
    // updater that stops seeing its own releases is an expiry date nobody can read.
    private static final int PAGES = 20;
    // A check that could not measure is retried on a later resume, this many times per run at most:
    // a phone that opens with no signal still gets its prompt when the network comes back, and a phone
    // in a shop is not a request generator.
    private static final int MAX_TRIES = 3;
    private static int triesThisRun = 0;
    private static final String PREFS = "almahdy_updater";
    private static final String PREF_PAGE = "last_page";

    private static boolean askedThisRun = false;
    private static boolean checking = false;

    /** The list refused the request: a rate limit or a block, which is not "there is no update". */
    private static final class RateLimited extends Exception {
        final int code;
        RateLimited(int code) {
            super("the release list refused the request: HTTP " + code);
            this.code = code;
        }
    }

    /** The walk ran to its bound without seeing this product, which is also not "there is no update". */
    private static final class NotSeen extends Exception {
        NotSeen(int pages) { super("walked " + pages + " page(s) of the release list and saw no "
                + PREFIX + " entry, so whether a newer build exists was not measured"); }
    }

    private Updater() {
    }

    private static final class Release {
        String version;
        String apkUrl;
    }

    static void checkQuietly(final Activity act) {
        if (askedThisRun || checking || act == null || act.isFinishing()) return;
        // ONE CHECK PER RUN, AND THE FLAG GOES UP BEFORE THE REQUEST. It used to be set inside prompt(),
        // which only runs when an update was found - so an app with nothing to install set nothing and
        // every resume checked again, six unauthenticated requests each, and ten resumes in an hour was
        // the whole 60-an-hour budget.
        askedThisRun = true;
        checking = true;
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                Release rel = null;
                Throwable failure = null;
                try {
                    rel = newestRelease(act);
                } catch (Throwable t) {
                    failure = t;
                }
                checking = false;
                if (rel == null) {
                    // Two different facts used to arrive here as the same silent return: the list was
                    // read and carries no release of ours, or the list could not be reached at all. The
                    // second one is not "there is no update", it is "whether there is one was not
                    // measured", and a log that says neither leaves the next person guessing which.
                    if (failure instanceof NotSeen) {
                        // Not a refusal and not a failure: the walk ran to its bound and this product was
                        // not in it. The person cannot act on that, and saying nothing on screen is right;
                        // saying nothing in the log is how an updater expires without anyone noticing.
                        Log.i(TAG, "the updater could not see itself: " + failure);
                    } else if (failure != null) {
                        Log.i(TAG, "could not reach the release list, so whether there is an update was"
                                + " not measured: " + failure);
                        if (triesThisRun < MAX_TRIES) {
                            triesThisRun++;
                            askedThisRun = false;
                        }
                        // A refusal is a fact about the app's own reach, and the person is the only one
                        // who can do anything about it - so it is said, in the app's own voice, instead
                        // of leaving a screen that looks exactly like "you are up to date".
                        if (failure instanceof RateLimited) {
                            ui.post(new Runnable() {
                                @Override
                                public void run() {
                                    try {
                                        Toast.makeText(act, R.string.update_refused,
                                                Toast.LENGTH_LONG).show();
                                    } catch (Throwable ignored) {
                                    }
                                }
                            });
                        }
                    } else {
                        Log.i(TAG, "the release list answered and carries no " + PREFIX
                                + " entry, so there is no published build to update to");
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

    private static Release newestRelease(final Activity act) throws Exception {
        int start = 1;
        try {
            // Start where this product was last seen, minus one page, so the common case is one or two
            // requests instead of a walk from the top of a repository that holds over a thousand releases.
            start = Math.max(1, act.getSharedPreferences(PREFS, 0).getInt(PREF_PAGE, 1) - 1);
        } catch (Throwable ignored) {
        }
        for (int page = start; page <= PAGES; page++) {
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
                    try {
                        act.getSharedPreferences(PREFS, 0).edit().putInt(PREF_PAGE, page).apply();
                    } catch (Throwable ignored) {
                    }
                    rel.version = tag.substring(PREFIX.length());
                    rel.apkUrl = a.optString("browser_download_url", "");
                    if (rel.apkUrl.isEmpty()) continue;
                    return rel;
                }
            }
            if (arr.length() < PER_PAGE) return null;
        }
        // The list ran out of pages before this product appeared. That is not "there is no update", it is
        // "the walk could not see far enough", and the two must never arrive as the same null.
        throw new NotSeen(PAGES - start + 1);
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
        c.setRequestProperty("User-Agent", "Almahdy-Android/" + BuildConfig.VERSION_NAME);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        StringBuilder sb = new StringBuilder();
        // THE STATUS IS READ BEFORE THE BODY. getInputStream() throws on a 403, and that throw used to be
        // caught as an anonymous failure: the app could not tell "no update" from "I was not allowed to
        // ask", and neither could the person holding the phone.
        final int code = c.getResponseCode();
        /* EVERY NON-2xx IS A REFUSAL CARRYING ITS STATUS. Until 2026-12-19 only 403 and 429 took the
           RateLimited branch; a 5xx - or a host answering 1027 because the account's daily allowance is
           spent - fell through to a plain IOException, which the caller logged as an unreachable list and
           said nothing about on screen. That is the same conflation of "refused" and "could not reach",
           one branch further down. A refusal is what the next attempt can clear, whatever number it
           arrives under, so it is the RateLimited branch. */
        if (code < 200 || code >= 300) {
            c.disconnect();
            throw new RateLimited(code);
        }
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
        final String fileName = "Almahdy-" + rel.version + ".apk";
        Log.i(TAG, "update downloading " + rel.apkUrl);
        DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) return;
        DownloadManager.Request req = new DownloadManager.Request(Uri.parse(rel.apkUrl));
        req.setTitle("المهدي " + rel.version);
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
