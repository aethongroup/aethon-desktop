package com.aethon.stash;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Files that are the same file, and what deleting them would give back.
 *
 * Two rules keep this from becoming a way to lose something:
 *
 * 1. A group is only "confirmed" when the bytes were read and matched. A name and a size that happen to
 *    agree is a suspicion, and a suspicion is labelled as one, so no screen offers to delete on it.
 * 2. Hashing is budgeted. Reading every byte of a large library on a phone is a battery decision, so the
 *    caller says how many files may be read, and the work stops there instead of running to the end.
 *
 * The file a group keeps is the one a person would keep: a favourite first, then the oldest row in the
 * library, then the shortest path, so the answer is the same on every run.
 */
public final class Duplicate {
    private Duplicate() { }

    /** Reads the bytes of a file and returns a digest, or null when it could not be read. */
    public interface Hash {
        String of(String path);
    }

    public static final class Group {
        public final List<MediaItem> items = new ArrayList<MediaItem>();
        /** True only when every member's bytes were read and matched. */
        public boolean confirmed = false;

        public MediaItem keep() {
            if (items.isEmpty()) return null;
            List<MediaItem> copy = new ArrayList<MediaItem>(items);
            Collections.sort(copy, new Comparator<MediaItem>() {
                public int compare(MediaItem a, MediaItem b) {
                    if (a.favorite != b.favorite) return a.favorite ? -1 : 1;
                    int c = Long.compare(a.addedAt, b.addedAt);
                    if (c != 0) return c;
                    return a.path.compareTo(b.path);
                }
            });
            return copy.get(0);
        }

        /** What deleting every member but the kept one would free. */
        public long wastedBytes() {
            long sum = 0;
            for (int i = 0; i < items.size(); i++) sum += Math.max(0, items.get(i).size);
            MediaItem k = keep();
            return k == null ? 0 : Math.max(0, sum - Math.max(0, k.size));
        }
    }

    /**
     * Groups the library's duplicates.
     *
     * Files of different sizes are never the same file, so only the sizes that occur more than once are
     * looked at, and only those are hashed. When the hash is unavailable (no reader on this platform, or a
     * file that vanished between the scan and the read) the group falls back to name and size and is marked
     * unconfirmed rather than dropped: the person can still be told the two look alike.
     */
    public static List<Group> find(List<MediaItem> items, Hash hash, int maxHashReads) {
        List<Group> out = new ArrayList<Group>();
        if (items == null || items.isEmpty()) return out;

        Map<Long, List<MediaItem>> bySize = new HashMap<Long, List<MediaItem>>();
        for (int i = 0; i < items.size(); i++) {
            MediaItem it = items.get(i);
            if (it == null || it.size <= 0) continue;
            Long k = Long.valueOf(it.size);
            List<MediaItem> bucket = bySize.get(k);
            if (bucket == null) { bucket = new ArrayList<MediaItem>(); bySize.put(k, bucket); }
            bucket.add(it);
        }

        int reads = 0;
        List<Long> sizes = new ArrayList<Long>(bySize.keySet());
        Collections.sort(sizes);
        for (int i = 0; i < sizes.size(); i++) {
            List<MediaItem> bucket = bySize.get(sizes.get(i));
            if (bucket.size() < 2) continue;

            Map<String, List<MediaItem>> byHash = new HashMap<String, List<MediaItem>>();
            Map<String, List<MediaItem>> byName = new HashMap<String, List<MediaItem>>();
            for (int j = 0; j < bucket.size(); j++) {
                MediaItem it = bucket.get(j);
                String h = null;
                if (hash != null && reads < maxHashReads) { reads++; h = hash.of(it.path); }
                if (h != null && h.length() > 0) {
                    List<MediaItem> g = byHash.get(h);
                    if (g == null) { g = new ArrayList<MediaItem>(); byHash.put(h, g); }
                    g.add(it);
                } else {
                    String n = MediaQuery.norm(it.name);
                    List<MediaItem> g = byName.get(n);
                    if (g == null) { g = new ArrayList<MediaItem>(); byName.put(n, g); }
                    g.add(it);
                }
            }
            for (List<MediaItem> g : byHash.values()) {
                if (g.size() < 2) continue;
                Group grp = new Group();
                grp.items.addAll(g);
                grp.confirmed = true;
                out.add(grp);
            }
            for (List<MediaItem> g : byName.values()) {
                if (g.size() < 2) continue;
                Group grp = new Group();
                grp.items.addAll(g);
                grp.confirmed = false;
                out.add(grp);
            }
        }
        Collections.sort(out, new Comparator<Group>() {
            public int compare(Group a, Group b) {
                int c = Long.compare(b.wastedBytes(), a.wastedBytes());
                if (c != 0) return c;
                MediaItem ka = a.keep(), kb = b.keep();
                String pa = ka == null ? "" : ka.path, pb = kb == null ? "" : kb.path;
                return pa.compareTo(pb);
            }
        });
        return out;
    }
}
