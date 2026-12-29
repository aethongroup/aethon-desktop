package com.aethon.stash;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;
import android.util.Log;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import android.widget.TextView;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * In-app update.
 *
 * The channel is a release tagged exactly "stash-channel" carrying one small update.json, read by
 * tag so a newer release can never bury it. That pointer may move; the APK it names never does, and
 * every version keeps its own immutable update.json on its own release, so what the pointer said at
 * any moment can still be recovered from the version it pointed at.
 *
 * A build is offered only when the feed names a sha256 and a size, and installed only when the
 * downloaded bytes match both and the APK's own versionCode is greater than the installed one.
 * Android's signature check is the last line: a package signed with another key cannot replace this app.
 *
 * Every outcome is visible and distinct: newest, update found, lookup failed, rate limited, package
 * rejected. A download shows real progress, survives a dropped connection by resuming from the
 * bytes already on disk, and says so when it gives up.
 */
public final class Updater {
    private static final String TAG = "STASH";
    // Unauthenticated on purpose - the app has no account and no token - and GitHub limits that per IP, not
    // per phone: a carrier's address can carry thousands of phones, so a 403 or a 429 is a normal answer here
    // and must never be read as "no update". It is not: a 403/429 is LIMITED with its own message, a feed that
    // was read and names nothing newer is UP_TO_DATE, and a feed that does not mention this product at all is
    // FAILED naming the feed - never "you are up to date" from a list that did not answer. If an update check
    // ever comes back empty, read the status code before believing the answer.
    private static final String API = "https://api.github.com/repos/aethongroup/aethon-desktop/releases";
    static final String POINTER_TAG = "stash-channel";
    static final String TAG_PREFIX = "stash-android-v";
    static final long FLOOR_MS = UpdateGate.FLOOR_MS;
    private static final int ATTEMPTS = 3;
    /** One automatic check at a time; a second onResume while the first is running does nothing. */
    private static volatile boolean checking;

    public static final int UP_TO_DATE = 0, AVAILABLE = 1, FAILED = 2, LIMITED = 3;

    public interface Progress { void onProgress(long done, long total); }

    public static final class Flag { public volatile boolean cancelled; }

    public static final class Result {
        public int status = FAILED;
        public UpdateInfo update;
        public String detail = "";
        /** True once any HTTP answer came back, even an error code. False means nothing was reached. */
        public boolean answered;

        public String message() {
            if (status == AVAILABLE) return L10n.t("set.update_ready", update == null ? "" : update.versionName);
            if (status == UP_TO_DATE) return L10n.t("set.no_update");
            if (status == LIMITED) return L10n.t("set.update_limited");
            return L10n.t("set.update_failed");
        }
    }

    public static final class UpdateException extends Exception {
        public static final int HASH = 1, APK = 2, OLDER = 3, DOWNLOAD = 4, CANCELLED = 5;
        public final int reason;
        UpdateException(int reason, String m) { super(m); this.reason = reason; }
    }

    /** The ABIs this phone reports, so the asset that installs here is the one that gets offered. */
    static String[] deviceAbis() {
        try {
            return android.os.Build.SUPPORTED_ABIS;
        } catch (Throwable t) {
            return new String[0];
        }
    }

