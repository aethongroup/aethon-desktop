package com.aethon.stash;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Reads the release feed and answers one question: is there a build newer than the one installed?
 *
 * The feed is the public release list of the repo. Only a release whose tag is exactly
 * <prefix>X.Y.Z, which is not a draft and not a pre-release, and which carries an uploaded APK
 * asset with a sha256 digest, can become an update. Everything else is ignored, so a test build
 * or a half-finished release can never be offered as an update.
 *
 * The comparison is on versionCode, never on the version string: 1.0.10 sorts before 1.0.9 as text.
 */
public final class Feed {

    /** Newest acceptable update, or null when the installed build is already the newest. */
    public static UpdateInfo pick(String body, String tagPrefix, String installedVersionName, int installedVersionCode) {
        return pick(body, tagPrefix, installedVersionName, installedVersionCode, null);
    }

    /**
     * The same question, asked for a device whose ABIs are known.
     *
     * The channel names one APK as the update and may carry a universal one beside it. An APK whose
     * libraries are for another processor installs nowhere: the download passes the sha256, size and
     * versionCode checks and Android refuses the package afterwards, so the person is told there is an
     * update and then shown "App not installed" with no reason. So the asset is chosen before the download,
     * against the ABIs this device actually reports, and when none of the release's assets fits, the answer
     * says so in words instead of offering a package that cannot install.
     *
     * deviceAbis null means "assume the primary asset installs" - the behaviour of every caller before this,
     * kept for the release-list form where the choice is not made here.
     */
    public static UpdateInfo pick(String body, String tagPrefix, String installedVersionName, int installedVersionCode,
                                  String[] deviceAbis) {
        if (body == null) return null;
        String s = body.trim();
        if (s.length() == 0) return null;
        try {
            if (s.charAt(0) == '[') return fromList(new JSONArray(s), tagPrefix, installedVersionCode);
            return fromFlat(new JSONObject(s), installedVersionCode, deviceAbis);
        } catch (Throwable t) {
            return null;
        }
    }

    /** Whether an asset entry can be downloaded and verified at all: https, a real sha256, a size. */
    static boolean usableAsset(JSONObject a) {
        if (a == null) return false;
        String url = a.optString("url", "");
        if (url == null || !url.startsWith("https://")) return false;
        if (!Verify.validHash(a.optString("sha256", ""))) return false;
        return a.optLong("size", 0) > 0;
    }

    static boolean has(String[] abis, String want) {
        if (abis == null) return false;
        for (int i = 0; i < abis.length; i++) if (want.equals(abis[i])) return true;
        return false;
    }

