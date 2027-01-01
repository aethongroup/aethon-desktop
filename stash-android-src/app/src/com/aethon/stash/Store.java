package com.aethon.stash;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

public final class Store {
    public static final int QUEUED = 0, RUNNING = 1, DONE = 2, FAILED = 3, STOPPED = 4;
    /**
     * Waiting for its clock time. A scheduled task is a real task in the queue from the moment it is made:
     * it is stored, it survives a restart, and the row says when it will start - so a person can see it,
     * cancel it, or move it, rather than trusting an alarm nobody can look at.
     */
    public static final int SCHEDULED = 5;

    /** Read by the screens and written by the download threads, so a plain list is not safe here. */
    public static final List<Task> tasks = new CopyOnWriteArrayList<Task>();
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
        public volatile String line = "";
        /** Which stage the engine last said it was in: downloading, converting, or nothing yet. */
        public volatile String phase = "";
        /** When the engine last said anything. Zero means "no word yet", not "ancient". */
        public volatile long touched = 0;
        public String audioFormat = "";
        public String dir = "";
        public String base = "";
        public volatile String path = "";
        public volatile long total = 0;
        public volatile float pct = 0f;
        public volatile int state = QUEUED;
        public volatile String error = "";
        public long created = 0;
        /** When this task should start, for a task in SCHEDULED. Zero for everything else. */
        public long startAt = 0;
        /** How many times a failure has been retried by itself, and when the next try may start. */
        public int attempts = 0;
        public long retryAt = 0;
        /** The name is not known yet (a pasted batch): the title is read just before the download starts. */
        public boolean late = false;
        /** Set when the person or the network policy stops this task, so every download path can see it. Not saved. */
        public volatile boolean stop = false;
        /** True when the app was closed with this download in flight: the queue can say why it is not moving. */
        public boolean interrupted = false;
        /**
         * Set the moment the work is finished and the file exists, before anything else can read the task.
         *
         * A stop that arrives after this point cannot undo finished work: the person pressed stop on a
         * download, not on a file they already have. Nothing is deleted and the task reads complete.
         */
        public volatile boolean complete = false;
        /** A stop that arrived after complete: recorded, and deliberately not obeyed. Not saved. */
        public boolean stopLate = false;
        /**
         * Which queued work goes first. Higher runs sooner; equal priority runs in the order it was asked for.
         *
         * Saved, because a queue that comes back from a restart in a different order than the person left it
         * is a queue that lost a decision they made.
         */
        public int priority = 0;
        /**
         * Which kind of failure this was (Diagnosis). Saved, because a failure read after a restart must
         * still say what it was: the engine's words are gone by then, and "failed" alone is the sentence
         * this whole class exists to stop writing.
         */
        public int diag = 0;
        /**
         * The profile this download was asked for by, and the build stamp of the app that recorded it. The
         * stamp is what makes a saved profile checkable later: the same rule may not exist in the next build.
         */
        public String profile = "";
        public String profileBuild = "";

        public JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("id", id); o.put("url", url); o.put("site", site); o.put("title", title);
                o.put("format", format); o.put("tag", tag); o.put("container", container);
                o.put("dir", dir); o.put("base", base); o.put("path", path);
                o.put("total", total); o.put("pct", (double) pct); o.put("state", state);
                o.put("error", error); o.put("created", created); o.put("audio", audio); o.put("startAt", startAt);
                o.put("merge", merge); o.put("videoFormat", videoFormat); o.put("audioFormat", audioFormat);
                o.put("line", line);
                o.put("attempts", attempts); o.put("retryAt", retryAt); o.put("late", late);
                o.put("interrupted", interrupted); o.put("priority", priority);
                o.put("diag", diag); o.put("profile", profile); o.put("profileBuild", profileBuild);
            } catch (Exception e) { Diag.w("a queue task could not be written: " + id, e); }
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
            t.startAt = o.optLong("startAt", 0);
            t.merge = o.optBoolean("merge", false); t.videoFormat = o.optString("videoFormat");
            t.audioFormat = o.optString("audioFormat"); t.line = o.optString("line");
            t.attempts = o.optInt("attempts", 0); t.retryAt = o.optLong("retryAt", 0); t.late = o.optBoolean("late", false);
            t.interrupted = o.optBoolean("interrupted", false); t.priority = o.optInt("priority", 0);
            t.diag = o.optInt("diag", 0); t.profile = o.optString("profile", ""); t.profileBuild = o.optString("profileBuild", "");
            return t;
        }
    }

    public static void load(Context c) {
        app = c.getApplicationContext();
        tasks.clear();
        try {
            JSONArray a = new JSONArray(Prefs.queue(c));
            for (int i = 0; i < a.length(); i++) {
                Task t = Task.fromJson(a.getJSONObject(i));
                // A task saved as running belongs to a process that no longer exists. Left as it was, it
                // would show as downloading for ever and keep the service and its notification alive.
                revive(t);
                tasks.add(t);
            }
        } catch (Exception e) { Diag.w("the saved queue is unreadable; those tasks were not restored", e); }
    }

    private static volatile long lastSave = 0;

    /** For progress ticks: the queue is written at most every two seconds, not on every line the engine prints. */
    public static void saveThrottled() {
        long now = System.currentTimeMillis();
        if (now - lastSave < 2000) return;
        save();
    }

    public static synchronized void save() {
        if (app == null) return;
        lastSave = System.currentTimeMillis();
        JSONArray a = new JSONArray();
        for (int i = 0; i < tasks.size(); i++) a.put(tasks.get(i).toJson());
        Prefs.queue(app, a.toString());
    }

    /**
     * A task that was running when the process died comes back queued, and says why it stopped.
     *
     * Pure on purpose: this is the one decision the queue makes on every launch, and it is the
     * difference between a download that resumes and a row that claims to be downloading for ever.
     */
    public static boolean revive(Task t) {
        if (t == null || t.state != RUNNING) return false;
        t.state = QUEUED;
        t.interrupted = true;
        return true;
    }

    /**
     * Stops a task: the state the queue will show, and the engine process, in that order.
     *
     * This lived in two screens, and the two copies had to stay in step by hand: the queue row and the
     * sheet both set the state and killed the process, and a third caller that set only one of them would
     * leave a row that says stopped while a process is still writing bytes. One place now.
     */
    public static void stop(Task t) {
        if (t == null) return;
        if (t.complete) {
            // The file is written and checked. Record that the stop came too late and leave the work alone.
            t.stopLate = true;
            return;
        }
        t.state = STOPPED;
        t.error = "";
        Engine.stop(t);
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
