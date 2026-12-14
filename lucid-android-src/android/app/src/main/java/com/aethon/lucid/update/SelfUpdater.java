package com.aethon.lucid.update;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.aethon.lucid.BuildConfig;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;

/**
 * The self_update capability: fetch a newer APK, verify it, hand it to the system installer.
 *
 * On for a build a person installs directly from us, off for any build that ships through a store,
 * because the store owns updates there. The flag is a compile-time constant, so a store build does not
 * contain a path that could install anything even if something called it.
 *
 * What it refuses, and why each refusal matters more than the happy path:
 *
 *   the build does not know its own release version   RELEASE_VERSION is empty or 0.0.0, so "is this
 *                                                     newer" cannot be answered. Refusing beats
 *                                                     installing something older over something newer.
 *   the feed cannot be read                           no version, no url, or no sha256 in the row.
 *   the download is not the feed's bytes              sha256 mismatch, or a size that does not match.
 *   the APK is not signed by this app's key           installing it would either fail or, worse, be a
 *                                                     different app's package with the same id.
 *   the user has not allowed installs from us         canRequestPackageInstalls() is false.
 *
 * Every failure leaves the installed version exactly as it was: nothing is uninstalled, nothing is
 * replaced until the system installer itself does it, and a failed install simply does not happen.
 */
public final class SelfUpdater {

    /** What the feed row carries. The fleet publishes version, tag, url and sha256 per product. */
    public static final class Feed {
        public final String version;
        public final String url;
        public final String sha256;
        public final long size;
        public final String notes;

        Feed(String version, String url, String sha256, long size, String notes) {
            this.version = version;
            this.url = url;
            this.sha256 = sha256.toLowerCase(Locale.ROOT);
            this.size = size;
            this.notes = notes == null ? "" : notes;
        }
    }

    /** A refusal with a sentence a person can read. Never a silent no-op. */
    public static class Refused extends Exception {
        public Refused(String why) { super(why); }
    }

    /**
     * The feed advertises a version whose APK is not there.
     *
     * Its own type because it is not the same thing as a failed install and must not be reported as one:
     * the server told the person a newer version exists and then had nothing to give. A release publishes
     * only after its assets are uploaded, so this should be unreachable - and on 14 December the site
     * served a version for a few minutes with no payload, no APK and no feed behind it, which is the shape
     * that makes it reachable. 404 and 410 are the two codes that mean "the row is wrong", not "the
     * download broke".
     */
    public static final class Missing extends Refused {
        public Missing(String why) { super(why); }
    }

    private SelfUpdater() {}

    /** True when this build may update itself at all. A store build answers false and stops here. */
    public static boolean allowed() {
        return BuildConfig.SELF_UPDATE;
    }

    /** This build's own release version, or a refusal when the build never learned it. */
    public static String ownVersion() throws Refused {
        String v = BuildConfig.RELEASE_VERSION == null ? "" : BuildConfig.RELEASE_VERSION.trim();
        if (v.isEmpty() || v.equals("0.0.0")) {
            throw new Refused("this build does not carry its own release version, so whether a newer one exists cannot be answered");
        }
        return v;
    }

    /** Parse a feed row. Missing version, url or sha256 is a refusal, not a default. */
    public static Feed parseFeed(String json) throws Refused {
        try {
            JSONObject o = new JSONObject(json);
            String version = o.optString("version", "").trim();
            String url = o.optString("url", "").trim();
            String sha = o.optString("sha256", "").trim();
            if (version.isEmpty() || url.isEmpty() || sha.isEmpty()) {
                throw new Refused("the feed row has no " + (version.isEmpty() ? "version" : url.isEmpty() ? "url" : "sha256")
                        + ", so there is nothing to verify against");
            }
            if (!url.startsWith("https://")) {
                throw new Refused("the feed's url is not https, so the bytes could be replaced in transit");
            }
            return new Feed(version, url, sha, o.optLong("size", -1L), o.optString("notes", ""));
        } catch (Refused r) {
            throw r;
        } catch (Exception e) {
            throw new Refused("the feed could not be parsed: " + e.getMessage());
        }
    }

