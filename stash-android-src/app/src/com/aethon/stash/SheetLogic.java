package com.aethon.stash;

/**
 * What the download screen should say, kept free of Android so it can be tested off a phone.
 */
public final class SheetLogic {
    public static final int WAITING = 0, RUNNING = 1, DONE = 2, FAILED = 3, STOPPED = 4;

    public static int of(Store.Task t) {
        if (t == null) return FAILED;
        if (t.state == Store.DONE) return DONE;
        if (t.state == Store.FAILED) return FAILED;
        if (t.state == Store.STOPPED) return STOPPED;
        if (t.state == Store.RUNNING) return RUNNING;
        return WAITING;
    }

    public static boolean finished(int s) { return s == DONE || s == FAILED || s == STOPPED; }

    /** The percentage a person reads, clamped to what a bar can show. */
    public static String pctText(Store.Task t) {
        int p = t == null ? 0 : Math.round(t.pct);
        if (p < 0) p = 0;
        if (p > 100) p = 100;
        return p + "%";
    }

    /** Where the file went, as a person would look for it: Download/STASH, not a full path. */
    public static String where(String dir) {
        if (dir == null) return "";
        String d = dir.replace('\\', '/');
        int i = d.indexOf("/Download/");
        if (i >= 0) return "Download/" + d.substring(i + 10);
        int j = d.lastIndexOf('/');
        if (j < 0) return d;
        return j == d.length() - 1 ? d : d.substring(j + 1);
    }
}
