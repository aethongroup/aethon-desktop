package com.aethon.stash;

import android.content.Context;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * What this build says it is, read from the document the build itself packaged.
 *
 * assets/version.json is written by tools/release/stash-payload-stamp.py before the assets are linked into
 * the APK, so what it says is what these bytes were built from: the versionName the build was given, the
 * commit it was cut from, and the id_def that says which payload-id derivation the document is comparable
 * under. Nothing here is a constant in the source: a constant would be a second copy of a fact the build
 * already wrote, and the two would drift the first time a cut was made without editing it.
 *
 * The parse is separate from the read so it can be tested off the phone, and an absent or unreadable
 * document answers null rather than a plausible-looking build: "I cannot say what this build is" and "this
 * build is 1.1.7" are different answers, and a stamp recorded from the second when the truth is the first
 * is exactly the kind of record this app must not write.
 */
public final class BuildInfo {
    public final String version;
    public final String commit;
    public final int idDef;

    private BuildInfo(String version, String commit, int idDef) {
        this.version = version == null ? "" : version;
        this.commit = commit == null ? "" : commit;
        this.idDef = idDef;
    }

    /** null when the document carries no commit: a build that cannot name itself must not be given a name. */
    public static BuildInfo parse(String json) {
        if (json == null || json.trim().length() == 0) return null;
        try {
            JSONObject o = new JSONObject(json);
            String commit = o.optString("source_commit", o.optString("commit", ""));
            if (commit == null || commit.trim().length() == 0) return null;
            return new BuildInfo(o.optString("version", o.optString("versionName", "")), commit, o.optInt("id_def", 0));
        } catch (Throwable e) {
            return null;
        }
    }

    /** Read from the APK's own assets. null when it is not there or cannot be read. */
    public static BuildInfo read(Context c) {
        if (c == null) return null;
        InputStream in = null;
        try {
            in = c.getAssets().open("version.json");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return parse(out.toString("UTF-8"));
        } catch (Throwable e) {
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Throwable e) { }
        }
    }

    /** "150da49@3" - the short commit and the id_def, which is what a record needs to be comparable later. */
    public String stamp() {
        if (commit.length() == 0) return "";
        String shortCommit = commit.length() > 9 ? commit.substring(0, 9) : commit;
        return shortCommit + "@" + idDef;
    }

    public String describe() {
        return version.length() > 0 ? version + " (" + stamp() + ")" : stamp();
    }
}