    static String join(String[] abis) {
        if (abis == null || abis.length == 0) return "none reported";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < abis.length; i++) { if (i > 0) b.append(", "); b.append(abis[i]); }
        return b.toString();
    }

    static String basename(String url) {
        if (url == null) return "";
        int i = url.lastIndexOf('/');
        return i < 0 ? url : url.substring(i + 1);
    }

    /**
     * The asset this device can install, or null. The rule, with no Android in it so it can be tested:
     * a device that reports arm64-v8a takes the primary asset; a 32-bit ARM device takes the universal one
     * when the channel carries a usable one; a device that reports neither ARM ABI fits no asset this
     * release carries, and that is said rather than guessed.
     */
    static JSONObject assetFor(String[] deviceAbis, JSONObject flat) {
        if (deviceAbis == null) return flat;
        if (has(deviceAbis, "arm64-v8a")) return flat;
        if (has(deviceAbis, "armeabi-v7a") || has(deviceAbis, "armeabi")) {
            JSONObject uni = flat.optJSONObject("universal");
            return usableAsset(uni) ? uni : null;
        }
        return null;
    }

    /** Why no asset fits, naming what the device reports and what the release carries. */
    static String whyNoAsset(String[] deviceAbis, JSONObject flat) {
        JSONObject uni = flat.optJSONObject("universal");
        String primary = basename(flat.optString("url", ""));
        String carries = "the primary asset is " + (primary.length() > 0 ? primary : "unnamed")
                + " (arm64-v8a only)"
                + (usableAsset(uni)
                    ? ", the universal asset is " + uni.optString("name", basename(uni.optString("url", "")))
                    : ", and this release carries no usable universal asset");
        boolean arm32 = has(deviceAbis, "armeabi-v7a") || has(deviceAbis, "armeabi");
        if (arm32) {
            return "this device reports " + join(deviceAbis) + ", which is 32-bit ARM, and " + carries;
        }
        return "this device reports " + join(deviceAbis) + ", which is neither arm64-v8a nor armeabi-v7a, so no "
                + "asset this release carries can install on it: " + carries;
    }

    private static UpdateInfo fromList(JSONArray arr, String tagPrefix, int installedCode) {
        UpdateInfo best = null;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject r = arr.optJSONObject(i);
            if (r == null) continue;
            if (r.optBoolean("draft", false)) continue;
            if (r.optBoolean("prerelease", false)) continue;
            String tag = r.optString("tag_name", "");
            if (tag == null || !tag.startsWith(tagPrefix)) continue;
            String ver = tag.substring(tagPrefix.length());
            if (!isVersion(ver)) continue;
            String notes = r.optString("body", "");
            int code = declaredCode(notes);
            if (code <= 0) code = deriveCode(ver);
            if (code <= installedCode) continue;
            JSONArray assets = r.optJSONArray("assets");
            if (assets == null) continue;
            UpdateInfo u = null;
            for (int j = 0; j < assets.length(); j++) {
                JSONObject a = assets.optJSONObject(j);
                if (a == null) continue;
                String name = a.optString("name", "");
                if (name == null || !name.toLowerCase().endsWith(".apk")) continue;
                String state = a.optString("state", "uploaded");
                if (!"uploaded".equals(state)) continue;
                String digest = a.optString("digest", "");
                if (digest == null || !digest.toLowerCase().startsWith("sha256:")) continue;
                String sha = digest.substring(7).trim();
                if (!Verify.validHash(sha)) continue;
                long size = a.optLong("size", 0);
                if (size <= 0) continue;
                String url = a.optString("browser_download_url", "");
                if (url == null || !url.startsWith("https://")) continue;
                u = new UpdateInfo();
                u.versionName = ver;
                u.versionCode = code;
                u.url = url;
                u.sha256 = sha;
                u.size = size;
                u.notes = trim(notes);
                break;
            }
            if (u != null && (best == null || u.versionCode > best.versionCode)) best = u;
        }
        return best;
    }

    /** A flat feed of one object, for a channel that is a file rather than a release list. */
    private static UpdateInfo fromFlat(JSONObject o, int installedCode, String[] deviceAbis) {
        UpdateInfo u = new UpdateInfo();
        u.versionCode = o.optInt("versionCode", 0);
        u.versionName = o.optString("versionName", "");
        u.notes = trim(o.optString("notes", ""));
        if (!Verify.newer(u.versionCode, installedCode)) return null;
        JSONObject asset = assetFor(deviceAbis, o);
        if (asset == null) {
            // Nothing this release carries can install here. Not an update, and not silence either: the
            // caller reports this sentence instead of offering a package Android will refuse.
            u.refusal = whyNoAsset(deviceAbis, o);
            return u;
        }
        u.url = asset.optString("url", "");
        u.sha256 = asset.optString("sha256", "");
        u.size = asset.optLong("size", 0);
        if (!Verify.validHash(u.sha256)) return null;
        if (u.size <= 0) return null;
        if (u.url == null || !u.url.startsWith("https://")) return null;
        return u;
    }

    /**
     * What the feed actually said, in words, when it carried nothing newer.
     *
     * pick() answers one question and answers it with null for four different facts: the feed came back
     * empty, it is not readable JSON, it carries no release of this product at all, or it carries ours
     * and none is newer. The caller used to turn all four into "none newer", so an absent entry - the
     * feed renamed, the prefix changed, the release list not yet carrying the product - read as "you are
     * up to date", which is the one answer nobody ever checks. This names which fact it was.
     */
    public static String explain(String body, String tagPrefix, int installedCode) {
        if (body == null) return "the feed did not come back";
        String s = body.trim();
        if (s.length() == 0) return "the feed came back empty";
        try {
            if (s.charAt(0) == '[') {
                JSONArray arr = new JSONArray(s);
                int ours = 0;
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject r = arr.optJSONObject(i);
                    if (r == null) continue;
                    if (r.optBoolean("draft", false) || r.optBoolean("prerelease", false)) continue;
                    String tag = r.optString("tag_name", "");
                    if (tag == null || !tag.startsWith(tagPrefix)) continue;
                    if (!isVersion(tag.substring(tagPrefix.length()))) continue;
                    ours++;
                }
                if (ours == 0) {
                    return "the feed answered with " + arr.length() + " release(s) and carries no "
                            + tagPrefix + " entry";
                }
                return "the feed answered with " + ours + " " + tagPrefix + " entry(ies) and none is "
                        + "newer than code " + installedCode;
            }
            JSONObject o = new JSONObject(s);
            return "the feed carries one entry, code " + o.optInt("versionCode", 0)
                    + ", and it is not newer than code " + installedCode;
        } catch (Throwable t) {
            return "the feed is not readable JSON (" + t.getClass().getSimpleName() + ")";
        }
    }

    /** True when this body carries at least one release of ours at all, newer or not. */
    public static boolean carriesEntry(String body, String tagPrefix) {
        if (body == null) return false;
        String s = body.trim();
        if (s.length() == 0) return false;
        try {
            if (s.charAt(0) != '[') return true;   // a flat channel is a single entry by construction
            JSONArray arr = new JSONArray(s);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject r = arr.optJSONObject(i);
                if (r == null) continue;
                String tag = r.optString("tag_name", "");
                if (tag != null && tag.startsWith(tagPrefix)) return true;
            }
        } catch (Throwable t) { }
        return false;
    }

    /** The download URL of the small JSON asset inside a pointer release. */
    public static String jsonAssetUrl(String releaseJson) {
        if (releaseJson == null) return null;
        try {
            JSONObject r = new JSONObject(releaseJson.trim());
            JSONArray assets = r.optJSONArray("assets");
            if (assets == null) return null;
            for (int i = 0; i < assets.length(); i++) {
                JSONObject a = assets.optJSONObject(i);
                if (a == null) continue;
                String name = a.optString("name", "");
                if (name == null || !name.toLowerCase().endsWith(".json")) continue;
                String url = a.optString("browser_download_url", "");
                if (url != null && url.startsWith("https://")) return url;
            }
        } catch (Throwable t) { }
        return null;
    }

    /** X.Y.Z only. A suffix like -test is not a version this app will update to. */
    public static boolean isVersion(String v) {
        if (v == null) return false;
        int dots = 0;
        int digits = 0;
        for (int i = 0; i < v.length(); i++) {
            char c = v.charAt(i);
            if (c == '.') {
                if (digits == 0) return false;
                dots++;
                digits = 0;
                if (dots > 2) return false;
            } else if (c >= '0' && c <= '9') {
                digits++;
                if (digits > 6) return false;
            } else {
                return false;
            }
        }
        return dots == 2 && digits > 0;
    }

    public static int deriveCode(String v) {
        String[] p = v.split("\\.");
        int a = num(p, 0), b = num(p, 1), c = num(p, 2);
        return a * 10000 + b * 100 + c;
    }

    private static int num(String[] p, int i) {
        if (p == null || i >= p.length) return 0;
        try { return Integer.parseInt(p[i].trim()); } catch (Throwable t) { return 0; }
    }

    /** A "versionCode: N" line in the release notes, when the publisher wrote one. */
    public static int declaredCode(String notes) {
        if (notes == null) return 0;
        String[] lines = notes.split("\n");
        for (int i = 0; i < lines.length; i++) {
            String l = lines[i].trim().toLowerCase();
            int at = l.indexOf("versioncode");
            if (at < 0) continue;
            int k = at + "versioncode".length();
            while (k < l.length() && (l.charAt(k) == ':' || l.charAt(k) == '=' || l.charAt(k) == ' ')) k++;
            int start = k;
            while (k < l.length() && l.charAt(k) >= '0' && l.charAt(k) <= '9') k++;
            if (k > start) {
                try { return Integer.parseInt(l.substring(start, k)); } catch (Throwable t) { return 0; }
            }
        }
        return 0;
    }

    private static String trim(String s) {
        if (s == null) return "";
        String t = s.trim();
        if (t.length() > 500) t = t.substring(0, 497) + "...";
        return t;
    }
}
