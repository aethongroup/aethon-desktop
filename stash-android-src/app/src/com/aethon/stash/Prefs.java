package com.aethon.stash;

import android.content.Context;
import android.content.SharedPreferences;

public final class Prefs {
    private static SharedPreferences sp(Context c) {
        return c.getApplicationContext().getSharedPreferences("stash", Context.MODE_PRIVATE);
    }
    public static String lang(Context c) { return sp(c).getString("lang", "en"); }
    /* Null when the person has never chosen one. "en" is a value, and a default that cannot be told from a
       choice is why the app showed English to every phone that was set to something else. */
    public static String langOrNull(Context c) { return sp(c).contains("lang") ? sp(c).getString("lang", null) : null; }
    public static void lang(Context c, String v) { sp(c).edit().putString("lang", v).apply(); }
    public static boolean dark(Context c) { return sp(c).getBoolean("dark", true); }
    public static void dark(Context c, boolean v) { sp(c).edit().putBoolean("dark", v).apply(); }
    public static boolean followSystem(Context c) { return sp(c).getBoolean("sys", true); }
    public static void followSystem(Context c, boolean v) { sp(c).edit().putBoolean("sys", v).apply(); }
    public static String folder(Context c) { return sp(c).getString("folder", ""); }
    public static void folder(Context c, String v) { sp(c).edit().putString("folder", v).apply(); }
    public static int parallel(Context c) { return sp(c).getInt("parallel", 2); }
    public static void parallel(Context c, int v) { sp(c).edit().putInt("parallel", v).apply(); }
    public static String history(Context c) { return sp(c).getString("history", "[]"); }
    public static void history(Context c, String v) { sp(c).edit().putString("history", v).apply(); }
    public static String queue(Context c) { return sp(c).getString("queue", "[]"); }
    public static void queue(Context c, String v) { sp(c).edit().putString("queue", v).apply(); }
    public static boolean channelKnown(Context c) { return sp(c).getBoolean("channel", false); }
    public static void channelKnown(Context c, boolean v) { sp(c).edit().putBoolean("channel", v).apply(); }
    public static long lastCheck(Context c) { return sp(c).getLong("lastcheck", 0L); }
    public static void lastCheck(Context c, long v) { sp(c).edit().putLong("lastcheck", v).apply(); }
    public static boolean askedAllFiles(Context c) { return sp(c).getBoolean("asked", false); }
    public static void askedAllFiles(Context c, boolean v) { sp(c).edit().putBoolean("asked", v).apply(); }
    public static boolean wifiOnly(Context c) { return sp(c).getBoolean("wifionly", false); }
    public static void wifiOnly(Context c, boolean v) { sp(c).edit().putBoolean("wifionly", v).apply(); }
    public static boolean autoRetry(Context c) { return sp(c).getBoolean("autoretry", true); }
    public static void autoRetry(Context c, boolean v) { sp(c).edit().putBoolean("autoretry", v).apply(); }
    public static boolean embedMeta(Context c) { return sp(c).getBoolean("embedmeta", true); }
    public static void embedMeta(Context c, boolean v) { sp(c).edit().putBoolean("embedmeta", v).apply(); }
    public static boolean embedThumb(Context c) { return sp(c).getBoolean("embedthumb", true); }
    public static void embedThumb(Context c, boolean v) { sp(c).edit().putBoolean("embedthumb", v).apply(); }
    public static boolean subs(Context c) { return sp(c).getBoolean("subs", false); }
    public static void subs(Context c, boolean v) { sp(c).edit().putBoolean("subs", v).apply(); }
    /* The last profile a person actually chose, and the build that recorded it. Two values rather than one
       because a name without its stamp cannot be checked: the rule behind "high" is this app's own code, and
       a profile saved by another build is a claim about a rule that may no longer exist. */
    public static String profile(Context c) { return sp(c).getString("profile", ""); }
    public static void profile(Context c, String v) { sp(c).edit().putString("profile", v).apply(); }
    public static String profileStamp(Context c) { return sp(c).getString("profilestamp", ""); }
    public static void profileStamp(Context c, String v) { sp(c).edit().putString("profilestamp", v).apply(); }
    public static boolean askedNotifications(Context c) { return sp(c).getBoolean("askednotif", false); }
    public static void askedNotifications(Context c, boolean v) { sp(c).edit().putBoolean("askednotif", v).apply(); }
}
