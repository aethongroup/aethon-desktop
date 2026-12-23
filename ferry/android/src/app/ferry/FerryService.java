package app.ferry;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.Manifest;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.FileObserver;
import android.os.IBinder;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import android.database.Cursor;

import java.io.File;
import java.io.IOException;

/**
 * The engine's home.
 *
 * This is a foreground service with a persistent notification because that is the only way an
 * Android app keeps a socket open and keeps writing to disk while the screen is off: an activity
 * is stopped the moment he switches away, and a plain background service is killed within a
 * minute on a modern Android. The notification is also the product's address display - it says
 * the address, so he can read it from the shade without opening anything.
 *
 * The wake lock is PARTIAL (CPU stays awake, screen does not) and the Wi-Fi lock keeps the radio
 * from going to sleep between chunks. Both are held only while the service runs, and the service
 * stops when he stops it from the page - the notification carries no button of its own, because a
 * notification with controls in it is a notification asking to be looked at.
 */
public class FerryService extends Service {

    /* The quietest notification Android allows for a foreground service, and a new channel id to
     * get it: a channel's importance is the user's once it exists, so re-creating "ferry-engine" at
     * a lower importance would leave every phone that already has it at LOW and this change would be
     * invisible on exactly the phones it is for. The old channel is deleted below. */
    private static final String CHANNEL = "ferry-quiet";
    private static final String CHANNEL_OLD = "ferry-engine";
    /* The arrival notification is the one thing here a person can switch off. Serving keeps its own
     * notification whatever they choose, because a foreground service without one is not a server. */
    private static final String CHANNEL_ARRIVALS = "ferry-arrivals";
    private static final int ARRIVAL_ID = 4202;
    private static final String PREFS = "ferry";
    private static final String PREF_ARRIVALS = "notifyArrivals";
    private static final int NOTIFICATION_ID = 4201;
    private static final String ACTION_STOP = "app.ferry.STOP_SERVING";
    private static volatile int port = 0;
    private static FerryEngine engine;
    private static volatile FerryService instance;

    /* the update row asks before it offers anything: an installer screen never replaces a transfer
       that is still moving */
    static int inFlightNow() {
        FerryEngine e = engine;
        return e == null ? 0 : e.inFlight();
    }
    private FileObserver inboxWatch;
    /* Android 12 and later refuse startForeground from the background. The first refusal is
     * remembered: from then on the service stays foreground for the life of the process, so the
     * worst case is the boring one - a notification that says FERRY is a server, which it is. */
    private static volatile boolean promoteRefused = false;
    private static volatile boolean onScreen = false;

    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    public static int getPort() { return port; }

    /** The page is on screen, or it has just left it. */
    public static void setOnScreen(boolean visible) {
        onScreen = visible;
        FerryService s = instance;
        if (s != null) s.applyVisibility();
    }

    /** Stop serving the way a person means it: take nothing new, finish what is running, then go. */
    public static void stopServing() {
        FerryService s = instance;
        if (s != null) s.drainAndStop();
        else port = 0;
    }

    private void applyVisibility() {
        try {
            if (onScreen) {
                // the app is right there: a notification for a screen you are looking at is noise
                if (!promoteRefused) {
                    if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
                    else stopForeground(true);
                }
            } else {
                startForeground(NOTIFICATION_ID, buildNotification(currentText()));
            }
        } catch (Throwable t) {
            // ForegroundServiceStartNotAllowedException on 12+, or an OEM's own refusal. Keep the
            // notification up from here on rather than crash or silently stop being a server.
            promoteRefused = true;
            android.util.Log.w("FERRY", "could not promote from the background, staying foreground: " + t);
            try { startForeground(NOTIFICATION_ID, buildNotification(currentText())); } catch (Throwable t2) {
                android.util.Log.e("FERRY", "still could not start foreground: " + t2, t2);
            }
        }
    }

