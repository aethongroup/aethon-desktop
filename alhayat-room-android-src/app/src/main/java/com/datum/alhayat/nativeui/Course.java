package com.datum.alhayat.nativeui;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/* The room's curriculum, read from assets/content.json - the file the build generates from the room
   page's own content.js. One source, one file: these screens never carry their own copy of a lesson.

   The classroom is a different product with its own content inside its own page; nothing here reads it
   and nothing here shows it. */
final class Course {
    private final JSONObject root;

    private Course(JSONObject root) { this.root = root; }

    static Course load(Context c) {
        try {
            InputStream in = c.getAssets().open("content.json");
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            return new Course(new JSONObject(bo.toString("UTF-8")));
        } catch (Exception e) {
            return new Course(null);
        }
    }

    boolean ok() { return root != null; }

    String version() { return root == null ? "" : root.optString("version", ""); }

    JSONArray subjects() {
        return root == null ? new JSONArray() : root.optJSONArray("subjects");
    }

    /* the pack carries both languages; an Arabic screen shows the Arabic name and nothing Latin */
    static String text(JSONObject o, String key, String lang) {
        if (o == null) return "";
        JSONObject v = o.optJSONObject(key);
        if (v == null) return o.optString(key, "");
        String s = v.optString(lang, "");
        if (s.isEmpty()) s = v.optString("ar", v.optString("en", ""));
        return s;
    }

    static JSONArray lessons(JSONObject subject) {
        JSONArray out = new JSONArray();
        JSONArray units = subject == null ? null : subject.optJSONArray("units");
        if (units == null) return out;
        for (int i = 0; i < units.length(); i++) {
            JSONObject u = units.optJSONObject(i);
            JSONArray ls = u == null ? null : u.optJSONArray("lessons");
            if (ls == null) continue;
            for (int j = 0; j < ls.length(); j++) {
                JSONObject l = ls.optJSONObject(j);
                if (l != null) out.put(l);
            }
        }
        return out;
    }

    /* the page's own rule, kept: a lesson is done when it is marked done or every exercise is marked */
    static boolean done(JSONObject lesson, JSONObject progress) {
        if (lesson == null || progress == null) return false;
        JSONObject p = progress.optJSONObject(lesson.optString("id", ""));
        if (p == null) return false;
        if (p.optBoolean("done", false)) return true;
        JSONArray ex = lesson.optJSONArray("ex");
        JSONObject marked = p.optJSONObject("ex");
        if (ex == null || marked == null) return false;
        for (int i = 0; i < ex.length(); i++) if (!marked.optBoolean(String.valueOf(i), false)) return false;
        return ex.length() > 0;
    }
}