    public static int currentVersionCode(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return pi.versionCode;
        } catch (Exception e) { return 0; }
    }

    public static String currentVersionName(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return pi.versionName == null ? "" : pi.versionName;
        } catch (Exception e) { return ""; }
    }

    public static boolean configured() { return API.length() > 8; }

    /** Ask the channel. Never throws: the answer is a status the caller can show. */
    public static Result check(Context c) {
        Result r = new Result();
        if (!configured()) { r.detail = "no channel"; return r; }
        int local = currentVersionCode(c);
        String localName = currentVersionName(c);
        UpdateInfo found = null;
        String why = "";
        String feedBody = null;
        try {
            String pointer = getJson(API + "/tags/" + POINTER_TAG);
            r.answered = true;
            if (pointer == null) {
                why = "channel pointer missing";
            } else {
                String feedUrl = Feed.jsonAssetUrl(pointer);
                if (feedUrl == null) { why = "pointer carries no update.json"; }
                else {
                    String body = getJson(feedUrl);
                    if (body == null) { why = "update.json unreadable"; }
                    else { feedBody = body; found = Feed.pick(body, TAG_PREFIX, localName, local, deviceAbis()); }
                }
            }
        } catch (HttpError e) {
            r.answered = true; // a code came back, so the server was reached
            if (e.code == 403 || e.code == 429) {
                r.status = LIMITED;
                r.detail = "rate limited";
                Log.d(TAG, "update check: rate limited");
                return r;
            }
            why = "http " + e.code;
        } catch (Throwable t) {
            why = String.valueOf(t);
        }
        if (found != null && found.refusal.length() > 0) {
            // The release is newer, and none of its assets installs on this device. Reported as a failure
            // that names the reason, because an update offered and then refused by the installer is the
            // person seeing "App not installed" with nothing to go on.
            r.status = FAILED;
            r.detail = found.refusal;
            Log.i(TAG, "update not offered: " + found.refusal);
        } else if (found != null) {
            r.status = AVAILABLE;
            r.update = found;
            r.detail = "found " + found.versionName + " code " + found.versionCode;
        } else if (why.length() == 0) {
            // The feed was read and carried nothing newer. Which fact that is decides the answer: entries
            // of ours that are all older is "up to date", and no entry of ours at all is a check that did
            // not establish anything - it names the feed it read and reports FAILED, because "you are up
            // to date" from a list that does not mention this product is the answer nobody checks.
            String fact = Feed.explain(feedBody, TAG_PREFIX, local);
            if (Feed.carriesEntry(feedBody, TAG_PREFIX)) {
                r.status = UP_TO_DATE;
                r.detail = fact;
            } else {
                r.status = FAILED;
                r.detail = fact;
                Log.i(TAG, "update check did not establish whether there is an update: " + fact);
            }
        } else {
            r.status = FAILED;
            r.detail = why;
        }
        if (r.status == UP_TO_DATE || r.status == AVAILABLE) Prefs.channelKnown(c, true);
        Log.d(TAG, "update check: status " + r.status + " (" + r.detail + ")");
        return r;
    }

    /**
     * Downloads with real progress and resumes from whatever is already on disk. The file is only
     * accepted when its size and sha256 match the feed and its own versionCode beats the installed one.
     */
    public static File fetch(Context c, UpdateInfo u, Progress p, Flag flag) throws Exception {
        if (u == null) throw new UpdateException(UpdateException.DOWNLOAD, "no update");
        if (!Verify.validHash(u.sha256) || u.size <= 0) throw new UpdateException(UpdateException.HASH, "feed gave no hash");
        File dir = c.getExternalFilesDir(null);
        // The version comes from a file on the network; only plain characters may reach a file name.
        String safeVer = u.versionName == null ? "update" : u.versionName.replaceAll("[^A-Za-z0-9._-]", "_");
        File part = new File(dir, "stash-" + safeVer + ".apk.part");
        File out = new File(dir, "stash-" + safeVer + ".apk");
        int attempt = 0;
        while (true) {
            if (flag != null && flag.cancelled) throw new UpdateException(UpdateException.CANCELLED, "cancelled");
            attempt++;
            HttpURLConnection h = null;
            InputStream in = null;
            FileOutputStream fos = null;
            try {
                long have = part.exists() ? part.length() : 0;
                if (have > u.size) { part.delete(); have = 0; }
                if (have == u.size) break;
                h = (HttpURLConnection) new URL(u.url).openConnection();
                h.setConnectTimeout(20000);
                h.setReadTimeout(60000);
                h.setRequestProperty("User-Agent", "STASH/" + currentVersionName(c));
                if (have > 0) h.setRequestProperty("Range", "bytes=" + have + "-");
                int code = h.getResponseCode();
                if (code != 200 && code != 206) throw new UpdateException(UpdateException.DOWNLOAD, "http " + code);
                boolean append = (code == 206 && have > 0);
                if (!append) have = 0;
                in = h.getInputStream();
                fos = new FileOutputStream(part, append);
                byte[] buf = new byte[64 * 1024];
                int n;
                long done = have;
                long lastShown = 0;
                while ((n = in.read(buf)) > 0) {
                    if (flag != null && flag.cancelled) throw new UpdateException(UpdateException.CANCELLED, "cancelled");
                    fos.write(buf, 0, n);
                    done += n;
                    if (p != null && (done - lastShown) >= 256 * 1024) { lastShown = done; p.onProgress(done, u.size); }
                }
                fos.close(); fos = null;
                in.close(); in = null;
                if (p != null) p.onProgress(part.length(), u.size);
                if (part.length() == u.size) break;
                Log.d(TAG, "update download short: " + part.length() + " of " + u.size + " (attempt " + attempt + ")");
            } catch (UpdateException e) {
                throw e;
            } catch (Throwable t) {
                Log.d(TAG, "update download interrupted (attempt " + attempt + "): " + t);
            } finally {
                try { if (fos != null) fos.close(); } catch (Throwable t) { Diag.w("could not close the partial download", t); }
                try { if (in != null) in.close(); } catch (Throwable t) { Diag.w("could not close the download stream", t); }
                if (h != null) h.disconnect();
            }
            if (attempt >= ATTEMPTS) throw new UpdateException(UpdateException.DOWNLOAD, "gave up after " + ATTEMPTS);
            if (!waitBeforeRetry(1200L * attempt)) {
                // THE FLAG IS RESTORED AND THE LOOP STOPS. A swallow here logs nothing, restores nothing, and
                // leaves a retry loop that no longer honours the cancel the person pressed - a different
                // defect from a message that says too little, and the reason it gets its own case.
                throw new UpdateException(UpdateException.CANCELLED, "interrupted while waiting to retry the download");
            }
        }
        if (!Verify.matches(part, u.size, u.sha256)) {
            part.delete();
            Log.d(TAG, "update discarded: bytes do not match the published hash");
            throw new UpdateException(UpdateException.HASH, "hash mismatch");
        }
        int apkCode = apkVersionCode(c, part);
        if (apkCode <= 0) {
            part.delete();
            throw new UpdateException(UpdateException.APK, "not a readable package");
        }
        if (!Verify.newer(apkCode, currentVersionCode(c))) {
            part.delete();
            throw new UpdateException(UpdateException.OLDER, "code " + apkCode + " is not newer");
        }
        if (out.exists()) out.delete();
        if (!part.renameTo(out)) {
            part.delete();
            throw new UpdateException(UpdateException.DOWNLOAD, "could not place the package");
        }
        Log.d(TAG, "update ready: " + u.versionName + " code " + apkCode);
        return out;
    }

    /** The versionCode the package itself declares, which is what the comparison runs on. */
    public static int apkVersionCode(Context c, File apk) {
        try {
            PackageManager pm = c.getPackageManager();
            PackageInfo pi = pm.getPackageArchiveInfo(apk.getAbsolutePath(), 0);
            return pi == null ? 0 : pi.versionCode;
        } catch (Throwable t) { return 0; }
    }

    public static boolean canInstall(Context c) {
        try {
            if (android.os.Build.VERSION.SDK_INT < 26) return true;
            return c.getPackageManager().canRequestPackageInstalls();
        } catch (Throwable t) { return false; }
    }

    public static void install(Context c, File apk) {
        if (!canInstall(c)) {
            try {
                Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(s);
                return;
            } catch (Throwable t) { Diag.w("could not open the screen that allows installs", t); }
        }
        Uri uri = FileProviderLite.uriFor(apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    /**
     * The check the app runs by itself: once as soon as it is first opened, then at most once every
     * FLOOR_MS. The old rule required a channel entry, which only a successful check could write, so a
     * fresh install never checked once and the update path was decorative until someone found the
     * button. Silence on failure is kept: nothing is shown unless there is an update to install.
     */
    public static void autoCheck(final Activity a) {
        if (a == null || !configured()) return;
        if (checking) return;
        long now = System.currentTimeMillis();
        if (!UpdateGate.due(Prefs.lastCheck(a), now)) return;
        checking = true;
        new Thread(new Runnable() {
            public void run() {
                Result r = null;
                try {
                    r = check(a);
                } catch (Throwable t) {
                    Log.d(TAG, "update check threw: " + t);
                } finally {
                    checking = false;
                }
                // Only an answer counts as a check. An attempt that reached nothing leaves the stored
                // time alone, so the next time the app is opened it tries again instead of waiting.
                final Result done = r;
                Prefs.lastCheck(a, UpdateGate.recordAfter(Prefs.lastCheck(a), done != null && done.answered, now));
                if (done == null || !UpdateGate.shouldOffer(done.status, done.update != null)) return;
                a.runOnUiThread(new Runnable() {
                    public void run() { offer(a, done.update); }
                });
            }
        }).start();
    }

    public static void offer(final Activity a, final UpdateInfo u) {
        if (a == null || u == null) return;
        try {
            String notes = u.notes == null ? "" : u.notes.trim();
            if (notes.length() == 0) notes = "STASH " + u.versionName;
            new AlertDialog.Builder(a)
                    .setTitle(L10n.t("set.update_ready", u.versionName))
                    .setMessage(notes)
                    .setPositiveButton(L10n.t("set.install"), new DialogInterface.OnClickListener() {
                        public void onClick(DialogInterface d, int w) { downloadAndInstall(a, u); }
                    })
                    .setNegativeButton(L10n.t("sheet.cancel"), null)
                    .show();
        } catch (Throwable t) { Diag.w("the update dialog could not be shown", t); }
    }

    /** A visible, cancellable download with a real progress bar. A dropped line resumes, not restarts. */
    public static void downloadAndInstall(final Activity a, final UpdateInfo u) {
        final Flag flag = new Flag();
        final ProgressBar bar = new ProgressBar(a, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setProgress(0);
        final TextView pct = UI.text(a, "0%", 13, Theme.dim(), false);
        LinearLayout box = UI.col(a);
        box.setPadding(UI.dp(20), UI.dp(8), UI.dp(20), 0);
        box.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, UI.dp(6)));
        box.addView(pct);
        final AlertDialog dlg;
        try {
            dlg = new AlertDialog.Builder(a)
                    .setTitle(L10n.t("set.update_downloading"))
                    .setView(box)
                    .setNegativeButton(L10n.t("sheet.cancel"), new DialogInterface.OnClickListener() {
                        public void onClick(DialogInterface d, int w) { flag.cancelled = true; }
                    })
                    .create();
            dlg.show();
        } catch (Throwable t) {
            toast(a, L10n.t("set.update_failed"));
            return;
        }
        new Thread(new Runnable() {
            public void run() {
                String failure = null;
                File f = null;
                try {
                    f = fetch(a, u, new Progress() {
                        public void onProgress(final long done, final long total) {
                            final int p = total <= 0 ? 0 : (int) (done * 100 / total);
                            a.runOnUiThread(new Runnable() {
                                public void run() {
                                    bar.setProgress(p);
                                    pct.setText(p + "%");
                                }
                            });
                        }
                    }, flag);
                } catch (UpdateException e) {
                    Log.d(TAG, "update failed: reason " + e.reason + " " + e.getMessage());
                    if (e.reason == UpdateException.CANCELLED) failure = null;
                    else if (e.reason == UpdateException.HASH || e.reason == UpdateException.APK || e.reason == UpdateException.OLDER)
                        failure = withReason(L10n.t("set.update_bad"), e);
                    else failure = withReason(L10n.t("set.update_failed"), e);
                } catch (Throwable t) {
                    Log.d(TAG, "update failed: " + t);
                    failure = withReason(L10n.t("set.update_failed"), t);
                }
                final File got = f;
                final String msg = failure;
                a.runOnUiThread(new Runnable() {
                    public void run() {
                        try { dlg.dismiss(); } catch (Throwable t) { Diag.w("could not close the download dialog", t); }
                        if (got != null) install(a, got);
                        else if (msg != null) toast(a, msg);
                    }
                });
            }
        }).start();
    }

    static void toast(Activity a, String s) {
        try { Toast.makeText(a, s, Toast.LENGTH_LONG).show(); }
        catch (Throwable t) { Diag.w("could not show the update message: " + s, t); }
    }

    /**
     * The sentence a person sees when an update step fails, with the reason attached.
     *
     * A toast that says only "the update failed" is the shape this fleet spent a day removing: the person is
     * told that something went wrong and nothing about what, and the only record is a log line they will never
     * read. The cause is named, and a cause with no message still names its class - so the message can be
     * vague but it can never be empty.
     */
    static String withReason(String base, Throwable t) {
        if (t == null) return base;
        String m = t.getMessage();
        String why = t.getClass().getSimpleName() + (m == null || m.length() == 0 ? "" : ": " + m);
        return base + " (" + why + ")";
    }

    /**
     * Wait between download attempts, and stop when the thread is interrupted.
     *
     * True means the wait finished and the next attempt may run. False means the thread was interrupted: the
     * flag is restored, because a flag swallowed here leaves a retry loop that keeps going and that nothing
     * downstream can cancel.
     */
    static boolean waitBeforeRetry(long ms) {
        try { Thread.sleep(ms); return true; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); return false; }
    }

    static final class HttpError extends Exception {
        final int code;
        HttpError(int code) { super("http " + code); this.code = code; }
    }

    private static String getJson(String url) throws Exception {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(url).openConnection();
            h.setConnectTimeout(15000);
            h.setReadTimeout(20000);
            h.setRequestProperty("Accept", "application/vnd.github+json");
            h.setRequestProperty("User-Agent", "STASH");
            int code = h.getResponseCode();
            if (code == 404) return null;
            if (code != 200) throw new HttpError(code);
            return read(h.getInputStream());
        } finally {
            if (h != null) h.disconnect();
        }
    }

    static String read(InputStream in) throws Exception {
        BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = r.readLine()) != null) sb.append(line).append('\n');
        r.close();
        return sb.toString();
    }

    /**
     * Removes update files left behind. An installed update's package stays in the app's storage otherwise, and
     * each one is tens of megabytes. Anything older than two days is no longer a pending download.
     */
    public static void cleanup(Context c) {
        try {
            File dir = c.getExternalFilesDir(null);
            File[] fs = dir == null ? null : dir.listFiles();
            if (fs == null) return;
            long cutoff = System.currentTimeMillis() - 2L * 24 * 3600 * 1000;
            for (int i = 0; i < fs.length; i++) {
                String n = fs[i].getName();
                boolean ours = n.startsWith("stash-") && (n.endsWith(".apk") || n.endsWith(".apk.part"));
                if (ours && fs[i].lastModified() < cutoff) fs[i].delete();
            }
        } catch (Throwable t) { Diag.w("could not delete a stale update file", t); }
    }
}
