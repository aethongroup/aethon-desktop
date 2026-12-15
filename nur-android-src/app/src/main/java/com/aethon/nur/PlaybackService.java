package com.aethon.nur;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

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
    // The notification's own button. It is NOT ACTION_STOP: that one is the page telling the service the
    // sound has stopped (NurPlayback.stop()), and it ends the service. The button has to ask the page to
    // pause, the same way the lock screen's pause does; wired to ACTION_STOP it ended the service and
    // left the page playing with nothing holding it.
    private static final String ACTION_REMOTE_PAUSE = "com.aethon.nur.playback.REMOTE_PAUSE";
    // The CPU is held for at most this long without a fresh command from the page (every verse sends one).
    // It only matters if the service is ever orphaned: a wake lock with no timeout is held until the
    // process dies.
    private static final long WAKE_LOCK_MS = 6L * 60 * 60 * 1000;
    private static final String EXTRA_TITLE = "title";
    private static final String EXTRA_ARTIST = "artist";

    private MediaSession session;
    private PowerManager.WakeLock lock;
    private String title = "نور";
    private String artist = "";
    private static volatile boolean running;

    // Headphones pulled out, a Bluetooth speaker gone: Android announces it with a broadcast and expects the
    // player to pause, or the recitation comes out of the phone's own speaker, loud, wherever the person is
    // standing. It is a protected system broadcast, registered only while this service is playing.
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent != null && AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                Log.i(TAG, "audio route lost (headphones or speaker gone); asking the page to pause");
                transport("pause");
            }
        }
    };
    private boolean noisyRegistered;

    // A phone call ringing or connected, or a VoIP call (WhatsApp and the like) taking the audio: the
    // recitation pauses and is NOT resumed on its own - the person presses play when they are done. This
    // watches the audio MODE, which needs no permission and no audio focus. (Focus was the other way to
    // hear of a call, and it is not used: if the WebView asks for focus itself, this service would lose it
    // to the page it is serving and pause the recitation by its own hand.) Android 12 and later only; on
    // earlier versions there is nothing to listen to and playback carries on as it always did.
    private Object callWatch;

    private static final class CallWatch implements AudioManager.OnModeChangedListener {
        private final PlaybackService service;

        CallWatch(PlaybackService service) {
            this.service = service;
        }

        @Override
        public void onModeChanged(int mode) {
            if (mode != AudioManager.MODE_NORMAL) {
                Log.i(TAG, "a call took the audio (mode " + mode + "); asking the page to pause");
                service.transport("pause");
            }
        }
    }

    private void watchCalls() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || callWatch != null) {
            return;
        }
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) {
                return;
            }
            CallWatch w = new CallWatch(this);
            am.addOnModeChangedListener(getMainExecutor(), w);
            callWatch = w;
        } catch (Throwable t) {
            Log.i(TAG, "call watch could not start: " + t);
        }
    }

    private void unwatchCalls() {
        Object w = callWatch;
        callWatch = null;
        if (w == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return;
        }
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.removeOnModeChangedListener((AudioManager.OnModeChangedListener) w);
            }
        } catch (Throwable ignored) {
        }
    }

    private void watchRoute() {
        if (noisyRegistered) {
            return;
        }
        try {
            ContextCompat.registerReceiver(this, noisy,
                    new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                    ContextCompat.RECEIVER_EXPORTED);
            noisyRegistered = true;
        } catch (Throwable t) {
            Log.i(TAG, "route watch could not start: " + t);
        }
    }

    private void unwatchRoute() {
        if (!noisyRegistered) {
            return;
        }
        noisyRegistered = false;
        try {
            unregisterReceiver(noisy);
        } catch (Throwable ignored) {
        }
    }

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
        if (ACTION_REMOTE_PAUSE.equals(action)) {
            if (running) {
                transport("pause");
            } else {
                // A button on a notification nobody is playing under: there is nothing to pause.
                stopSelf();
            }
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
        // Foreground first: a service started with startForegroundService() has five seconds to call
        // startForeground(), and everything below it is work that can fail.
        if (!startInForeground()) {
            return START_NOT_STICKY;
        }
        watchRoute();
        watchCalls();
        if (lock != null) {
            // Not guarded by isHeld(): re-acquiring a non-counted lock restarts its timeout, which is
            // how a long listening session keeps it alive while a forgotten one lets it go.
            lock.acquire(WAKE_LOCK_MS);
        }
        setMetadata();
        Log.i(TAG, "playback session running: " + title);
        return START_NOT_STICKY;
    }

    private boolean startInForeground() {
        try {
            Notification n = build();
            ServiceCompat.startForeground(this, NOTIFICATION_ID, n,
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                            ? android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                            : 0);
            return true;
        } catch (Throwable e) {
            // A service that cannot come to the foreground must not keep holding a wake lock in the
            // background: that is the shape the product decided against. Stop rather than linger.
            Log.i(TAG, "playback could not be held in the foreground: " + e);
            stopSelf();
            return false;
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
                getString(R.string.playback_pause), transportIntent(ACTION_REMOTE_PAUSE)).build();
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        // The status bar draws a small icon from its alpha channel alone, as white. The launcher icon is
        // an opaque disc, so it came out as a plain white circle; the monochrome layer is the mark itself.
        b.setSmallIcon(R.mipmap.ic_launcher_monochrome)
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
        unwatchRoute();
        unwatchCalls();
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
        // The page was kept awake behind the screen only for the sake of this service. With it gone,
        // let the page sleep again instead of running its timers until the person comes back.
        MainActivity h = host;
        if (h != null) {
            h.playbackEnded();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
