package com.aethon.nur;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.ServiceCompat;

/**
 * The one background thing Nur has, and it exists only while audio is playing.
 *
 * The page owns the sound: its audio element streams or plays the packaged recitation, and that is
 * what the person hears. What a page cannot do is hold the process while the screen is locked, so
 * this service does exactly that and nothing else. It starts when the person presses play, it stops
 * when playback stops, when the story ends or when the sleep timer fires, and it posts one
 * notification: the media session's, which on Android 13+ is exempt from POST_NOTIFICATIONS. So the
 * app never asks for the notification permission, and nothing of ours sits in the shade outside
 * playback.
 *
 * Why the type matters: Android 14+ refuses a foreground service that declares no type, and
 * mediaPlayback is the type whose runtime prerequisites are none - no location, no microphone.
 * FOREGROUND_SERVICE_MEDIA_PLAYBACK is declared beside FOREGROUND_SERVICE and WAKE_LOCK. The wake
 * lock is partial: it keeps the CPU awake for audio, not the screen.
 *
 * The notification's buttons go back into the page through MainActivity.pageTransport(), because the
 * page is the player. If the activity is gone the session stays and the buttons do nothing, which is
 * the honest state: a stop button that kills a session nobody is listening to is worse than an inert
 * one.
 */
public class PlaybackService extends Service {

    private static final String TAG = "NurPlayback";
    private static final String CHANNEL = "playback";
    private static final int NOTIFICATION_ID = 0x4e55;
    private static final String ACTION_START = "com.aethon.nur.playback.START";
    private static final String ACTION_UPDATE = "com.aethon.nur.playback.UPDATE";
    private static final String ACTION_STOP = "com.aethon.nur.playback.STOP";
    private static final String EXTRA_TITLE = "title";
    private static final String EXTRA_ARTIST = "artist";

    private MediaSession session;
    private PowerManager.WakeLock lock;
    private String title = "نور";
    private String artist = "";
    private static volatile boolean running;

    /** Set by MainActivity while it is alive, cleared when it is destroyed. */
    static volatile MainActivity host;

    /** Whether sound is being held right now. Read by MainActivity to decide about web.onPause(). */
    static boolean isRunning() {
        return running;
    }

    static void start(Context c, String t, String a) {
        Intent i = new Intent(c, PlaybackService.class);
        i.setAction(ACTION_START);
        i.putExtra(EXTRA_TITLE, t == null ? "" : t);
        i.putExtra(EXTRA_ARTIST, a == null ? "" : a);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                c.startForegroundService(i);
            } else {
                c.startService(i);
            }
        } catch (Throwable e) {
            Log.i(TAG, "playback service could not be started: " + e);
        }
    }

    static void update(Context c, String t, String a) {
        if (!running) {
            return;
        }
        Intent i = new Intent(c, PlaybackService.class);
        i.setAction(ACTION_UPDATE);
        i.putExtra(EXTRA_TITLE, t == null ? "" : t);
        i.putExtra(EXTRA_ARTIST, a == null ? "" : a);
        try {
            c.startService(i);
        } catch (Throwable e) {
            Log.i(TAG, "playback service could not be updated: " + e);
        }
    }

    static void stop(Context c) {
        Intent i = new Intent(c, PlaybackService.class);
        i.setAction(ACTION_STOP);
        try {
            c.startService(i);
        } catch (Throwable e) {
            Log.i(TAG, "playback service could not be told to stop: " + e);
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        session = new MediaSession(this, "NurPlayback");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS
                | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                transport("play");
            }

            @Override
            public void onPause() {
                transport("pause");
            }

            @Override
            public void onStop() {
                transport("stop");
            }
        });
        session.setActive(true);
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nur:playback");
            lock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (intent != null) {
            String t = intent.getStringExtra(EXTRA_TITLE);
            String a = intent.getStringExtra(EXTRA_ARTIST);
            if (t != null && t.length() > 0) {
                title = t;
            }
            if (a != null) {
                artist = a;
            }
        }
        running = true;
        if (lock != null && !lock.isHeld()) {
            lock.acquire();
        }
        setMetadata();
        startInForeground();
        Log.i(TAG, "playback session running: " + title);
        return START_NOT_STICKY;
    }

    private void startInForeground() {
        Notification n = build();
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, n,
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                            ? android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                            : 0);
        } catch (Throwable e) {
            // A service that cannot come to the foreground must not keep holding a wake lock in the
            // background: that is the shape the product decided against. Stop rather than linger.
            Log.i(TAG, "playback could not be held in the foreground: " + e);
            stopSelf();
        }
    }

    private void setMetadata() {
        if (session == null) {
            return;
        }
        MediaMetadata m = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .build();
        session.setMetadata(m);
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                        | PlaybackState.ACTION_STOP)
                .setState(PlaybackState.STATE_PLAYING, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
                .build());
    }

    private Notification build() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null
                && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL,
                    getString(R.string.app_name), NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Action pause = new Notification.Action.Builder(
                android.R.drawable.ic_media_pause,
                getString(R.string.app_name), transportIntent(ACTION_STOP)).build();
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        b.setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(artist)
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(pause);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            b.setStyle(new Notification.MediaStyle()
                    .setMediaSession(session.getSessionToken())
                    .setShowActionsInCompactView(0));
        }
        return b.build();
    }

    private PendingIntent transportIntent(String action) {
        Intent i = new Intent(this, PlaybackService.class).setAction(action);
        return PendingIntent.getService(this, action.hashCode(), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void transport(String cmd) {
        MainActivity h = host;
        if (h != null) {
            h.pageTransport(cmd);
        } else {
            Log.i(TAG, "transport " + cmd + " with no page to carry it out");
        }
        if ("stop".equals(cmd)) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        running = false;
        try {
            if (lock != null && lock.isHeld()) {
                lock.release();
            }
        } catch (Throwable ignored) {
        }
        if (session != null) {
            session.setActive(false);
            session.release();
            session = null;
        }
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        Log.i(TAG, "playback session stopped");
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