    private void drainAndStop() {
        try {
            android.util.Log.i("FERRY", "stop requested with " + (engine == null ? 0 : engine.inFlight()) + " in flight");
            if (engine != null) engine.drain(30000);
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "drain failed: " + t, t);
        }
        try { if (wake != null && wake.isHeld()) wake.release(); } catch (Throwable t) {}
        try { if (wifi != null && wifi.isHeld()) wifi.release(); } catch (Throwable t) {}
        port = 0;
        try { stopForeground(true); } catch (Throwable t) {}
        // stopForeground removes it, and this is the second half of the same promise: after the
        // server stops there is nothing of it left in the shade to tap, on any Android version.
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIFICATION_ID);
        } catch (Throwable t) {}
        try { stopSelf(); } catch (Throwable t) {}
    }

    public static File dataDir(Context c) { return new File(c.getFilesDir(), "ferry"); }

    public static String version(Context c) {
        try {
            java.io.InputStream in = c.getAssets().open("VERSION");
            byte[] b = new byte[(int) in.available()];
            in.read(b);
            in.close();
            return new String(b, "UTF-8").trim();
        } catch (IOException e) { return "v0"; }
    }

    public static String nameOf(Context c, Uri uri) {
        String name = null;
        if (uri.getScheme() != null && uri.getScheme().equals("content")) {
            Cursor cur = c.getContentResolver().query(uri, null, null, null, null);
            if (cur != null) {
                int idx = cur.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (cur.moveToFirst() && idx >= 0) name = cur.getString(idx);
                cur.close();
            }
        }
        if (name == null) name = uri.getLastPathSegment();
        String safe = FerryEngine.safeName(name);
        return safe == null ? "file" : safe;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        // Nothing in here is allowed to throw: a crash in a service's onCreate kills the process,
        // and the visible symptom is an app that installs and then never opens. Every step is
        // logged, and every step that can fail is caught.
        try {
            createChannel();
            startForeground(NOTIFICATION_ID, buildNotification("Starting the engine"));
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "startForeground failed: " + t, t);
            // a service that cannot go foreground can still run the engine for this process
        }

        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ferry:transfer");
            wake.setReferenceCounted(false);
            wake.acquire();
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "wake lock failed: " + t, t);
        }
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "ferry:hotspot");
                wifi.setReferenceCounted(false);
                wifi.acquire();
            }
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "wifi lock failed: " + t, t);
        }

        File data = dataDir(this);
        File page = new File(data, "page");
        // The page ships inside the APK; it is unpacked once so the engine can serve it with the
        // same code path the desktop engine uses.
        try {
            AssetUnpack.unpack(this, "www", page);
            android.util.Log.i("FERRY", "assets unpacked to " + page.getAbsolutePath());
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "asset unpack failed: " + t, t);
        }

        try {
            engine = new FerryEngine(data, page, version(this), deviceName(), 8080, new FerryEngine.Log() {
                public void line(String s) { android.util.Log.i("FERRY", s); }
            });
            engine.start();
            port = engine.getPort();
            android.util.Log.i("FERRY", "engine listening on " + port);
            updateNotification();
            settleVisibility();
        } catch (Throwable e) {
            android.util.Log.e("FERRY", "port 8080 unavailable: " + e, e);
            // 8080 taken: try the next few ports rather than failing to start
            for (int p = 8081; p < 8090 && port == 0; p++) {
                try {
                    engine = new FerryEngine(data, page, version(this), deviceName(), p, new FerryEngine.Log() {
                        public void line(String s) { android.util.Log.i("FERRY", s); }
                    });
                    engine.start();
                    port = engine.getPort();
                    android.util.Log.i("FERRY", "engine listening on " + port);
                    updateNotification();
                } catch (Throwable e2) { android.util.Log.e("FERRY", "port " + p + " unavailable: " + e2, e2); }
            }
        }
    }

    /** onCreate runs after the activity asked for the service, so the answer may already be known. */
    private void settleVisibility() {
        if (onScreen) applyVisibility();
    }

    private String deviceName() {
        String n = Build.MODEL == null ? "Android" : Build.MODEL;
        return n.length() > 40 ? n.substring(0, 40) : n;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(CHANNEL, "FERRY is serving", NotificationManager.IMPORTANCE_MIN);
            ch.setDescription("The minimum Android allows while FERRY is serving a transfer");
            // IMPORTANCE_MIN already means no sound and no heads-up; these say so explicitly, so a
            // reader does not have to know what MIN implies to be sure nothing will buzz.
            ch.setShowBadge(false);
            ch.enableLights(false);
            ch.enableVibration(false);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
            try { nm.deleteNotificationChannel(CHANNEL_OLD); } catch (Throwable t) {}
            NotificationChannel arr = new NotificationChannel(CHANNEL_ARRIVALS, "Files arriving", NotificationManager.IMPORTANCE_DEFAULT);
            arr.setDescription("Tells you a file landed while you were looking at something else");
            nm.createNotificationChannel(arr);
        }
    }

    /* His rule: no background notification. The arrival notice is off unless a person turns it on
     * themselves - the default is the answer he gave, and the preference is the way back if he ever
     * wants it. The foreground-service notification is not this switch: Android stops the engine
     * without one, so it stays, at the lowest importance the system allows. */
    static boolean arrivalsWanted(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(PREF_ARRIVALS, false);
    }

    static void setArrivalsWanted(Context c, boolean on) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(PREF_ARRIVALS, on).apply();
    }

    private boolean canPost() {
        if (Build.VERSION.SDK_INT >= 33) {
            return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    /* The engine has no arrival callback, so the inbox directory is the record: a file closed there
     * is a file that arrived. Watching it is the smallest honest hook - it does not guess from log
     * lines, and it costs nothing while nothing is arriving. */
    private void watchInbox() {
        if (engine == null || inboxWatch != null) return;
        File inbox = engine.getInboxDir();
        if (inbox == null) return;
        try {
            inboxWatch = new FileObserver(inbox.getAbsolutePath(), FileObserver.CLOSE_WRITE) {
                @Override public void onEvent(int event, String path) {
                    if (path != null && !path.startsWith(".")) postArrival(path);
                }
            };
            inboxWatch.startWatching();
        } catch (Throwable t) {
            android.util.Log.w("FERRY", "inbox watch failed: " + t);
        }
    }

    private void postArrival(String name) {
        if (!arrivalsWanted(this) || !canPost()) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), flags);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(this, CHANNEL_ARRIVALS)
                    : new Notification.Builder(this);
            b.setContentTitle("FERRY").setContentText("Arrived: " + name)
                    .setSmallIcon(R.drawable.ic_notify).setContentIntent(pi).setAutoCancel(true);
            nm.notify(ARRIVAL_ID, b.build());
        } catch (Throwable t) {
            android.util.Log.w("FERRY", "arrival notification failed: " + t);
        }
    }

    private Notification buildNotification(String text) {
        Intent open = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        // The smallest legal foreground-service notification: a title, one line, the icon Android
        // requires and nothing else. No action, no progress, not ongoing - a notification that
        // cannot be dismissed is a notification that demands attention, which is the thing he asked
        // not to have. Stopping lives in the page, where the person already is when they want it.
        b.setContentTitle("FERRY")
                .setContentText(text)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentIntent(pi)
                .setShowWhen(false)
                .setOnlyAlertOnce(true)
                .setDefaults(0)
                .setSound(null)
                .setVibrate(null)
                .setPriority(Notification.PRIORITY_MIN);
        return b.build();
    }

    /* One line, and the shortest one that is still worth reading: the address the other phone types.
     * "Serving" in front of it is a word that tells the reader nothing the notification being there
     * does not already tell them. */
    private String currentText() {
        if (port <= 0) return "Not serving";
        String addr = Address.first(this, port);
        return addr != null ? addr : "port " + port;
    }

    private void updateNotification() {
        watchInbox();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        nm.notify(NOTIFICATION_ID, buildNotification(currentText()));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            drainAndStop();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIFICATION_ID);
        } catch (Throwable t) {}
        if (engine != null) engine.stop();
        engine = null;
        port = 0;
        if (wake != null && wake.isHeld()) wake.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
