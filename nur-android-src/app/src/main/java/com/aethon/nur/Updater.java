package com.aethon.nur;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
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
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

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
    /** Backoff between the three attempts of one check. */
    private static final long[] RETRY_MS = {0L, 6000L, 20000L};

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

    // These are written from the check's worker thread and read on the main thread, so they are volatile:
    // a plain static can be read stale on the other thread, and "checking" stuck true means no later check.
    private static volatile boolean askedThisRun = false;
    private static volatile boolean checking = false;
    // The install the person already said yes to, waiting for something outside the app: the
    // "install unknown apps" switch, or the app being in front again. Static on purpose, one update at
    // a time; a killed process asks again, which is the honest outcome.
    private static volatile File pendingApk = null;
    private static volatile boolean inFront = false;
    // A download this run started and has not seen finish. The cleanup of old installers waits for it.
    private static volatile boolean downloading = false;

    private Updater() {
    }

    private static final class Release {
        String version;
        String apkUrl;
        // Hex SHA-256 of the APK, as the row carries it. Empty when the row has none.
        String sha256 = "";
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
                boolean newer = false;
                try {
                    tidyOldDownloads(act);
                    /* THREE ATTEMPTS WITH BACKOFF. A refusal is a fact about this moment, not about the
                       build, so it is retried instead of remembered; one failed attempt at the moment a
                       phone wakes is not an answer either. */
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
                    if (last != null) throw last;
                    // Inside the try on purpose: a version this app cannot read is a check that could not
                    // measure, not a reason to take the whole process down from a worker thread.
                    newer = rel != null && isNewer(rel.version, BuildConfig.VERSION_NAME);
                } catch (Throwable t) {
                    // Not "up to date". A check that read nothing has not measured anything, and it
                    // says which path it looked for rather than leaving a quiet line that reads like a
                    // clean result - an updater that reports current because it found nothing is worse
                    // than one that fails, because nobody ever sees it.
                    Log.i(TAG, "update check could not measure: " + t);
                }
                checking = false;
                if (!newer) return;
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
     * Installers this app already used are dead weight in its own storage: every update left its APK
     * behind, for ever. Anything named Nur-<version>.apk whose version is not newer than the one that is
     * installed has done its job. Nothing is touched while a download is running or an install is
     * waiting for the person, because those files are in use.
     */
    private static void tidyOldDownloads(Activity act) {
        try {
            if (downloading || pendingApk != null) return;
            File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            File[] files = dir == null ? null : dir.listFiles();
            if (files == null) return;
            for (File f : files) {
                String n = f.getName();
                if (!n.startsWith("Nur-") || !n.endsWith(".apk")) continue;
                String v = n.substring(4, n.length() - 4);
                if (!isNewer(v, BuildConfig.VERSION_NAME) && f.delete()) {
                    Log.i(TAG, "update cleanup: removed the used installer " + n);
                }
            }
        } catch (Throwable t) {
            Log.i(TAG, "update cleanup skipped: " + t);
        }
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

    /**
     * A value that ends up in a file name or a download address: letters, digits and . _ + - only, and no
     * "..". The row comes from a feed this app does not control, and a version of "1.0/../../x" must not
     * become a path.
     */
    private static boolean safeSegment(String s) {
        return s != null && s.matches("[0-9A-Za-z._+\\-]{1,120}") && !s.contains("..");
    }

    /** The host answered, and it could not answer this question: a rate limit or its own failure.
     *  Not a 404 - that is a platform with no published build - and never "you are up to date". Before
     *  2026-12-15 the status was never read here: the feed was opened with getInputStream(), which throws
     *  on any 4xx or 5xx, so a 404 and a 503 arrived as the same exception. */
    static final class CouldNotCheck extends Exception {
        final int code;
        CouldNotCheck(int code) {
            super("the update feed answered " + code + ", so whether a newer version exists was not measured");
            this.code = code;
        }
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
        /* THE STATUS IS READ BEFORE THE BODY: 404 means this platform has no published build (null, which
           the caller treats as no offer and no claim), 429 and 5xx mean the host could not answer
           (CouldNotCheck, logged as "could not measure"), anything else that is not 2xx is a refusal named
           with its code. */
        final int code = c.getResponseCode();
        if (code == 404) {
            c.disconnect();
            Log.i(TAG, "release list: " + PRODUCT + "/" + PLATFORM + " answered 404, so this platform has no published build");
            return null;
        }
        /* EVERY NON-2xx OTHER THAN 404 IS A REFUSAL CARRYING ITS STATUS, not only 429 and 5xx. A host
           answering 403, 410 or 1027 for a spent daily allowance fell through to a plain IOException,
           which reads as a broken feed rather than as a refusal the next attempt can clear. */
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
        String sha256 = entry.optString("sha256", "");
        // The release asset, not the router: see RELEASE_BASE. A row that names no tag or no file keeps the
        // url it came with, because a fallback that guesses an address is worse than one that reports the
        // row it cannot use.
        if (!tag.isEmpty() && !file.isEmpty()) {
            if (!safeSegment(tag) || !safeSegment(file)) {
                throw new Exception("the router's row names a tag or file this app will not put in an address: "
                        + tag + " / " + file);
            }
            url = RELEASE_BASE + tag + "/" + file;
        }
        if (version.isEmpty() || url.isEmpty()) {
            throw new Exception("products." + PRODUCT + ".platforms." + PLATFORM
                    + " carries no version or no url; it has " + keys(entry));
        }
        if (!safeSegment(version)) {
            throw new Exception("the router's row names a version this app will not use in a file name: " + version);
        }
        if (!url.startsWith("https://")) {
            throw new Exception("the router's row names a download that is not https: " + url);
        }
        Release rel = new Release();
        rel.version = version;
        rel.apkUrl = url;
        rel.sha256 = sha256 == null ? "" : sha256.trim();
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
        // A run of digits longer than an int holds used to throw NumberFormatException out of the check's
        // worker thread, and an uncaught exception on any thread ends the process. It saturates instead.
        for (String b : bits) if (!b.isEmpty()) out[k++] = b.length() > 9 ? Integer.MAX_VALUE : Integer.parseInt(b);
        return out;
    }

    private static void prompt(final Activity act, final Release rel) {
        if (act.isFinishing() || act.isDestroyed()) return;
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

    /** A line on the glass for a failure the person would otherwise never learn about. */
    private static void tell(Activity act, int message) {
        try {
            Toast.makeText(act, message, Toast.LENGTH_LONG).show();
        } catch (Throwable t) {
            Log.i(TAG, "update message could not be shown: " + t);
        }
    }

    private static void download(final Activity act, final Release rel) {
        final String fileName = "Nur-" + rel.version + ".apk";
        Log.i(TAG, "update downloading " + rel.apkUrl);
        final DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) {
            tell(act, R.string.update_failed);
            return;
        }
        // DownloadManager will not write over a destination that is already there: it fails the request
        // with ERROR_FILE_ALREADY_EXISTS. A second try at the same version (the first one cancelled, cut
        // off, or never installed) then fell through to whatever bytes the first try left. Clear it.
        File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir != null) {
            File stale = new File(dir, fileName);
            if (stale.exists() && !stale.delete()) {
                Log.i(TAG, "update: could not clear an older " + fileName);
            }
        }
        final long id;
        try {
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(rel.apkUrl));
            req.setTitle("نور " + rel.version);
            req.setMimeType("application/vnd.android.package-archive");
            req.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalFilesDir(act, Environment.DIRECTORY_DOWNLOADS, fileName);
            id = dm.enqueue(req);
        } catch (Throwable t) {
            // No external storage, or a download the system refuses to queue: tell the person, because
            // "update now" followed by nothing looks like a button that does not work.
            Log.i(TAG, "update download could not start: " + t);
            tell(act, R.string.update_failed);
            return;
        }
        downloading = true;

        BroadcastReceiver done = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) != id) return;
                try {
                    context.unregisterReceiver(this);
                } catch (Throwable ignored) {
                }
                downloading = false;
                // The broadcast is sent when a download fails too, and a failure can leave a half-written
                // file behind that is not empty. The download's own status is what says it finished.
                if (!finished(dm, id)) {
                    Log.i(TAG, "update download did not finish");
                    tell(act, R.string.update_failed);
                    return;
                }
                File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                File apk = new File(dir, fileName);
                Log.i(TAG, "update downloaded " + (apk.exists() ? apk.length() : 0) + " bytes");
                if (!apk.exists() || apk.length() == 0) {
                    Log.i(TAG, "update download produced no file");
                    tell(act, R.string.update_failed);
                    return;
                }
                verifyThenInstall(act, apk, rel.sha256);
            }
        };
        ContextCompat.registerReceiver(act, done,
                new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED);
    }

    /**
     * Did this download end in STATUS_SUCCESSFUL? A query that cannot be answered is not a failure: the
     * file's own size and digest are still checked after it.
     */
    private static boolean finished(DownloadManager dm, long id) {
        Cursor c = null;
        try {
            c = dm.query(new DownloadManager.Query().setFilterById(id));
            if (c == null || !c.moveToFirst()) return false;
            int status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status != DownloadManager.STATUS_SUCCESSFUL) {
                Log.i(TAG, "update download status=" + status + " reason="
                        + c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON)));
            }
            return status == DownloadManager.STATUS_SUCCESSFUL;
        } catch (Throwable t) {
            Log.i(TAG, "update download status could not be read: " + t);
            return true;
        } finally {
            if (c != null) c.close();
        }
    }

    /**
     * The digest is read off the main thread (an APK is tens of megabytes), and the install is handed
     * back to it. A file that is not the bytes the feed named is deleted and never reaches the installer.
     */
    private static void verifyThenInstall(final Activity act, final File apk, final String sha256) {
        final Handler ui = new Handler(Looper.getMainLooper());
        new Thread(new Runnable() {
            @Override
            public void run() {
                final String problem = digestProblem(apk, sha256);
                ui.post(new Runnable() {
                    @Override
                    public void run() {
                        if (problem != null) {
                            Log.i(TAG, "update refused: " + problem);
                            if (!apk.delete()) Log.i(TAG, "update: could not remove " + apk.getName());
                            tell(act, R.string.update_corrupt);
                            return;
                        }
                        // Android 10+ refuses to start an activity from an app that is not in front, and
                        // the installer is an activity: started from here with the app in the background
                        // it simply never appears. Keep the file and finish on the next resume.
                        if (!inFront) {
                            Log.i(TAG, "update downloaded while the app is behind: installer waits for resume");
                            pendingApk = apk;
                            return;
                        }
                        install(act, apk);
                    }
                });
            }
        }).start();
    }

    /**
     * null when the file is what the feed named, or when the feed named nothing to compare it with (then
     * Android's own check - an update must be signed by the key of the app it replaces - is the only
     * guard, and the log says so). Otherwise, the reason the file is refused.
     */
    private static String digestProblem(File apk, String sha256) {
        String want = sha256 == null ? "" : sha256.trim().toLowerCase(Locale.ROOT);
        if (want.startsWith("sha256:")) want = want.substring(7);
        if (!want.matches("[0-9a-f]{64}")) {
            Log.i(TAG, "update: the feed row carries no usable sha256, so the file is not compared with one");
            return null;
        }
        try (InputStream in = new FileInputStream(apk)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            StringBuilder hex = new StringBuilder();
            for (byte b : md.digest()) hex.append(String.format("%02x", b));
            String got = hex.toString();
            if (got.equals(want)) {
                Log.i(TAG, "update verified: sha256 " + got);
                return null;
            }
            return "the file's sha256 is " + got + " but the feed names " + want;
        } catch (Throwable t) {
            return "the file could not be hashed: " + t;
        }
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
        try {
            Uri uri = FileProvider.getUriForFile(act,
                    act.getPackageName() + ".fileprovider", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            Log.i(TAG, "update installer starting for " + apk.getName() + " (" + apk.length() + " bytes)");
            act.startActivity(i);
        } catch (Throwable t) {
            // No installer on the phone, or a file the provider will not name: say so instead of ending
            // the process from a click handler.
            Log.i(TAG, "update installer could not start: " + t);
            tell(act, R.string.update_failed);
        }
    }
}