    /** Compare two dotted versions numerically. Returns true when {@code candidate} is newer. */
    public static boolean isNewer(String candidate, String installed) {
        String[] a = candidate.split("\\.");
        String[] b = installed.split("\\.");
        int n = Math.max(a.length, b.length);
        for (int i = 0; i < n; i++) {
            int x = i < a.length ? parseIntOrZero(a[i]) : 0;
            int y = i < b.length ? parseIntOrZero(b[i]) : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    private static int parseIntOrZero(String s) {
        try { return Integer.parseInt(s.replaceAll("[^0-9].*$", "")); } catch (Exception e) { return 0; }
    }

    /** Read the feed. The caller does this off the main thread. */
    public static Feed fetchFeed() throws Refused {
        if (!allowed()) throw new Refused("this build does not update itself: it ships through a store");
        if (BuildConfig.SELF_UPDATE_FEED == null || BuildConfig.SELF_UPDATE_FEED.isEmpty()) {
            throw new Refused("this build has no update feed configured");
        }
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(BuildConfig.SELF_UPDATE_FEED).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(15000);
            c.setRequestProperty("Accept", "application/json");
            int code = c.getResponseCode();
            if (code != 200) {
                throw new Refused("the update feed answered " + code + ", so whether a newer version exists was not measured");
            }
            try (InputStream in = c.getInputStream()) {
                java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
                byte[] b = new byte[8192];
                int r;
                while ((r = in.read(b)) > 0) buf.write(b, 0, r);
                return parseFeed(buf.toString("UTF-8"));
            }
        } catch (Refused r) {
            throw r;
        } catch (Exception e) {
            throw new Refused("the update feed could not be read: " + e.getMessage());
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Download the APK and verify it is the feed's bytes. Returns the file, or refuses. */
    public static File download(Context ctx, Feed f) throws Refused {
        File dir = new File(ctx.getCacheDir(), "self-update");
        if (!dir.exists() && !dir.mkdirs()) throw new Refused("no cache directory for the download");
        File out = new File(dir, "lucid-" + f.version + ".apk");
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(f.url).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            int code = c.getResponseCode();
            if (code == 404 || code == 410) {
                out.delete();
                throw new Missing("the feed advertises " + f.version + " and its APK answered " + code
                        + ", so there is nothing to install yet and what is installed is unchanged");
            }
            if (code != 200) throw new Refused("the APK download answered " + code);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            long total = 0;
            try (InputStream in = c.getInputStream(); FileOutputStream os = new FileOutputStream(out)) {
                byte[] b = new byte[16384];
                int r;
                while ((r = in.read(b)) > 0) {
                    md.update(b, 0, r);
                    os.write(b, 0, r);
                    total += r;
                    if (total > 200L * 1024 * 1024) throw new Refused("the download passed 200 MB, which is not this app");
                }
            }
            String got = hex(md.digest());
            if (!got.equals(f.sha256)) {
                out.delete();
                throw new Refused("the downloaded APK is sha256 " + got + " and the feed says " + f.sha256 + ", so it was deleted rather than installed");
            }
            if (f.size > 0 && total != f.size) {
                out.delete();
                throw new Refused("the downloaded APK is " + total + " bytes and the feed says " + f.size + ", so it was deleted rather than installed");
            }
            verifySignature(ctx, out);
            return out;
        } catch (Refused r) {
            throw r;
        } catch (Exception e) {
            out.delete();
            throw new Refused("the APK could not be downloaded: " + e.getMessage());
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** The APK must be signed by the same key as the installed app, or it is not our update. */
    static void verifySignature(Context ctx, File apk) throws Refused {
        try {
            PackageManager pm = ctx.getPackageManager();
            PackageInfo installed = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES);
            PackageInfo candidate = pm.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNATURES);
            if (candidate == null) throw new Refused("the downloaded file is not a readable APK");
            Signature[] a = installed.signatures;
            Signature[] b = candidate.signatures;
            if (a == null || b == null || a.length == 0 || b.length == 0) {
                throw new Refused("one of the two APKs reports no signature, so the update cannot be proven to be ours");
            }
            if (!Arrays.equals(a[0].toByteArray(), b[0].toByteArray())) {
                throw new Refused("the downloaded APK is signed by a different key than the installed app, so it was not installed");
            }
        } catch (Refused r) {
            throw r;
        } catch (Exception e) {
            throw new Refused("the signatures could not be compared: " + e.getMessage());
        }
    }

    /** Hand a verified APK to the system installer. The user's own tap is what installs it. */
    public static void install(Context ctx, File apk) throws Refused {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            throw new Refused("Android has not allowed this app to install packages yet, so the installer was not opened");
        }
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
    }

    /** The settings screen that lets the user allow installs, for the refusal above. */
    public static Intent installPermissionIntent(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null;
        return new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (byte x : b) sb.append(String.format(Locale.ROOT, "%02x", x));
        return sb.toString();
    }
}
