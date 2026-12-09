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
        if (body == null) return null;
        String s = body.trim();
        if (s.length() == 0) return null;
        try {
            if (s.charAt(0) == '[') return fromList(new JSONArray(s), tagPrefix, installedVersionCode);
            return fromFlat(new JSONObject(s), installedVersionCode);
        } catch (Throwable t) {
            return null;
        }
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
    private static UpdateInfo fromFlat(JSONObject o, int installedCode) {
        UpdateInfo u = new UpdateInfo();
        u.versionCode = o.optInt("versionCode", 0);
        u.versionName = o.optString("versionName", "");
        u.url = o.optString("url", "");
        u.notes = trim(o.optString("notes", ""));
        u.sha256 = o.optString("sha256", "");
        u.size = o.optLong("size", 0);
        if (!Verify.validHash(u.sha256)) return null;
        if (u.size <= 0) return null;
        if (u.url == null || !u.url.startsWith("https://")) return null;
        if (!Verify.newer(u.versionCode, installedCode)) return null;
        return u;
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
