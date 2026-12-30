package com.aethon.stash;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The library's memory: what is in the folder, what the app knows about each file, and what it already knew.
 *
 * A folder listing is read fresh every time the screen opens and forgets everything when it closes. This
 * keeps a record on disk instead, so a favourite is still a favourite after a restart, and so a rescan does
 * not read the same untouched files again: a row whose path, size and modified time are unchanged is the same
 * file, and it is reused as it was.
 *
 * The scan itself takes a {@link Probe}, which is how the metadata reader is kept out of this class. On a
 * phone the probe reads duration and picture size from the platform; in the tests it is a stub, and the
 * reuse rules can then be proven on a plain JVM with real files in a temporary folder.
 */
public final class LibraryIndex {
    private static final String FILE = "library-index.json";
    private static final int VERSION = 1;
    /** Deep enough for the folders a downloader makes, shallow enough that a wrong root cannot walk the phone. */
    private static final int MAX_DEPTH = 6;

    private LibraryIndex() { }

    /** Fills in what the platform can say about a file. Called once per file the index has not seen before. */
    public interface Probe {
        void fill(MediaItem it, File f);
    }

    public static final class Scan {
        public final List<MediaItem> items = new ArrayList<MediaItem>();
        /** Files read for the first time. */
        public int scanned = 0;
        /** Files whose row was already known and unchanged. */
        public int reused = 0;
        /** Rows dropped because the file is gone. */
        public int dropped = 0;
        /** Entries passed over on purpose: hidden, partial, or a folder. */
        public int skipped = 0;
    }

    /**
     * Walks the root and returns the rows it should have now.
     *
     * Nothing is deleted from disk here and nothing is written: the caller decides what to do with the rows.
     * A known row that is still on disk keeps its favourite flag and its played time, because those are the
     * person's, not the file's.
     */
    public static Scan scan(File root, List<MediaItem> known, Probe probe, long now) {
        Scan s = new Scan();
        Map<String, MediaItem> was = new HashMap<String, MediaItem>();
        if (known != null) for (int i = 0; i < known.size(); i++) {
            MediaItem k = known.get(i);
            if (k != null) was.put(k.fingerprint(), k);
        }
        Set<String> alive = new HashSet<String>();
        walk(root, 0, was, alive, probe, now, s);
        if (known != null) for (int i = 0; i < known.size(); i++) {
            MediaItem k = known.get(i);
            if (k != null && !alive.contains(k.fingerprint())) s.dropped++;
        }
        return s;
    }

    private static void walk(File dir, int depth, Map<String, MediaItem> was, Set<String> alive,
                             Probe probe, long now, Scan s) {
        if (dir == null || depth > MAX_DEPTH) return;
        File[] fs = dir.listFiles();
        if (fs == null) return;
        for (int i = 0; i < fs.length; i++) {
            File f = fs[i];
            String nm = f.getName();
            if (nm.startsWith(".")) { s.skipped++; continue; }
            if (f.isDirectory()) { walk(f, depth + 1, was, alive, probe, now, s); continue; }
            if (!Library.visible(nm)) { s.skipped++; continue; }
            long size = f.length();
            long mod = f.lastModified();
            MediaItem row = MediaItem.of(f.getAbsolutePath(), nm, null, size, mod, now);
            String fp = row.fingerprint();
            alive.add(fp);
            MediaItem old = was.get(fp);
            if (old != null) {
                // Same path, same size, same time: the row stands, including what the person set on it.
                s.items.add(old);
                s.reused++;
                continue;
            }
            row.addedAt = now;
            if (probe != null) {
                try { probe.fill(row, f); } catch (Throwable t) { Diag.w("a file could not be read for the library: " + nm, t); }
            }
            s.items.add(row);
            s.scanned++;
        }
    }

    public static MediaItem find(List<MediaItem> items, String path) {
        if (items == null || path == null) return null;
        for (int i = 0; i < items.size(); i++) {
            MediaItem it = items.get(i);
            if (it != null && path.equals(it.path)) return it;
        }
        return null;
    }

    // ---- the record on disk -------------------------------------------------------------------

    private static File file(Context c) { return new File(c.getApplicationContext().getFilesDir(), FILE); }

    public static List<MediaItem> load(Context c) {
        List<MediaItem> out = new ArrayList<MediaItem>();
        File f = file(c);
        if (!f.exists()) return out;
        FileInputStream in = null;
        try {
            in = new FileInputStream(f);
            InputStreamReader r = new InputStreamReader(in, "UTF-8");
            StringBuilder b = new StringBuilder();
            char[] buf = new char[8192];
            int n;
            while ((n = r.read(buf)) > 0) b.append(buf, 0, n);
            r.close();
            JSONObject o = new JSONObject(b.toString());
            if (o.optInt("v", 0) != VERSION) {
                // A record from another shape of this class is not half-read: the next scan writes a new one.
                Diag.w("the library record is version " + o.optInt("v", 0) + ", not " + VERSION + "; it will be rebuilt");
                return out;
            }
            JSONArray a = o.optJSONArray("items");
            if (a == null) return out;
            for (int i = 0; i < a.length(); i++) {
                MediaItem it = MediaItem.fromJson(a.getJSONObject(i));
                if (it != null) out.add(it);
            }
        } catch (Exception e) {
            Diag.w("the library record could not be read; the next scan will write a new one", e);
        } finally {
            try { if (in != null) in.close(); } catch (Exception e) { Diag.w("the library record's stream would not close; the rows above are what was read", e); }
        }
        return out;
    }

    public static void save(Context c, List<MediaItem> items) {
        JSONArray a = new JSONArray();
        if (items != null) for (int i = 0; i < items.size(); i++) if (items.get(i) != null) a.put(items.get(i).toJson());
        JSONObject o = new JSONObject();
        FileOutputStream out = null;
        File tmp = new File(file(c).getAbsolutePath() + ".tmp");
        try {
            o.put("v", VERSION);
            o.put("items", a);
            out = new FileOutputStream(tmp);
            OutputStreamWriter w = new OutputStreamWriter(out, "UTF-8");
            w.write(o.toString());
            w.flush();
            w.close();
            out = null;
            // Written beside the real file and moved over it, so a crash mid-write leaves the old record.
            if (!tmp.renameTo(file(c))) Diag.w("the library record could not be put in place");
        } catch (Exception e) {
            Diag.w("the library record could not be written", e);
        } finally {
            try { if (out != null) out.close(); } catch (Exception e) { Diag.w("the library record's stream would not close; whether the write landed is in the message above", e); }
        }
    }

    /** Read the record, rescan the folder, write it back, and return what the library now holds. */
    public static List<MediaItem> refresh(Context c, Probe probe) {
        List<MediaItem> known = load(c);
        Scan s = scan(Library.root(c), known, probe, System.currentTimeMillis());
        save(c, s.items);
        return s.items;
    }
}
