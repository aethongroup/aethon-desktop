package com.aethon.stash;

import java.util.ArrayList;
import java.util.List;

/**
 * What the library screen is asking the index for, and the four rules the screen must not invent again.
 *
 * Phase 5 built the index underneath the screen - kinds, search that survives Arabic spelling, filters,
 * six orders, favourites, played times - and then the screen went on doing File.listFiles() with four sort
 * chips. Everything the index could answer was invisible, which is the same as not built. This class is the
 * one place the screen's controls turn into a {@link MediaQuery}, so the controls cannot drift from the rules
 * the tests prove, and the rest of it is the small decisions a screen makes: what a favourite toggle does,
 * what opening a file records, which rows the app is allowed to delete, and what a details sheet shows.
 *
 * No Android type appears in this class. The tests drive it on a plain JVM.
 */
public final class LibraryView {
    /** The search field. Empty means every name. */
    public String text = "";
    /** A bit per {@link MediaKind}. */
    public int kinds = MediaQuery.ALL_KINDS;
    public boolean favoritesOnly = false;
    /** New to the library, not newly touched on disk: that is what "recent" means to a person. */
    public int sort = MediaQuery.SORT_ADDED;
    public boolean desc = true;
    /** The size window. Zero and MAX_VALUE mean unbounded, which is what "any size" is. */
    public long minSize = 0;
    public long maxSize = Long.MAX_VALUE;
    /** The date window on when a file joined the library. Zero and MAX_VALUE mean unbounded. */
    public long since = 0;
    public long until = Long.MAX_VALUE;
    /** The window on when a file joined the library, which is what "added in the last week" asks. */
    public long addedSince = 0;
    public long addedUntil = Long.MAX_VALUE;

    public static final long MB = 1024L * 1024L;
    public static final long DAY = 24L * 60L * 60L * 1000L;

    /** The order chips, in the order they are drawn. Six, because the index can answer six. */
    public static final int[] SORTS = {
            MediaQuery.SORT_ADDED, MediaQuery.SORT_PLAYED, MediaQuery.SORT_NAME,
            MediaQuery.SORT_SIZE, MediaQuery.SORT_KIND, MediaQuery.SORT_MODIFIED
    };

    public MediaQuery query() {
        MediaQuery q = new MediaQuery();
        q.text = text == null ? "" : text;
        q.kinds = kinds;
        q.favoritesOnly = favoritesOnly;
        q.sort = sort;
        q.desc = desc;
        q.minSize = minSize;
        q.maxSize = maxSize;
        q.since = since;
        q.until = until;
        q.addedSince = addedSince;
        q.addedUntil = addedUntil;
        return q;
    }

    /** The rows this screen shows, filtered and ordered. The input list is not touched. */
    public List<MediaItem> apply(List<MediaItem> all) { return query().apply(all); }

    /** One kind, or all of them when kind is negative. */
    public LibraryView onlyKind(int kind) {
        kinds = kind < 0 || kind >= MediaKind.COUNT ? MediaQuery.ALL_KINDS : (1 << kind);
        return this;
    }

    /** Every file at least this big, or every file at most this big when cap is true. */
    public LibraryView sizeAtLeast(long bytes) { minSize = Math.max(0, bytes); maxSize = Long.MAX_VALUE; return this; }
    public LibraryView sizeAtMost(long bytes) { maxSize = Math.max(0, bytes); minSize = 0; return this; }

    /**
     * Files that joined the library in the last n days. It counts from the library's own addedAt, not from
     * the file's modified time: a backup tool that touches every file must not make the library look new.
     */
    public LibraryView addedWithin(int days, long now) {
        if (days <= 0 || now <= 0) { addedSince = 0; addedUntil = Long.MAX_VALUE; return this; }
        addedSince = now - days * DAY;
        addedUntil = Long.MAX_VALUE;
        return this;
    }

    /** No size window and no date window: the state the screen starts in. */
    public LibraryView clearWindows() {
        minSize = 0; maxSize = Long.MAX_VALUE; since = 0; until = Long.MAX_VALUE;
        addedSince = 0; addedUntil = Long.MAX_VALUE;
        return this;
    }

    /** Whether any window is set, so the screen can say the list is filtered. */
    public boolean hasWindows() {
        return minSize > 0 || maxSize != Long.MAX_VALUE || since > 0 || until != Long.MAX_VALUE
                || addedSince > 0 || addedUntil != Long.MAX_VALUE;
    }

    /** Whether a kind chip reads as chosen. "All" is chosen when every kind is. */
    public boolean showsKind(int kind) {
        if (kind < 0) return kinds == MediaQuery.ALL_KINDS;
        return kinds == (1 << kind);
    }

