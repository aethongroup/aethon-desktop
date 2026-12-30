package com.aethon.stash;

import org.json.JSONObject;

/**
 * One file in the library, as the library knows it.
 *
 * The point of this class is that a library is not a folder listing: a folder listing forgets everything the
 * moment the screen closes. What a person decided about a file (it is a favourite) and what the app learned
 * about it (how long it plays, how big the picture is) has to survive a restart, so it is stored next to the
 * file's own facts and keyed by them.
 *
 * {@link #fingerprint()} is what makes a rescan cheap and safe: if the path, the size and the modified time
 * are the same, it is the same file, and nothing about it has to be read again.
 */
public final class MediaItem {
    public String path = "";
    public String name = "";
    public int kind = MediaKind.OTHER;
    public long size = 0;
    public long modified = 0;
    public String mime = "";
    /** Filled by a probe when one is available. Zero means "not known", never "zero seconds". */
    public long durationMs = 0;
    public int width = 0;
    public int height = 0;
    /** Set by the person, not by the file. */
    public boolean favorite = false;
    /** When this file was last opened from the library. Zero means never. */
    public long playedAt = 0;
    /** When the app first saw it, so "recent" means new to the library rather than newly touched. */
    public long addedAt = 0;
    /** Where it came from, when the app downloaded it and remembers. */
    public String sourceUrl = "";

    public MediaItem() { }

    public static MediaItem of(String path, String name, String mime, long size, long modified, long now) {
        MediaItem m = new MediaItem();
        m.path = path == null ? "" : path;
        m.name = name == null ? "" : name;
        m.mime = mime == null ? "" : mime;
        m.size = size;
        m.modified = modified;
        m.kind = MediaKind.of(m.name, m.mime);
        m.addedAt = now;
        return m;
    }

    /** Path, size and modified time. Same fingerprint, same file: nothing needs reading again. */
    public String fingerprint() {
        return path + "|" + size + "|" + modified;
    }

    public JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("path", path);
            o.put("name", name);
            o.put("kind", MediaKind.key(kind));
            o.put("size", size);
            o.put("modified", modified);
            o.put("mime", mime);
            o.put("durationMs", durationMs);
            o.put("width", width);
            o.put("height", height);
            o.put("favorite", favorite);
            o.put("playedAt", playedAt);
            o.put("addedAt", addedAt);
            o.put("sourceUrl", sourceUrl);
        } catch (Exception e) { Diag.w("a library row could not be written: " + path, e); }
        return o;
    }

    public static MediaItem fromJson(JSONObject o) {
        MediaItem m = new MediaItem();
        m.path = o.optString("path", "");
        m.name = o.optString("name", "");
        m.kind = MediaKind.parse(o.optString("kind", "other"));
        m.size = o.optLong("size", 0);
        m.modified = o.optLong("modified", 0);
        m.mime = o.optString("mime", "");
        m.durationMs = o.optLong("durationMs", 0);
        m.width = o.optInt("width", 0);
        m.height = o.optInt("height", 0);
        m.favorite = o.optBoolean("favorite", false);
        m.playedAt = o.optLong("playedAt", 0);
        m.addedAt = o.optLong("addedAt", 0);
        m.sourceUrl = o.optString("sourceUrl", "");
        // A record with no path names no file. Refusing it here keeps an empty row out of every screen.
        return m.path.length() == 0 ? null : m;
    }
}
