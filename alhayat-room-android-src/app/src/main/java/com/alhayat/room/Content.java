package com.alhayat.room;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** The lessons and the strings, read from the assets the build generated out of the page's own files.
 *
 *  One source: alhayat-room/app/content.js and i18n.js. tools/alhayat-room/gen-android-content.mjs turns
 *  them into assets at build time, so this class never holds a copy of a lesson - it holds the shape. */
final class Content {

    final JSONArray subjects;
    final JSONObject strings;   // {ar:{...}, en:{...}}

    private Content(JSONArray subjects, JSONObject strings) {
        this.subjects = subjects;
        this.strings = strings;
    }

    static Content load(Context c) {
        try {
            JSONObject content = new JSONObject(read(c, "content.json"));
            JSONObject i18n = new JSONObject(read(c, "i18n.json"));
            return new Content(content.getJSONArray("subjects"), i18n);
        } catch (Exception e) {
            throw new IllegalStateException("the app's own assets could not be read: " + e, e);
        }
    }

    private static String read(Context c, String name) throws Exception {
        InputStream in = c.getAssets().open(name);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    /** A string from the page's own table, falling back to Arabic: the app is Arabic first. */
    String s(String key, String lang) {
        JSONObject table = strings.optJSONObject("en".equals(lang) ? "en" : "ar");
        if (table == null) table = strings.optJSONObject("ar");
        String v = table == null ? null : table.optString(key, null);
        if (v == null || v.isEmpty()) {
            JSONObject ar = strings.optJSONObject("ar");
            v = ar == null ? key : ar.optString(key, key);
        }
        return v;
    }

    /** A localised field: {"ar":..,"en":..} or a plain string. */
    static String loc(JSONObject o, String key, String lang) {
        if (o == null) return "";
        Object v = o.opt(key);
        if (v instanceof JSONObject) {
            JSONObject j = (JSONObject) v;
            String s = "en".equals(lang) ? j.optString("en", "") : j.optString("ar", "");
            if (s == null || s.isEmpty()) s = j.optString("ar", j.optString("en", ""));
            return s == null ? "" : s;
        }
        return v == null ? "" : String.valueOf(v);
    }

    static String loc(JSONObject o, String lang) {
        if (o == null) return "";
        String s = "en".equals(lang) ? o.optString("en", "") : o.optString("ar", "");
        if (s == null || s.isEmpty()) s = o.optString("ar", o.optString("en", ""));
        return s == null ? "" : s;
    }

    JSONObject subject(String id) {
        for (int i = 0; i < subjects.length(); i++) {
            JSONObject s = subjects.optJSONObject(i);
            if (s != null && id.equals(s.optString("id"))) return s;
        }
        return null;
    }

    /** Every lesson, in the order the page lists them. */
    JSONArray lessonsOf(JSONObject subject) {
        JSONArray out = new JSONArray();
        JSONArray units = subject == null ? null : subject.optJSONArray("units");
        if (units == null) return out;
        for (int u = 0; u < units.length(); u++) {
            JSONObject unit = units.optJSONObject(u);
            JSONArray ls = unit == null ? null : unit.optJSONArray("lessons");
            if (ls == null) continue;
            for (int i = 0; i < ls.length(); i++) out.put(ls.optJSONObject(i));
        }
        return out;
    }

    JSONObject lesson(String id) {
        for (int s = 0; s < subjects.length(); s++) {
            JSONArray ls = lessonsOf(subjects.optJSONObject(s));
            for (int i = 0; i < ls.length(); i++) {
                JSONObject l = ls.optJSONObject(i);
                if (l != null && id.equals(l.optString("id"))) return l;
            }
        }
        return null;
    }

    String subjectIdOfLesson(String lessonId) {
        for (int s = 0; s < subjects.length(); s++) {
            JSONObject sub = subjects.optJSONObject(s);
            JSONArray ls = lessonsOf(sub);
            for (int i = 0; i < ls.length(); i++) {
                JSONObject l = ls.optJSONObject(i);
                if (l != null && lessonId.equals(l.optString("id"))) return sub.optString("id");
            }
        }
        return null;
    }

    /** Total lessons, and how many are done, for one subject or for the whole app. */
    static int[] stats(Content content, JSONObject subject, JSONObject progress) {
        JSONArray ls = content.lessonsOf(subject);
        int done = 0;
        for (int i = 0; i < ls.length(); i++) if (isDone(progress, ls.optJSONObject(i))) done++;
        return new int[]{done, ls.length()};
    }

    static boolean isDone(JSONObject progress, JSONObject lesson) {
        if (progress == null || lesson == null) return false;
        JSONObject p = progress.optJSONObject(lesson.optString("id"));
        return p != null && p.optBoolean("done", false);
    }

    static int exercisesDone(JSONObject progress, JSONObject lesson) {
        if (progress == null || lesson == null) return 0;
        JSONObject p = progress.optJSONObject(lesson.optString("id"));
        JSONObject ex = p == null ? null : p.optJSONObject("ex");
        return ex == null ? 0 : ex.length();
    }
}
