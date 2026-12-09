package com.aethon.stash;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public final class Store {
    public static final int QUEUED = 0, RUNNING = 1, DONE = 2, FAILED = 3, STOPPED = 4;

    public static final List<Task> tasks = new ArrayList<Task>();
    private static Context app;

    public static class Task {
        public String id = "";
        public String url = "";
        public String site = "";
        public String title = "";
        public String format = "";
        public String tag = "";
        public String container = "";
        public boolean audio = false;
        public boolean merge = false;
        public String videoFormat = "";
        public String line = "";
        /** Which stage the engine last said it was in: downloading, converting, or nothing yet. */
        public String phase = "";
        /** When the engine last said anything. Zero means "no word yet", not "ancient". */
        public long touched = 0;
        public String audioFormat = "";
        public String dir = "";
        public String base = "";
        public String path = "";
        public long total = 0;
        public float pct = 0f;
        public int state = QUEUED;
        public String error = "";
        public long created = 0;

        public JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("id", id); o.put("url", url); o.put("site", site); o.put("title", title);
                o.put("format", format); o.put("tag", tag); o.put("container", container);
                o.put("dir", dir); o.put("base", base); o.put("path", path);
                o.put("total", total); o.put("pct", (double) pct); o.put("state", state);
                o.put("error", error); o.put("created", created); o.put("audio", audio);
                o.put("merge", merge); o.put("videoFormat", videoFormat); o.put("audioFormat", audioFormat);
                o.put("line", line);
            } catch (Exception e) { }
            return o;
        }

        public static Task fromJson(JSONObject o) {
            Task t = new Task();
            t.id = o.optString("id"); t.url = o.optString("url"); t.site = o.optString("site");
            t.title = o.optString("title"); t.format = o.optString("format"); t.tag = o.optString("tag");
            t.container = o.optString("container"); t.dir = o.optString("dir"); t.base = o.optString("base");
            t.path = o.optString("path"); t.total = o.optLong("total");
            t.pct = (float) o.optDouble("pct", 0); t.state = o.optInt("state", QUEUED);
            t.error = o.optString("error"); t.created = o.optLong("created"); t.audio = o.optBoolean("audio", false);
            t.merge = o.optBoolean("merge", false); t.videoFormat = o.optString("videoFormat");
            t.audioFormat = o.optString("audioFormat"); t.line = o.optString("line");
            return t;
        }
    }

    public static void load(Context c) {
        app = c.getApplicationContext();
        tasks.clear();
        try {
            JSONArray a = new JSONArray(Prefs.queue(c));
            for (int i = 0; i < a.length(); i++) tasks.add(Task.fromJson(a.getJSONObject(i)));
        } catch (Exception e) { }
    }

    public static void save() {
        if (app == null) return;
        JSONArray a = new JSONArray();
        for (int i = 0; i < tasks.size(); i++) a.put(tasks.get(i).toJson());
        Prefs.queue(app, a.toString());
    }

    public static Task byId(String id) {
        for (int i = 0; i < tasks.size(); i++) if (tasks.get(i).id.equals(id)) return tasks.get(i);
        return null;
    }

    public static int activeCount() {
        int n = 0;
        for (int i = 0; i < tasks.size(); i++) if (tasks.get(i).state == RUNNING || tasks.get(i).state == QUEUED) n++;
        return n;
    }

    public static void add(Task t) {
        tasks.add(0, t);
        save();
    }

    public static void prune() {
        for (int i = tasks.size() - 1; i >= 0; i--) {
            Task t = tasks.get(i);
            if (t.state == DONE && i > 60) tasks.remove(i);
        }
        save();
    }
}