    /** The locale key for a kind, so a row and a chip name the same thing in the same words. */
    public static String kindKey(int kind) {
        if (kind == MediaKind.VIDEO) return "sheet.video";
        if (kind == MediaKind.AUDIO) return "sheet.audio";
        if (kind == MediaKind.IMAGE) return "kind.image";
        if (kind == MediaKind.DOCUMENT) return "kind.document";
        return "kind.other";
    }

    /** The locale key for an order chip. */
    public static String sortKey(int sort) {
        if (sort == MediaQuery.SORT_ADDED) return "lib.sort_added";
        if (sort == MediaQuery.SORT_PLAYED) return "lib.sort_played";
        if (sort == MediaQuery.SORT_NAME) return "lib.sort_name";
        if (sort == MediaQuery.SORT_SIZE) return "lib.sort_size";
        if (sort == MediaQuery.SORT_KIND) return "lib.sort_type";
        return "lib.sort_date";
    }

    /**
     * A favourite is the person's, so the toggle is the whole rule: flip it and report what it now is. The
     * caller writes the record; nothing here touches a file.
     */
    public static boolean toggleFavorite(MediaItem it) {
        if (it == null) return false;
        it.favorite = !it.favorite;
        return it.favorite;
    }

    /**
     * Opening a file records when. A time of zero is not a time, so it is refused rather than written: a row
     * that says it was played at the epoch would sort as the oldest thing in the library.
     */
    public static boolean markPlayed(MediaItem it, long now) {
        if (it == null || now <= 0) return false;
        it.playedAt = now;
        return true;
    }

    /**
     * Whether the library may delete this row.
     *
     * The rule the phase page demands before any delete is offered: nothing the library did not index, and
     * nothing outside the folders it reads, is deleted through it. A row's path has to be strictly inside one
     * of the roots - the root itself is a folder, not a file, and a path that merely starts with the same
     * letters ("/x/STASH2" against "/x/STASH") is a different folder, which is why the separator is part of
     * the test rather than a bare prefix.
     */
    public static boolean mayDelete(MediaItem it, List<String> roots) {
        if (it == null || it.path == null) return false;
        String p = it.path;
        if (p.length() == 0 || p.endsWith("/")) return false;
        // A path that climbs with ".." is refused whatever it starts with: "/lib/STASH/../x.mp4" begins with
        // the library's own folder and names a file outside it, which is the one thing this guard exists for.
        if (p.contains("/../") || p.endsWith("/..")) return false;
        if (roots == null) return false;
        for (int i = 0; i < roots.size(); i++) {
            String r = roots.get(i);
            if (r == null || r.length() == 0) continue;
            String base = r.endsWith("/") ? r : r + "/";
            if (p.length() > base.length() && p.startsWith(base)) return true;
        }
        return false;
    }

    /**
     * The details sheet, as key and value pairs in the order it shows them.
     *
     * An unknown value is the empty string, not a zero and not a dash: the screen decides how to say "not
     * known" in the person's language, and a duration of zero seconds is a fact this app never has - a file
     * whose length it did not read has no length, which is a different thing.
     */
    public static List<String[]> details(MediaItem it) {
        List<String[]> out = new ArrayList<String[]>();
        if (it == null) return out;
        out.add(new String[]{"lib.path", it.path == null ? "" : it.path});
        out.add(new String[]{"lib.sort_type", kindKey(it.kind)});
        out.add(new String[]{"lib.sort_size", Fmt.bytes(it.size)});
        out.add(new String[]{"lib.sort_added", it.addedAt > 0 ? Fmt.date(it.addedAt) : ""});
        out.add(new String[]{"lib.sort_played", it.playedAt > 0 ? Fmt.date(it.playedAt) : ""});
        out.add(new String[]{"lib.duration", it.durationMs > 0 ? Fmt.duration((int) (it.durationMs / 1000)) : ""});
        out.add(new String[]{"lib.source", it.sourceUrl == null ? "" : it.sourceUrl});
        return out;
    }

    /** What each kind weighs, for the storage line. Kinds with nothing in them are left out. */
    public static List<String[]> storageRows(LibraryStats s) {
        List<String[]> out = new ArrayList<String[]>();
        if (s == null) return out;
        for (int k = 0; k < MediaKind.COUNT; k++) {
            if (s.count[k] == 0) continue;
            out.add(new String[]{kindKey(k), Fmt.bytes(s.bytes[k]) + " · " + s.count[k]});
        }
        return out;
    }

    /** How much of the whole a part is, as a percentage. Zero total is zero, not a division. */
    public static int percent(long part, long whole) {
        if (whole <= 0) return 0;
        long p = part * 100 / whole;
        if (p < 0) return 0;
        return p > 100 ? 100 : (int) p;
    }
}
