package app.ferry;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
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
 * stops when he stops it from the notification.
 */
public class FerryService extends Service {

    private static final String CHANNEL = "ferry-engine";
    private static final int NOTIFICATION_ID = 4201;
    private static final String ACTION_STOP = "app.ferry.STOP_SERVING";
    private static volatile int port = 0;
    private static FerryEngine engine;
    private static volatile FerryService instance;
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
            NotificationChannel ch = new NotificationChannel(CHANNEL, "FERRY transfer engine", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Keeps the transfer engine running while the screen is off");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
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
        Intent stop = new Intent(this, FerryService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stop, flags);
        b.setContentTitle("FERRY")
                .setContentText(text)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentIntent(pi)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .addAction(new Notification.Action.Builder(null, "Stop serving", stopPi).build());
        return b.build();
    }

    private String currentText() {
        if (port <= 0) return "The engine could not start";
        String addr = Address.first(this, port);
        return addr != null ? "Serving " + addr : "Serving on port " + port;
    }

    private void updateNotification() {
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
