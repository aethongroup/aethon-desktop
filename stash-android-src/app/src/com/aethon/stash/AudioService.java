package com.aethon.stash;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import java.io.File;

/**
 * Plays one downloaded audio file in the background, with the controls in the notification and on the lock screen.
 * The player screen only shows and steers what this service is already doing, so closing the screen does not stop the music.
 */
public class AudioService extends Service {
    static final String ACTION_PLAY = "com.aethon.stash.PLAY";
    static final String ACTION_TOGGLE = "com.aethon.stash.TOGGLE";
    static final String ACTION_STOP = "com.aethon.stash.STOP";
    static final String EXTRA_PATH = "path";
    private static final int NOTE_ID = 9;

    private static volatile AudioService live;

    private MediaPlayer mp;
    private MediaSession session;
    private AudioManager am;
    private AudioFocusRequest focus;
    private String path = "";
    private String title = "";
    private boolean prepared = false;
    private boolean resumeAfterLoss = false;
    private boolean noisyOn = false;

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (i != null && AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) pause();
        }
    };

    private final AudioManager.OnAudioFocusChangeListener focusListener = new AudioManager.OnAudioFocusChangeListener() {
        public void onAudioFocusChange(int change) {
            if (change == AudioManager.AUDIOFOCUS_LOSS) {
                resumeAfterLoss = false;
                pause();
            } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                resumeAfterLoss = isPlaying();
                pause();
            } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                if (mp != null && prepared) mp.setVolume(0.25f, 0.25f);
            } else if (change == AudioManager.AUDIOFOCUS_GAIN) {
                if (mp != null && prepared) mp.setVolume(1f, 1f);
                if (resumeAfterLoss) { resumeAfterLoss = false; resume(); }
            }
        }
    };

    /** Starts this file, or leaves it alone when it is the one already loaded. */
    public static void play(Context c, File f) {
        AudioService s = live;
        if (s != null && s.mp != null && f.getAbsolutePath().equals(s.path)) return;
        Intent i = new Intent(c, AudioService.class);
        i.setAction(ACTION_PLAY);
        i.putExtra(EXTRA_PATH, f.getAbsolutePath());
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    public static AudioService get() { return live; }

    public static String currentPath() {
        AudioService s = live;
        return s == null ? "" : s.path;
    }

    public boolean isPlaying() {
        try { return mp != null && prepared && mp.isPlaying(); } catch (Throwable t) { return false; }
    }

    public int position() {
        try { return mp != null && prepared ? mp.getCurrentPosition() : 0; } catch (Throwable t) { return 0; }
    }

    public int duration() {
        try { return mp != null && prepared ? mp.getDuration() : 0; } catch (Throwable t) { return 0; }
    }

    public void seekTo(int ms) {
        try { if (mp != null && prepared) mp.seekTo(ms); } catch (Throwable t) { }
        updateState();
    }

    public void toggle() {
        if (isPlaying()) pause(); else resume();
    }

    @Override public void onCreate() {
        super.onCreate();
        live = this;
        am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        session = new MediaSession(this, "STASH");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { resume(); }
            @Override public void onPause() { pause(); }
            @Override public void onStop() { stopAll(); }
            @Override public void onSeekTo(long pos) { seekTo((int) pos); }
        });
        session.setActive(true);
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String act = intent == null ? null : intent.getAction();
        // A foreground service has a few seconds to say so after it is started, whatever the intent asks for.
        try { startForeground(NOTE_ID, build()); } catch (Throwable t) { }
        if (ACTION_PLAY.equals(act)) {
            String p = intent.getStringExtra(EXTRA_PATH);
            if (p != null && p.length() > 0) load(p);
        } else if (ACTION_TOGGLE.equals(act)) {
            toggle();
        } else if (ACTION_STOP.equals(act)) {
            stopAll();
        }
        return START_NOT_STICKY;
    }

    private void load(String p) {
        releasePlayer();
        path = p;
        String n = new File(p).getName();
        title = NameCleaner.stripExt(n);
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            mp.setWakeMode(getApplicationContext(), android.os.PowerManager.PARTIAL_WAKE_LOCK);
            mp.setDataSource(p);
            mp.prepare();
            prepared = true;
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                public void onCompletion(MediaPlayer m) {
                    unregisterNoisy();
                    updateState();
                    refreshNote();
                }
            });
            updateMetadata();
            resume();
        } catch (Throwable e) {
            Log.e("STASH", "audio could not start", e);
            stopAll();
        }
    }

    private boolean requestFocus() {
        try {
            if (am == null) return true;
            if (focus == null) {
                focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                        .setOnAudioFocusChangeListener(focusListener)
                        .build();
            }
            return am.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        } catch (Throwable t) { return true; }
    }

    private void abandonFocus() {
        try { if (am != null && focus != null) am.abandonAudioFocusRequest(focus); } catch (Throwable t) { }
    }

    void resume() {
        if (mp == null || !prepared) return;
        if (!requestFocus()) return;
        try {
            if (mp.getCurrentPosition() >= mp.getDuration() - 300) mp.seekTo(0);
            mp.start();
        } catch (Throwable t) { return; }
        registerNoisy();
        updateState();
        refreshNote();
    }

    void pause() {
        try { if (mp != null && prepared && mp.isPlaying()) mp.pause(); } catch (Throwable t) { }
        unregisterNoisy();
        updateState();
        refreshNote();
    }

    private void registerNoisy() {
        if (noisyOn) return;
        try { registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)); noisyOn = true; } catch (Throwable t) { }
    }

    private void unregisterNoisy() {
        if (!noisyOn) return;
        try { unregisterReceiver(noisy); } catch (Throwable t) { }
        noisyOn = false;
    }

    private void releasePlayer() {
        prepared = false;
        if (mp != null) {
            try { mp.stop(); } catch (Throwable t) { }
            try { mp.release(); } catch (Throwable t) { }
            mp = null;
        }
    }

    void stopAll() {
        unregisterNoisy();
        releasePlayer();
        abandonFocus();
        path = "";
        try { stopForeground(true); } catch (Throwable t) { }
        stopSelf();
    }

    @Override public void onDestroy() {
        unregisterNoisy();
        releasePlayer();
        abandonFocus();
        try { if (session != null) { session.setActive(false); session.release(); } } catch (Throwable t) { }
        if (live == this) live = null;
        super.onDestroy();
    }

    private void updateMetadata() {
        try {
            session.setMetadata(new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, duration())
                    .build());
        } catch (Throwable t) { }
    }

    private void updateState() {
        try {
            long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                    | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP;
            session.setPlaybackState(new PlaybackState.Builder()
                    .setActions(actions)
                    .setState(isPlaying() ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, position(), 1f)
                    .build());
        } catch (Throwable t) { }
    }

    private void refreshNote() {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTE_ID, build());
        } catch (Throwable t) { }
    }

    private Notification.Action action(int icon, String label, String act, int req) {
        Intent i = new Intent(this, AudioService.class);
        i.setAction(act);
        PendingIntent pi = PendingIntent.getService(this, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), label, pi).build();
    }

    private Notification build() {
        boolean playing = isPlaying();
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "playback") : new Notification.Builder(this);
        Intent open = new Intent(this, PlayerActivity.class);
        open.putExtra("path", path);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title.length() > 0 ? title : "STASH")
                .setContentText("STASH")
                .setOngoing(playing)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setContentIntent(pi)
                .addAction(action(playing ? R.drawable.ic_pause : R.drawable.ic_play,
                        playing ? L10n.t("player.pause") : L10n.t("player.play"), ACTION_TOGGLE, 1))
                .addAction(action(R.drawable.ic_close, L10n.t("player.close"), ACTION_STOP, 2))
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1));
        return b.build();
    }
}
