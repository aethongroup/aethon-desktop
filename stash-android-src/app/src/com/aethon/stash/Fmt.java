package com.aethon.stash;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public final class Fmt {
    public static String bytes(long b) {
        if (b <= 0) return "-";
        String[] u = {"B", "KB", "MB", "GB", "TB"};
        double v = b; int i = 0;
        while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
        if (i == 0) return ((long) v) + " " + u[i];
        return String.format(Locale.US, v < 10 ? "%.1f %s" : "%.0f %s", v, u[i]);
    }

    public static String duration(int sec) {
        if (sec <= 0) return "0:00";
        int h = sec / 3600, m = (sec % 3600) / 60, s = sec % 60;
        if (h > 0) return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        return String.format(Locale.US, "%d:%02d", m, s);
    }

    public static String date(long ms) {
        return new SimpleDateFormat("d MMM yyyy", Locale.getDefault()).format(new Date(ms));
    }

    public static String clock(long ms) {
        return new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(ms));
    }
}
