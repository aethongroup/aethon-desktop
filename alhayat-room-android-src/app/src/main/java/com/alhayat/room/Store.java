package com.alhayat.room;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Random;

/** Everything the app keeps on the phone: who he is, what he chose, and the copy of his progress.
 *
 *  The account is the server's (token, name, progress) and the phone keeps a copy so the app opens with
 *  his lessons even before the room answers. Nothing here is a secret beyond the token, and the token is
 *  a random string the server issued - it is not a password and the PIN is never stored. */
final class Store {

    private static final String FILE = "alhayat.room";
    private final SharedPreferences sp;

    Store(Context c) {
        sp = c.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    String token() { return sp.getString("token", ""); }
    void token(String v) { sp.edit().putString("token", v == null ? "" : v).apply(); }

    String name() { return sp.getString("name", ""); }
    void name(String v) { sp.edit().putString("name", v == null ? "" : v).apply(); }

    String lang() { return sp.getString("lang", "ar"); }
    void lang(String v) { sp.edit().putString("lang", v).apply(); }

    /** system | light | dark */
    String theme() { return sp.getString("theme", "system"); }
    void theme(String v) { sp.edit().putString("theme", v).apply(); }

    float hue() { return sp.getFloat("hue", 172f); }
    void hue(float v) { sp.edit().putFloat("hue", v).apply(); }

    /** The device row the room's presence is keyed on, made once and kept. */
    String device() {
        String d = sp.getString("device", "");
        if (d == null || d.isEmpty()) {
            d = Long.toString(new Random().nextLong() & 0xFFFFFFL, 36);
            sp.edit().putString("device", d).apply();
        }
        return d;
    }

    /** progress: {"lessonId":{"ex":{"0":true},"done":false}} - the same shape the page keeps. */
    String progress() { return sp.getString("progress", "{}"); }
    void progress(String v) { sp.edit().putString("progress", v == null ? "{}" : v).apply(); }

    boolean onboarded() { return sp.getBoolean("onboarded", false); }
    void onboarded(boolean v) { sp.edit().putBoolean("onboarded", v).apply(); }
}
