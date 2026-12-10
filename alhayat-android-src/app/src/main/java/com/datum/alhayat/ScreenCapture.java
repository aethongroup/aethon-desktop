package com.datum.alhayat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.IBinder;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import java.io.File;

/* Screen recording, the way Android requires it: a foreground service with a notification that
   is visible the whole time the screen is being captured, and the system's own consent dialog
   every single time capture starts. The consent is not remembered, not by us and not by the
   system, so the app never promises otherwise.

   The recording is written to the app's own cache as an mp4. When it stops, the page is told
   where it is and how big it is. */
public class ScreenCapture extends Service {
    public static final String CHANNEL = "capture";
    public static final int NOTICE_ID = 4711;
    private static final String ACTION_STOP = "com.datum.alhayat.STOP_CAPTURE";

    private MediaProjection projection;
    private MediaRecorder recorder;
    private VirtualDisplay display;
    private File out;
    private String title = "الحياة بتسجّل شاشتك";
    private String body = "دوس تقفّل التسجيل";
    private String stopText = "وقّف";

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL,
                    "capture", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    private Notification notice() {
        Intent stop = new Intent(this, ScreenCapture.class);
        stop.setAction(ACTION_STOP);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent pi = PendingIntent.getService(this, 1, stop, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        return b.setContentTitle(title)
                .setContentText(body)
                .setSmallIcon(R.mipmap.ic_launcher_monochrome)
                .setOngoing(true)
                .setContentIntent(pi)
                .addAction(new Notification.Action.Builder(null, stopText, pi).build())
                .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) { finish(); return START_NOT_STICKY; }

        if (intent != null) {
            String t = intent.getStringExtra("title"); if (t != null && !t.isEmpty()) title = t;
            String b2 = intent.getStringExtra("body"); if (b2 != null && !b2.isEmpty()) body = b2;
            String st = intent.getStringExtra("stop"); if (st != null && !st.isEmpty()) stopText = st;
        }
        Notification n = notice();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTICE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTICE_ID, n);
        }
        if (intent == null) { finish(); return START_NOT_STICKY; }

        int resultCode = intent.getIntExtra("code", 0);
        Intent data = intent.getParcelableExtra("data");
        try {
            start(resultCode, data);
        } catch (Exception e) {
            MainActivity.screenStopped("", 0, "could not start: " + e.getMessage());
            finish();
        }
        return START_NOT_STICKY;
    }

    private void start(int resultCode, Intent data) throws Exception {
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        DisplayMetrics m = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(m);
        int w = m.widthPixels & ~1;      /* even numbers only: some encoders refuse odd sizes */
        int h = m.heightPixels & ~1;
        int dpi = m.densityDpi;

        out = new File(getCacheDir(), "screen-" + System.currentTimeMillis() + ".mp4");
        recorder = new MediaRecorder();
        recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
        recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
        recorder.setVideoSize(w, h);
        recorder.setVideoFrameRate(30);
        recorder.setVideoEncodingBitRate(4_000_000);
        recorder.setOutputFile(out.getAbsolutePath());
        recorder.prepare();

        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        projection = mpm.getMediaProjection(resultCode, data);
        if (projection == null) throw new IllegalStateException("no projection");
        display = projection.createVirtualDisplay("alhayat", w, h, dpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, recorder.getSurface(), null, null);
        recorder.start();
        MainActivity.screenStarted(out.getName());
    }

    private void finish() {
        long bytes = 0;
        String path = "";
        try {
            if (recorder != null) {
                try { recorder.stop(); } catch (Exception ignored) { /* stop before any frame */ }
                recorder.reset();
                recorder.release();
                recorder = null;
            }
            if (display != null) { display.release(); display = null; }
            if (projection != null) { projection.stop(); projection = null; }
            if (out != null && out.exists()) { bytes = out.length(); path = out.getAbsolutePath(); }
        } finally {
            MainActivity.screenStopped(path, bytes, null);
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        if (recorder != null) {
            try { recorder.stop(); } catch (Exception ignored) {}
            try { recorder.release(); } catch (Exception ignored) {}
            recorder = null;
        }
        if (display != null) { display.release(); display = null; }
        if (projection != null) { projection.stop(); projection = null; }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
