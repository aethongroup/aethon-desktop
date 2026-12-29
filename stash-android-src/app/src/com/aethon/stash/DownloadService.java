package com.aethon.stash;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.util.Log;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import java.io.File;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DownloadService extends Service {
    public static final String EXTRA_ID = "id";
    private ExecutorService pool;
    /** Touched from the main thread, the download threads and the network callback. */
    private final List<String> running = new CopyOnWriteArrayList<String>();
    private volatile long lastNotify = 0;
    private final Handler main = new Handler(Looper.getMainLooper());
    private ConnectivityManager cm;
    private ConnectivityManager.NetworkCallback netCb;
    private final Runnable pumpLater = new Runnable() {
        public void run() { pump(); }
    };

    public static void start(Context c, String id) {
        Intent i = new Intent(c, DownloadService.class);
        i.putExtra(EXTRA_ID, id);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    @Override public void onCreate() {
        super.onCreate();
        // A worker per task: how many run at once is decided in pump() from the setting, read each time, so
        // changing "Downloads at once" takes effect without restarting the service.
        pool = Executors.newCachedThreadPool();
        try {
            cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            netCb = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) { netChanged(); }
                @Override public void onLost(Network n) { netChanged(); }
                @Override public void onCapabilitiesChanged(Network n, NetworkCapabilities nc) { netChanged(); }
            };
            if (cm != null) cm.registerDefaultNetworkCallback(netCb);
        } catch (Throwable t) { netCb = null; }
    }

    @Override public void onDestroy() {
        try { if (cm != null && netCb != null) cm.unregisterNetworkCallback(netCb); } catch (Throwable t) { }
        main.removeCallbacks(pumpLater);
        if (pool != null) pool.shutdownNow();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        try { startForeground(7, note()); } catch (Throwable t) { }
        if (intent != null && intent.hasExtra(EXTRA_ID)) {
            String id = intent.getStringExtra(EXTRA_ID);
            Store.Task t = Store.byId(id);
            // Resuming keeps the percentage: the engine continues the partial file where it stopped.
            if (t != null && t.state == Store.STOPPED) { t.state = Store.QUEUED; t.stop = false; t.retryAt = 0; Store.save(); }
        }
        pump();
        return START_STICKY;
    }

    /** The connection changed. If downloads are no longer allowed on it, running ones are set aside, not failed. */
    private void netChanged() {
        try {
            if (!NetPolicy.allowed(this)) {
                for (Store.Task t : Store.tasks) {
                    if (t.state == Store.RUNNING && running.contains(t.id)) {
                        t.state = Store.QUEUED;
                        Engine.stop(t);
                    }
                }
                Store.save();
            }
            pump();
        } catch (Throwable t) { Log.d("STASH", "network change: " + t); }
    }

    private synchronized void pump() {
        int max = QueueOrder.limit(Prefs.parallel(this));
        boolean allowed = NetPolicy.allowed(this);
        long now = System.currentTimeMillis();
        long nextRetry = 0;
        boolean waitingNet = false;
        // The stored list is newest-first so the screen shows what was just asked for. The start order is
        // not that order: QueueOrder puts the oldest ask first and the highest priority ahead of it.
        List<Store.Task> ordered = QueueOrder.order(Store.tasks);
        for (Store.Task t : ordered) {
            if (t.state != Store.QUEUED || running.contains(t.id)) continue;
            if (t.retryAt > now && (nextRetry == 0 || t.retryAt < nextRetry)) nextRetry = t.retryAt;
            if (!allowed) {
                waitingNet = true;
                String w = L10n.t("queue.wait_wifi");
                if (!w.equals(t.line)) t.line = w;
            }
        }
        // Which tasks get a slot is one rule, in QueueOrder.starts(), so the limit can be tested at its
        // boundary instead of only being read here.
        if (allowed) for (final Store.Task t : QueueOrder.starts(ordered, running, max, now)) {
            running.add(t.id);
            t.stop = false;
            t.interrupted = false;
            // A saved percentage only means something if the part file it counted is still on disk.
            t.pct = Resume.startingPercent(new File(t.dir), t.base, t.pct);
            t.state = Store.RUNNING;
            Store.save();
            pool.execute(new Runnable() {
                public void run() { work(t); }
            });
        }
        main.removeCallbacks(pumpLater);
        if (nextRetry > 0) main.postDelayed(pumpLater, Math.max(1000L, nextRetry - now));
        if (running.isEmpty()) {
            boolean alive = false;
            for (Store.Task t : Store.tasks) if (t.state == Store.RUNNING || t.state == Store.QUEUED) alive = true;
            if (!alive) {
                try { stopForeground(true); } catch (Throwable e) { }
                stopSelf();
            } else {
                notifyNote();
            }
        }
        if (waitingNet) notifyNote();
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
                    Store.saveThrottled();
                    long now = System.currentTimeMillis();
                    if (now - lastNotify > 700) { lastNotify = now; notifyNote(); }
                }
            };
            if (t.late) resolveTitle(t);
            if (t.stop) throw new Exception("stopped");
            if (Site.SMULE.equals(t.site)) {
                Smule.Track tr = Smule.read(t.url);
                if (t.base == null || t.base.length() == 0) t.base = NameCleaner.clean(tr.title);
                Smule.download(tr, new File(t.dir), t.base, tick, t);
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
            if (t.stop && !t.complete) throw new Exception("stopped");
            if (t.audio && t.path != null && t.path.length() > 0) {
                File af = new File(t.path);
                Log.d("STASH", "audio check: " + af.getName() + " " + af.length() + " bytes, file says " + Remux.describe(af));
            }
            // A stop that lands between the check above and this line used to turn a stopped task into a
            // finished one, and the queue then reported a file that was never written. Checked again here,
            // after the last thing that can take time, so the only way to reach DONE is to be unstopped at
            // the moment the task is marked done.
            if (t.stop && !t.complete) throw new Exception("stopped");
            t.pct = 100;
            t.attempts = 0;
            t.state = Store.DONE;
        } catch (Throwable e) {
            Log.e("STASH", "task failed", e);
            if (t.stop) {
                // The person (or the connection policy) stopped it, so the engine's exception is that
                // arriving. Whatever state was set when it was stopped stays: stopped, or queued again.
                t.error = "";
            } else {
                String rawWhy = e.getMessage() == null ? e.toString() : e.getMessage();
                String why = ErrorText.pick(rawWhy);
                // WHICH KIND OF FAILURE. "Download failed" sends a person nowhere: a host that refused, bytes
                // that arrived wrong, a file the connection cut short and a network that never answered are
                // four different fixes. The size the source promised and the size on disk are evidence the
                // engine's own words do not carry, so they are read here, where both are known.
                long got = 0;
                try {
                    if (t.path != null && t.path.length() > 0) got = new File(t.path).length();
                } catch (Throwable x) {
                    // Named rather than swallowed: the size on disk is half the evidence the diagnosis is
                    // made of, so a failure to read it means the diagnosis is weaker than it looks - and a
                    // person reading "the file did not arrive" deserves to know the app could not count it.
                    Diag.w("could not measure the file on disk for " + t.id + ", so the diagnosis has only the source's size", x);
                }
                t.diag = Diagnosis.kind(rawWhy, t.total, got, NetPolicy.up(this));
                Log.d("STASH", "task failed: " + t.id + " diag=" + Diagnosis.code(t.diag) + " promised=" + t.total + " got=" + got);
                // What the queue shows is the person's sentence when the engine's failure is one of the two
                // that are about the site and not about the app. RetryPolicy still reads the engine's own
                // words below, because whether a failure is worth retrying is not a question about language.
                // ErrorText.say is that decision in one place, so the test can prove the same words.
                t.error = Diagnosis.message(t.diag, rawWhy, t.total, got);
                if (RetryPolicy.shouldRetry(why, t.attempts, Prefs.autoRetry(this))) {
                    t.attempts++;
                    t.retryAt = System.currentTimeMillis() + RetryPolicy.delayMs(t.attempts - 1);
                    t.state = Store.QUEUED;
                    t.line = L10n.t("queue.retrying", t.attempts, RetryPolicy.MAX_ATTEMPTS);
                } else {
                    t.state = Store.FAILED;
                }
            }
        }
        running.remove(t.id);
        // The queue forgets a finished task once there are sixty of them, so the count of what happened is
        // written here, where the ending is known, and not read back from rows that will be pruned.
        if (t.state == Store.DONE) History.record(this, t, true);
        else if (t.state == Store.FAILED) History.record(this, t, false);
        Store.save();
        notifyNote();
        pump();
    }

    /** A batch link has no title until now: read it, then give the file its name. */
    private void resolveTitle(Store.Task t) {
        String ti = Engine.quickTitle(t.url);
        t.late = false;
        if (ti.length() > 0) {
            t.title = ti;
            String b = NameCleaner.withTag(NameCleaner.clean(ti), t.tag);
            t.base = FormatSheet.uniqueBase(new File(t.dir), b, t.id);
        }
        Store.save();
    }

    private static boolean isMedia(String name) {
        String n = name.toLowerCase(java.util.Locale.ROOT);
        String[] ex = {".mp4", ".mkv", ".webm", ".m4a", ".mp3", ".opus", ".ogg", ".aac", ".flac", ".wav", ".mov", ".3gp"};
        for (int i = 0; i < ex.length; i++) if (n.endsWith(ex[i])) return true;
        return false;
    }

    static File newest(File dir, String base) {
        File[] fs = dir.listFiles();
        if (fs == null) return null;
        File best = null;
        for (int i = 0; i < fs.length; i++) {
            File f = fs[i];
            if (!f.isFile()) continue;
            // "Song." and not "Song": a task called "Song" must not pick up "Song 2.mp3".
            if (!f.getName().startsWith(base + ".")) continue;
            if (!isMedia(f.getName())) continue;
            if (best == null || f.lastModified() > best.lastModified()) best = f;
        }
        return best;
    }

    private Notification note() {
        int active = 0, working = 0;
        float pct = 0;
        for (Store.Task t : Store.tasks) {
            if (t.state == Store.RUNNING || t.state == Store.QUEUED) { active++; pct += t.pct; }
            if (t.state == Store.RUNNING) working++;
        }
        if (active > 0) pct = pct / active;
        String text = L10n.t("dl_active", active);
        if (working == 0 && active > 0) {
            boolean net = !NetPolicy.allowed(this);
            text = net ? L10n.t("queue.wait_wifi") : L10n.t("queue.waiting", active);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "downloads") : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("STASH")
                .setContentText(text)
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
