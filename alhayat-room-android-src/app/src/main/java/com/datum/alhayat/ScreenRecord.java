package com.datum.alhayat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.MediaRecorder;
import android.media.MediaScannerConnection;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.IBinder;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.WindowManager;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/* SCREEN RECORDING, THE WAY ANDROID REQUIRES IT, AND WHERE HE CAN FIND IT AFTERWARDS.

   Android's WebView implements no getDisplayMedia, so the room's share button could only ever fail there:
   the page called it, the call threw, and the panel said the device could not share. This is the feature
   under that button instead - Android's own MediaProjection into an MP4.

   A foreground service with a notification that stays up for the whole capture, and the system's own
   consent dialog every single time: the consent is never remembered, not by this app and not by the
   system, so nothing here promises otherwise.

   THE FILE GOES WHERE HE CAN REACH IT. A recording in the app's private cache is the same as no
   recording, so on Android 10 and newer it is a MediaStore row under Movies/Al-Hayat, which the gallery
   and every file picker see, and on older versions a file in the public Movies/Al-Hayat folder, scanned
   into the media store. The room takes it afterwards through the composer's own attach button, which is
   the picker this shell now answers. */
public class ScreenRecord extends Service {
    public static final String CHANNEL = "capture";
    public static final int NOTICE_ID = 4711;
    public static final String ACTION_STOP = "com.datum.alhayat.STOP_RECORD";

    /* one at a time: a second start stops the first, so two services can never hold two projections */
    private static boolean live = false;
    static boolean running() { return live; }

    private MediaProjection projection;
    private MediaRecorder recorder;
    private VirtualDisplay display;
    private Uri outUri;
    private File outFile;
    private ParcelFileDescriptor outFd;
    private String name = "";

    @Override public void onCreate() {
        super.onCreate();
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "الحياة",
                        NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
        } catch (Exception e) {
            Log.w("AlHayat", "record channel: " + e);
        }
    }

    private Notification notice() {
        Intent stop = new Intent(this, ScreenRecord.class);
        stop.setAction(ACTION_STOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getService(this, 1, stop, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        return b.setContentTitle("الحياة بتسجّل شاشتك")
                .setContentText("دوس تقفّل التسجيل، والفيديو هيتحفظ في فيلم/الحياة")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setOngoing(true)
                .setContentIntent(pi)
                .addAction(new Notification.Action.Builder(null, "وقّف", pi).build())
                .build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) { finish(); return START_NOT_STICKY; }
        if (live) { finish(); }
        try {
            Notification n = notice();
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTICE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
            } else {
                startForeground(NOTICE_ID, n);
            }
        } catch (Exception e) {
            Log.w("AlHayat", "record foreground: " + e);
        }
        if (intent == null) { finish(); return START_NOT_STICKY; }
        int resultCode = intent.getIntExtra("code", 0);
        Intent data = intent.getParcelableExtra("data");
        try {
            start(resultCode, data);
        } catch (Exception e) {
            Log.w("AlHayat", "record start: " + e);
            finish();
        }
        return START_NOT_STICKY;
    }

    private void start(int resultCode, Intent data) throws Exception {
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        DisplayMetrics m = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(m);
        int w = m.widthPixels & ~1;      /* even sizes only: some encoders refuse an odd width */
        int h = m.heightPixels & ~1;
        int dpi = m.densityDpi;

        recorder = new MediaRecorder();
        recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
        recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
        recorder.setVideoSize(w, h);
        recorder.setVideoFrameRate(30);
        recorder.setVideoEncodingBitRate(6_000_000);
        prepareOutput();
        recorder.prepare();

        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        projection = mpm.getMediaProjection(resultCode, data);
        if (projection == null) throw new IllegalStateException("no projection");
        display = projection.createVirtualDisplay("alhayat", w, h, dpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, recorder.getSurface(), null, null);
        recorder.start();
        live = true;
    }

    private void prepareOutput() throws Exception {
        name = "alhayat-screen-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date()) + ".mp4";
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
            v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Al-Hayat");
            v.put(MediaStore.Video.Media.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new IllegalStateException("no MediaStore row");
            outUri = uri;
            outFd = getContentResolver().openFileDescriptor(uri, "w");
            if (outFd == null) throw new IllegalStateException("no descriptor");
            recorder.setOutputFile(outFd.getFileDescriptor());
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "Al-Hayat");
            if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("no folder");
            outFile = new File(dir, name);
            recorder.setOutputFile(outFile.getAbsolutePath());
        }
    }

    private long sizeOf(Uri uri) {
        try {
            ParcelFileDescriptor p = getContentResolver().openFileDescriptor(uri, "r");
            if (p == null) return 0;
            long n = p.getStatSize();
            p.close();
            return n < 0 ? 0 : n;
        } catch (Exception e) { return 0; }
    }

    private void finish() {
        String where = "";
        long bytes = 0;
        try {
            if (recorder != null) {
                try { recorder.stop(); } catch (Exception ignored) { /* stopped before a single frame */ }
                try { recorder.reset(); } catch (Exception ignored) { }
                try { recorder.release(); } catch (Exception ignored) { }
                recorder = null;
            }
            if (display != null) { try { display.release(); } catch (Exception ignored) { } display = null; }
            if (projection != null) { try { projection.stop(); } catch (Exception ignored) { } projection = null; }
            if (outFd != null) { try { outFd.close(); } catch (Exception ignored) { } outFd = null; }
            if (outUri != null) {
                ContentValues done = new ContentValues();
                done.put(MediaStore.Video.Media.IS_PENDING, 0);
                try { getContentResolver().update(outUri, done, null, null); } catch (Exception ignored) { }
                where = outUri.toString();
                bytes = sizeOf(outUri);
            } else if (outFile != null && outFile.exists()) {
                bytes = outFile.length();
                where = outFile.getAbsolutePath();
                try {
                    MediaScannerConnection.scanFile(this, new String[]{ outFile.getAbsolutePath() },
                            new String[]{ "video/mp4" }, null);
                } catch (Exception ignored) { }
            }
        } finally {
            live = false;
            /* where it went, kept for the share button: a recording he cannot hand to anyone is a recording
               he does not have */
            try {
                getSharedPreferences("alhayat.perms", MODE_PRIVATE).edit().putString("lastRecord", where).apply();
            } catch (Exception ignored) { }
            MainActivity.screenRecord(bytes > 0 ? "saved" : "failed", where, bytes);
            try {
                if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
                else stopForeground(true);
            } catch (Exception ignored) { }
            stopSelf();
        }
    }

    @Override public void onDestroy() {
        live = false;
        if (recorder != null) {
            try { recorder.stop(); } catch (Exception ignored) { }
            try { recorder.release(); } catch (Exception ignored) { }
            recorder = null;
        }
        if (display != null) { try { display.release(); } catch (Exception ignored) { } display = null; }
        if (projection != null) { try { projection.stop(); } catch (Exception ignored) { } projection = null; }
        if (outFd != null) { try { outFd.close(); } catch (Exception ignored) { } outFd = null; }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
