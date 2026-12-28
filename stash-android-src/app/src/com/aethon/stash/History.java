package com.aethon.stash;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * What the queue did, kept after the queue forgets it.
 *
 * Store.prune() drops finished tasks once there are more than sixty, which is right for the queue screen and
 * wrong for everything that wants to count: how many downloads worked, how many failed, how many bytes came
 * down. Those numbers were being thrown away with the rows. This keeps a bounded record of each finished
 * download, so the counts survive the pruning and a restart.
 *
 * Bounded on purpose: a phone is not a data warehouse, and a record that grows without a limit is a file that
 * eventually costs more than the downloads it describes. The newest KEEP are kept and the oldest fall off.
 *
 * The record is small and it holds no link and no file path: a title and a URL are the person's business and
 * nothing here needs them to count.
 */
public final class History {
    private History() { }

    /** How many finished downloads are remembered. The counts are over these, and that is stated where they are shown. */
    public static final int KEEP = 200;

    public static class Rec {
        public long at = 0;
        public String site = "";
        public boolean ok = false;
        public long bytes = 0;
        /** The sentence the queue showed, when the download failed. Empty when it worked. */
        public String why = "";

        public JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("at", at); o.put("site", site); o.put("ok", ok); o.put("bytes", bytes); o.put("why", why);
            } catch (Exception e) { Diag.w("a history record could not be written", e); }
            return o;
        }

        public static Rec fromJson(JSONObject o) {
            Rec r = new Rec();
            r.at = o.optLong("at", 0);
            r.site = o.optString("site", "");
            r.ok = o.optBoolean("ok", false);
            r.bytes = o.optLong("bytes", 0);
            r.why = o.optString("why", "");
            return r;
        }
    }

    /** Appends one record and drops the oldest past KEEP. Pure: the list handed in is not changed. */
    public static List<Rec> add(List<Rec> all, Rec r) {
        List<Rec> out = new ArrayList<Rec>();
        if (all != null) out.addAll(all);
        if (r != null) out.add(r);
        while (out.size() > KEEP) out.remove(0);
        return out;
    }

    /** {total, worked, failed}. */
    public static int[] counts(List<Rec> all) {
        int total = 0, worked = 0, failed = 0;
        if (all != null) {
            for (Rec r : all) {
                if (r == null) continue;
                total++;
                if (r.ok) worked++; else failed++;
            }
        }
        return new int[] { total, worked, failed };
    }

    /** Bytes of the downloads that worked: a failed one has nothing to add up. */
    public static long bytes(List<Rec> all) {
        long n = 0;
        if (all != null) for (Rec r : all) if (r != null && r.ok && r.bytes > 0) n += r.bytes;
        return n;
    }

    public static String toJson(List<Rec> all) {
        JSONArray a = new JSONArray();
        if (all != null) for (Rec r : all) if (r != null) a.put(r.toJson());
        return a.toString();
    }

    /**
     * Reads the stored records. A store that cannot be read is an empty history, not a crash and not a queue
     * that refuses to open: this is a count of what happened, and losing it is survivable in a way that losing
     * the queue is not.
     */
    public static List<Rec> parse(String json) {
        List<Rec> out = new ArrayList<Rec>();
        if (json == null || json.length() == 0) return out;
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o != null) out.add(Rec.fromJson(o));
            }
        } catch (Exception e) { Diag.w("the download history is unreadable; those counts are not restored", e); }
        return out;
    }

    /** Called once per finished download, from the only place that knows how it ended. */
    public static void record(Context c, Store.Task t, boolean ok) {
        if (c == null || t == null) return;
        Rec r = new Rec();
        r.at = System.currentTimeMillis();
        r.site = t.site == null ? "" : t.site;
        r.ok = ok;
        r.bytes = t.total > 0 ? t.total : 0;
        r.why = ok ? "" : (t.error == null ? "" : t.error);
        List<Rec> all = add(parse(Prefs.history(c)), r);
        Prefs.history(c, toJson(all));
    }
}
