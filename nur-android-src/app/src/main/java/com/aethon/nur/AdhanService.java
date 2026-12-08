package com.aethon.nur;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/** Plays the adhan in the foreground, so a sleeping device still hears it and the system keeps it alive. */
public class AdhanService extends Service {
    private MediaPlayer player;
    private AudioManager audio;
    private AudioFocusRequest focus;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String sound = intent == null ? "" : intent.getStringExtra(PrayerAdhan.KEY_NEXT_SOUND);
        startForeground(PrayerAdhan.NOTIF_ID, notification());
        if (sound == null || sound.isEmpty()) {
            Log.i(PrayerAdhan.TAG, "adhan service: no sound was given, stopping");
            stopSelf();
            return START_NOT_STICKY;
        }
        audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audio != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                        .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ALARM)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                        .build();
                audio.requestAudioFocus(focus);
            } else {
                audio.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
            }
        }
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            if (sound.startsWith("assets/")) {
                player.setDataSource(getAssets().openFd(sound.substring("assets/".length())));
            } else {
                player.setDataSource(sound);
            }
            player.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override public void onCompletion(MediaPlayer mp) {
                    Log.i(PrayerAdhan.TAG, "adhan finished");
                    stopSelf();
                }
            });
            player.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                @Override public boolean onError(MediaPlayer mp, int what, int extra) {
                    Log.i(PrayerAdhan.TAG, "adhan failed what=" + what + " extra=" + extra);
                    stopSelf();
                    return true;
                }
            });
            player.prepare();
            player.start();
            Log.i(PrayerAdhan.TAG, "adhan playing from " + sound + " duration=" + player.getDuration());
            // The clock, not the log line: the gate proves the adhan by two position readings that
            // moved, so a service that starts and plays nothing cannot pass as a played adhan.
            final android.os.Handler clock = new android.os.Handler(getMainLooper());
            clock.postDelayed(new Runnable() {
                @Override public void run() {
                    if (player == null) return;
                    try {
                        Log.i(PrayerAdhan.TAG, "adhan clock position=" + player.getCurrentPosition()
                                + " playing=" + player.isPlaying());
                    } catch (IllegalStateException e) {
                        return;
                    }
                    clock.postDelayed(this, 1000);
                }
            }, 1000);
        } catch (Exception e) {
            Log.i(PrayerAdhan.TAG, "adhan could not play " + sound + ": " + e);
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private Notification notification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel ch = new NotificationChannel(PrayerAdhan.CHANNEL, "الأذان",
                    NotificationManager.IMPORTANCE_HIGH);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, PrayerAdhan.CHANNEL)
                : new Notification.Builder(this);
        return b.setContentTitle("الأذان").setContentText("حان وقت الصلاة")
                .setSmallIcon(R.mipmap.ic_launcher).setContentIntent(pi)
                .setOngoing(true).build();
    }

    @Override
    public void onDestroy() {
        if (player != null) {
            try { player.release(); } catch (Exception ignored) {}
            player = null;
        }
        if (audio != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focus != null) {
            audio.abandonAudioFocusRequest(focus);
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}

