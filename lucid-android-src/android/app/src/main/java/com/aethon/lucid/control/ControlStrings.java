package com.aethon.lucid.control;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;

/**
 * Every word the phone-control screen, the engine's step lines and the notifications say, in one
 * key to value store with the Arabic written by hand beside the English.
 *
 * Why a store and not a values-ar folder: Android picks a resource folder from the device locale, so a
 * values-ar folder answers the phone's language and cannot answer the app's own language setting. A
 * person who set LUCID to Arabic on an English phone would get an English panel, and a person who
 * never touched the setting would get whatever the phone said. The panel is the screen someone meets
 * at the moment the app has just asked them to leave it and change a setting, so it has to speak the
 * language they chose.
 *
 * Which language: the app's own choice first, then the phone's, then English. That is the rule
 * lucid-web's deviceLang() already applies for the Arabic family (exact tag, then base tag), so the
 * panel and the app cannot disagree about what "Arabic" means. The app's choice arrives through the
 * LucidAndroid bridge as a language code, and nothing else in that prefs file is touched.
 */
public final class ControlStrings {

    private static final String TAG = "LUCID-Control";
    private static final String ASSET = "control-panel-i18n.json";
    private static final String PREFS = "lucid_control";
    /* The app's interface language, as the web layer resolved it (for example ar-EG or en). Absent
       until the web layer has drawn once, which is exactly the "no choice was made" case. */
    private static final String PREF_LANG = "ui_lang";

    private static final Map<String, String> EN = new HashMap<>();
    private static final Map<String, String> AR = new HashMap<>();
    private static boolean loaded;
    private static boolean arabic;
    private static String resolved = "en";

    private ControlStrings() { }

    /** Load the store and settle the language. Safe to call more than once; the second call is free. */
    public static synchronized void init(Context c) {
        if (loaded || c == null) return;
        Context app = c.getApplicationContext() == null ? c : c.getApplicationContext();
        try {
            EN.clear();
            AR.clear();
            JSONObject root = new JSONObject(read(app));
            Iterator<String> keys = root.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                if (k.startsWith("_")) continue;
                JSONObject row = root.optJSONObject(k);
                if (row == null) continue;
                String en = row.optString("en", "");
                String ar = row.optString("ar", "");
                if (en.length() == 0 && ar.length() == 0) continue;
                EN.put(k, en);
                AR.put(k, ar);
            }
            loaded = true;
        } catch (Throwable t) {
            /* A store that will not parse must not take the panel down with it: every key falls back
               to its own name, which is visible and wrong in an obvious way rather than a crash. */
            Log.w(TAG, "the word store did not load: " + t);
            loaded = false;
        }
        resolved = language(app);
        arabic = isArabicCode(resolved);
        Log.i(TAG, "words: " + EN.size() + " key(s), language " + resolved + (arabic ? " (Arabic, right to left)" : ""));
    }

    /** The language the panel is speaking, for the log and for anything that has to report it. */
    public static String language() { return resolved; }

    public static boolean isArabic() { return arabic; }

    /** Right to left when the panel is speaking Arabic; every layout decision reads this. */
    public static boolean rtl() { return arabic; }

    /** One key's words in the language the panel is speaking, falling back to English, then to the key. */
    public static String t(String key) {
        if (key == null) return "";
        if (arabic) {
            String ar = AR.get(key);
            if (ar != null && ar.length() > 0) return ar;
        }
        String en = EN.get(key);
        if (en != null) return en;
        String ar = AR.get(key);
        return ar == null ? key : ar;
    }

    /**
     * The English words for a key, whatever the screen is speaking.
     *
     * The log is read by gates that grep it ("LUCID-Control: task ended", "step 1/4"), and a log line
     * that changes language with the interface would make every one of those greps silently blind -
     * a green that means "nothing matched" rather than "nothing failed". So the log is always English
     * and the screen is whatever the person chose.
     */
    public static String en(String key) {
        String en = EN.get(key);
        return en != null ? en : key;
    }

    /** 1 to ١, 2 to ٢: the digits the language writes with. */
    public static String arabicDigits(int n) {
        String d = String.valueOf(n);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < d.length(); i++) {
            char c = d.charAt(i);
            b.append(c >= '0' && c <= '9' ? (char) ('\u0660' + (c - '0')) : c);
        }
        return b.toString();
    }

    /**
     * A line that only exists in one of the two languages: empty means show nothing.
     *
     * The Arabic column is read directly here, not through t(): t() falls back to English when the
     * Arabic is empty, which is right for a missing translation and wrong for a line that is meant to
     * be absent. The 1.9.88 frame shows the result of getting that wrong - the setup instruction
     * printed twice in the Arabic panel, once from its own key and once from the hint that was
     * supposed to be blank.
     */
    public static String hint(String key) {
        String v;
        if (arabic) {
            String ar = AR.get(key);
            v = ar != null ? ar : t(key);
        } else {
            v = t(key);
        }
        return v.length() == 0 ? "" : "\n   " + v;
    }

    /* ------------------------------------------------------------------ language */

    private static String language(Context c) {
        String chosen = null;
        try {
            SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            chosen = sp.getString(PREF_LANG, null);
        } catch (Throwable t) {
            Log.w(TAG, "language: could not read the app's choice: " + t);
        }
        if (chosen != null && chosen.trim().length() > 0) return chosen.trim();
        try {
            Locale l = Locale.getDefault();
            if (l != null && l.getLanguage() != null && l.getLanguage().length() > 0) {
                String tag = l.getLanguage();
                if (l.getCountry() != null && l.getCountry().length() > 0) tag = tag + "-" + l.getCountry();
                return tag;
            }
        } catch (Throwable t) {
            Log.w(TAG, "language: the phone's locale was unreadable: " + t);
        }
        return "en";
    }

    /** Arabic means the ar family, by tag or by base tag, the same test deviceLang() makes. */
    private static boolean isArabicCode(String code) {
        if (code == null) return false;
        String low = code.toLowerCase(Locale.US);
        return low.equals("ar") || low.startsWith("ar-") || low.startsWith("ar_");
    }

    private static String read(Context c) throws Exception {
        InputStream in = c.getAssets().open(ASSET);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            try { in.close(); } catch (Exception ignored) { }
        }
    }
}
