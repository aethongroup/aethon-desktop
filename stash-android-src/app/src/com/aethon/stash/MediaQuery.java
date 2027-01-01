package com.aethon.stash;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * What the library is being asked for: some words, a kind, a size or a date, in an order.
 *
 * The search had to work in Arabic before it could be called a search. A person types "الحفله" and the file
 * is called "الحفلة": the ta marbuta and the ha are the same letter to them, and they are different bytes to a
 * string compare. The same for "احمد" against "أحمد", and for a name with the vowel marks still in it. So the
 * query and the name are both reduced to a comparable form first, and matching happens on that.
 *
 * Every method here is plain Java: the tests drive it on a JVM with no Android runtime.
 */
public final class MediaQuery {
    public static final int SORT_RECENT = 0, SORT_NAME = 1, SORT_SIZE = 2, SORT_KIND = 3, SORT_ADDED = 4,
            /** When the person last opened it. Rows never played sort last, not first. */
            SORT_PLAYED = 5,
            /** The file's own modified time, which is what the old screen called "newest". */
            SORT_MODIFIED = 6;
    /** Every kind, as a bit per {@link MediaKind}. */
    public static final int ALL_KINDS = (1 << MediaKind.COUNT) - 1;

    public String text = "";
    public int kinds = ALL_KINDS;
    public boolean favoritesOnly = false;
    public long minSize = 0;
    public long maxSize = Long.MAX_VALUE;
    /** Modified time window. Zero and MAX_VALUE mean unbounded. */
    public long since = 0;
    public long until = Long.MAX_VALUE;
    /**
     * When a file joined the library, which is a different question from when it was last touched: a backup
     * tool that rewrites every file changes the modified window and must not change what is new here.
     */
    public long addedSince = 0;
    public long addedUntil = Long.MAX_VALUE;
    public int sort = SORT_RECENT;
    public boolean desc = true;

    public MediaQuery kinds(int... ks) {
        int mask = 0;
        for (int i = 0; i < ks.length; i++) mask |= 1 << ks[i];
        this.kinds = ks.length == 0 ? ALL_KINDS : mask;
        return this;
    }

    /**
     * The comparable form of a name.
     *
     * Diacritics and the tatweel are removed, the alef variants become a bare alef, alef maqsura becomes ya,
     * and ta marbuta becomes ha, which is how people type these words on a phone. Latin text is lowercased
     * with the root locale so a Turkish device does not turn I into a dotted i.
     */
    public static String norm(String s) {
        if (s == null) return "";
        String v = s.toLowerCase(Locale.ROOT);
        StringBuilder b = new StringBuilder(v.length());
        for (int i = 0; i < v.length(); i++) {
            char c = v.charAt(i);
            if (c == '\u0640') continue;                                  // tatweel: a stretch, not a letter
            if (c >= '\u064B' && c <= '\u0652') continue;                  // harakat
            if (c == '\u0670') continue;                                   // superscript alef
            if (c >= '\u06D6' && c <= '\u06ED') continue;                  // Quranic marks
            if (c == '\u0623' || c == '\u0625' || c == '\u0622' || c == '\u0671') { b.append('\u0627'); continue; }
            if (c == '\u0649') { b.append('\u064A'); continue; }
            if (c == '\u0629') { b.append('\u0647'); continue; }
            b.append(c);
        }
        return b.toString();
    }

    private static String[] tokens(String text) {
        String n = norm(text).trim();
        if (n.length() == 0) return new String[0];
        String[] raw = n.split("\\s+");
        List<String> out = new ArrayList<String>();
        for (int i = 0; i < raw.length; i++) if (raw[i].length() > 0) out.add(raw[i]);
        return out.toArray(new String[out.size()]);
    }

    /** True when every word of the query appears somewhere in the name. */
    public boolean matches(MediaItem it) {
        if (it == null) return false;
        if (favoritesOnly && !it.favorite) return false;
        if ((kinds & (1 << it.kind)) == 0) return false;
        if (it.size < minSize || it.size > maxSize) return false;
        if (it.modified < since || it.modified > until) return false;
        long added = it.addedAt > 0 ? it.addedAt : it.modified;
        if (added < addedSince || added > addedUntil) return false;
        String[] want = tokens(text);
        if (want.length == 0) return true;
        String have = norm(it.name);
        for (int i = 0; i < want.length; i++) if (have.indexOf(want[i]) < 0) return false;
        return true;
    }

    /**
     * The order.
     *
     * The direction applies to the thing the person chose, and only to that. Two files that are equal on it
     * are always ordered by path, ascending, whichever way the column is sorted: reversing the whole comparison
     * would reverse the tiebreak too, and a list whose equal rows swap places when the arrow flips is a list
     * that looks like it changed when nothing did.
     */
    public Comparator<MediaItem> comparator() {
        final int s = sort;
        final boolean down = desc;
        return new Comparator<MediaItem>() {
            public int compare(MediaItem a, MediaItem b) {
                int c;
                if (s == SORT_NAME) c = norm(a.name).compareTo(norm(b.name));
                else if (s == SORT_SIZE) c = Long.compare(a.size, b.size);
                else if (s == SORT_KIND) {
                    c = Integer.compare(a.kind, b.kind);
                    if (c == 0) c = norm(a.name).compareTo(norm(b.name));
                } else if (s == SORT_ADDED) c = Long.compare(a.addedAt, b.addedAt);
                else if (s == SORT_PLAYED) c = Long.compare(a.playedAt, b.playedAt);
                else c = Long.compare(a.modified, b.modified);
                if (c != 0) return down ? -c : c;
                return a.path.compareTo(b.path);
            }
        };
    }

    /** The filtered, ordered copy. The input list is not touched. */
    public List<MediaItem> apply(List<MediaItem> in) {
        List<MediaItem> out = new ArrayList<MediaItem>();
        if (in != null) for (int i = 0; i < in.size(); i++) if (matches(in.get(i))) out.add(in.get(i));
        Collections.sort(out, comparator());
        return out;
    }
}
