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
    private static volatile int port = 0;
    private static FerryEngine engine;

    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    public static int getPort() { return port; }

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
        b.setContentTitle("FERRY")
                .setContentText(text)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentIntent(pi)
                .setOngoing(true)
                .setOnlyAlertOnce(true);
        return b.build();
    }

    private void updateNotification() {
        String text = "Serving on port " + port;
        String addr = Address.first(this, port);
        if (port <= 0) text = "The engine could not start";
        else if (addr != null) text = "Open " + addr;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.notify(NOTIFICATION_ID, buildNotification(text));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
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
