package com.aethon.stash;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.util.Log;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DownloadService extends Service {
    public static final String EXTRA_ID = "id";
    private ExecutorService pool;
    private final List<String> running = new ArrayList<String>();
    private long lastNotify = 0;

    public static void start(Context c, String id) {
        Intent i = new Intent(c, DownloadService.class);
        i.putExtra(EXTRA_ID, id);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    @Override public void onCreate() {
        super.onCreate();
        pool = Executors.newFixedThreadPool(Math.max(1, Math.min(4, Prefs.parallel(this))));
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        try { startForeground(7, note()); } catch (Throwable t) { }
        if (intent != null && intent.hasExtra(EXTRA_ID)) {
            String id = intent.getStringExtra(EXTRA_ID);
            Store.Task t = Store.byId(id);
            if (t != null && t.state == Store.STOPPED) { t.state = Store.QUEUED; t.pct = 0; Store.save(); }
        }
        pump();
        return START_STICKY;
    }

    private void pump() {
        int max = Math.max(1, Math.min(4, Prefs.parallel(this)));
        for (int i = 0; i < Store.tasks.size(); i++) {
            if (running.size() >= max) break;
            final Store.Task t = Store.tasks.get(i);
            if (t.state != Store.QUEUED || running.contains(t.id)) continue;
            running.add(t.id);
            t.state = Store.RUNNING;
            Store.save();
            pool.execute(new Runnable() {
                public void run() { work(t); }
            });
        }
        if (running.isEmpty()) {
            boolean waiting = false;
            for (int i = 0; i < Store.tasks.size(); i++) if (Store.tasks.get(i).state == Store.RUNNING) waiting = true;
            if (!waiting) {
                try { stopForeground(true); } catch (Throwable e) { }
                stopSelf();
            }
        }
    }

    private void work(final Store.Task t) {
        try {
            Engine.init(this);
            if (!Engine.ready()) throw new Exception(L10n.t("err_engine") + " " + Engine.error());
            Engine.Tick tick = new Engine.Tick() {
                public void onTick(float pct, long eta, String line) {
                    if (line != null && line.length() > 0) {
                        t.line = line;
                        String ph = Progress.phase(line);
                        if (ph.length() > 0) t.phase = ph;
                    }
                    // The engine's own number decides. The library's callback is a convenience and
                    // reports nothing for some sources; the line still carries the figure, and a
                    // bar that never moves while the work is real is the defect this replaces.
                    float fromLine = Progress.percent(line);
                    if (pct >= 0) t.pct = pct;
                    else if (fromLine >= 0) t.pct = fromLine;
                    else if ("converting".equals(t.phase) && t.pct < 99f) t.pct = 99f;
                    t.touched = System.currentTimeMillis();
                    long tot = Progress.totalBytes(line);
                    if (tot > 0) t.total = tot;
                    String dest = Progress.destination(line);
                    if (dest != null) t.path = dest;
                    Store.save();
                    long now = System.currentTimeMillis();
                    if (now - lastNotify > 700) { lastNotify = now; notifyNote(); }
                }
            };
            if (Site.SMULE.equals(t.site)) {
                Smule.Track tr = Smule.read(t.url);
                if (t.base == null || t.base.length() == 0) t.base = NameCleaner.clean(tr.title);
                Smule.download(tr, new File(t.dir), t.base, tick);
                t.path = new File(t.dir, t.base + "." + tr.ext).getAbsolutePath();
            } else if (t.merge && !Engine.ffmpegAvailable()) {
                File joined = Engine.fetchMerged(this, t, tick);
                t.path = joined.getAbsolutePath();
            } else {
                Engine.download(this, t, tick);
                if (t.path == null || t.path.length() == 0 || !new File(t.path).exists()) {
                    File found = newest(new File(t.dir), t.base);
                    if (found != null) t.path = found.getAbsolutePath();
                }
            }
            if (t.audio && t.path != null && t.path.length() > 0) {
                File af = new File(t.path);
                Log.d("STASH", "audio check: " + af.getName() + " " + af.length() + " bytes, file says " + Remux.describe(af));
            }
            t.pct = 100;
            t.state = Store.DONE;
        } catch (Throwable e) {
            Log.e("STASH", "task failed", e);
            if (t.state == Store.STOPPED) {
                // The person cancelled it, so the engine's exception is the cancellation arriving.
                t.error = "";
            } else {
                t.state = Store.FAILED;
                t.error = e.getMessage() == null ? e.toString() : e.getMessage();
            }
        }
        running.remove(t.id);
        Store.save();
        notifyNote();
        pump();
    }

    static File newest(File dir, String base) {
        File[] fs = dir.listFiles();
        if (fs == null) return null;
        File best = null;
        for (int i = 0; i < fs.length; i++) {
            File f = fs[i];
            if (!f.isFile()) continue;
            if (!f.getName().startsWith(base)) continue;
            if (best == null || f.lastModified() > best.lastModified()) best = f;
        }
        return best;
    }

    private Notification note() {
        int active = 0;
        float pct = 0;
        for (int i = 0; i < Store.tasks.size(); i++) {
            Store.Task t = Store.tasks.get(i);
            if (t.state == Store.RUNNING || t.state == Store.QUEUED) { active++; pct += t.pct; }
        }
        if (active > 0) pct = pct / active;
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "downloads") : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("STASH")
                .setContentText(L10n.t("dl_active", active))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setProgress(100, (int) pct, active == 0);
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        b.setContentIntent(pi);
        return b.build();
    }

    private void notifyNote() {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(7, note());
        } catch (Throwable t) { }
    }
}
