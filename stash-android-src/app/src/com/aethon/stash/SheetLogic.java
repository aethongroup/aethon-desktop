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

    /**
     * The big number, and only when there is one.
     *
     * A percentage that has never moved says the app is alive and nothing else. When the engine has
     * not given a figure, the sheet says what it is doing instead of printing 0%.
     */
    public static String headline(Store.Task t) {
        if (t == null) return "";
        int p = Math.round(t.pct);
        if (p <= 0) return "";
        if (p > 100) p = 100;
        return p + "%";
    }

    /** True when the engine has gone quiet: the sheet can then say it has stopped talking. */
    public static boolean stalled(Store.Task t, long now) {
        if (t == null || t.touched <= 0) return false;
        return now - t.touched > 45000L;
    }

    /** What the engine last said, or an empty string when it has not said anything yet. */
    public static String said(Store.Task t) {
        if (t == null || t.line == null) return "";
        return t.line;
    }

    /**
     * True only when the file the app is about to call done is actually on disk and not empty.
     *
     * The task says DONE when the engine's process exited; that is not the same as a file existing.
     * A screen that says Done over a file that is not there is worse than one that says nothing.
     */
    public static boolean landed(String path) {
        if (path == null || path.length() == 0) return false;
        java.io.File f = new java.io.File(path);
        return f.isFile() && f.length() > 0;
    }

    /** The size of the finished file, read from the file rather than from the engine's report. */
    public static long landedBytes(String path) {
        if (!landed(path)) return 0;
        return new java.io.File(path).length();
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
