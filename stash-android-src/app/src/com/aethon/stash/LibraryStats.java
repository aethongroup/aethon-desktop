package com.aethon.stash;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * What the library weighs, counted by kind.
 *
 * Storage analysis is only useful if it answers a question a person asks out loud: what is taking the room,
 * and what would I get back if I deleted it. So the numbers are per kind and the list is the largest files
 * first, and a file that is not there any more is not counted at all.
 */
public final class LibraryStats {
    public final long[] bytes = new long[MediaKind.COUNT];
    public final int[] count = new int[MediaKind.COUNT];
    public long totalBytes = 0;
    public int totalCount = 0;

    public static LibraryStats of(List<MediaItem> items) {
        LibraryStats s = new LibraryStats();
        if (items == null) return s;
        for (int i = 0; i < items.size(); i++) {
            MediaItem it = items.get(i);
            if (it == null) continue;
            int k = it.kind < 0 || it.kind >= MediaKind.COUNT ? MediaKind.OTHER : it.kind;
            s.bytes[k] += Math.max(0, it.size);
            s.count[k]++;
            s.totalBytes += Math.max(0, it.size);
            s.totalCount++;
        }
        return s;
    }

    /** The biggest files, largest first, at most n of them. */
    public static List<MediaItem> largest(List<MediaItem> items, int n) {
        List<MediaItem> out = new ArrayList<MediaItem>();
        if (items != null) for (int i = 0; i < items.size(); i++) if (items.get(i) != null) out.add(items.get(i));
        Collections.sort(out, new Comparator<MediaItem>() {
            public int compare(MediaItem a, MediaItem b) {
                int c = Long.compare(b.size, a.size);
                return c != 0 ? c : a.path.compareTo(b.path);
            }
        });
        if (out.size() > n) return new ArrayList<MediaItem>(out.subList(0, n));
        return out;
    }

    /** What deleting every duplicate group would give back, given the bytes each group would keep. */
    public long reclaimable(List<Duplicate.Group> groups) {
        long sum = 0;
        if (groups == null) return 0;
        for (int i = 0; i < groups.size(); i++) sum += groups.get(i).wastedBytes();
        return sum;
    }
}
