package com.aethon.stash;

import java.util.Calendar;

/**
 * When a scheduled download fires, and how that time is written. Pure logic, no Android.
 *
 * The person picks a clock time ("22:30"), not a date, because that is how a downloader is used: the
 * same thing again tonight, or tomorrow night when tonight is already gone. So the answer to "when"
 * is the next time the clock reads that, which is today if it has not passed and tomorrow if it has.
 *
 * A day is added through Calendar and not by adding 86,400,000 ms: on the two nights a year the clocks
 * move, a fixed 24 hours lands an hour off the time the person chose.
 */
public final class Schedule {
    private Schedule() { }

    /** The next time the clock reads hour:minute, strictly after now. */
    public static long nextFire(long nowMs, int hour, int minute) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(nowMs);
        c.set(Calendar.HOUR_OF_DAY, clamp(hour, 0, 23));
        c.set(Calendar.MINUTE, clamp(minute, 0, 59));
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        long at = c.getTimeInMillis();
        if (at <= nowMs) {
            c.add(Calendar.DAY_OF_YEAR, 1);
            at = c.getTimeInMillis();
        }
        return at;
    }

    /** "07:05" - always two digits, so a column of these lines up and nothing is locale-dependent. */
    public static String label(int hour, int minute) {
        return two(clamp(hour, 0, 23)) + ":" + two(clamp(minute, 0, 59));
    }

    /** Reads "22:30" (or "9:5") into {hour, minute}. False when it is not a time, so a caller cannot store one. */
    public static boolean parse(String s, int[] out) {
        if (s == null || out == null || out.length < 2) return false;
        String t = s.trim();
        int colon = t.indexOf(':');
        if (colon <= 0 || colon == t.length() - 1) return false;
        try {
            int h = Integer.parseInt(t.substring(0, colon).trim());
            int m = Integer.parseInt(t.substring(colon + 1).trim());
            if (h < 0 || h > 23 || m < 0 || m > 59) return false;
            out[0] = h; out[1] = m;
            return true;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /** Whole minutes between now and a fire time, never negative. Used for the row the person reads. */
    public static long minutesUntil(long nowMs, long atMs) {
        long d = atMs - nowMs;
        return d <= 0 ? 0 : (d + 59999L) / 60000L;
    }

    private static int clamp(int v, int lo, int hi) { return v < lo ? lo : (v > hi ? hi : v); }

    private static String two(int v) { return v < 10 ? "0" + v : String.valueOf(v); }
}
