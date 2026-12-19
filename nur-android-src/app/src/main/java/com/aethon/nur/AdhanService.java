package com.aethon.nur;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;

/* The adhan, for as long as it is being heard and not one second longer.

 * A foreground service is the only way Android lets an app play two minutes of sound with the screen
 * off, and the notification it carries is the one notification per prayer the owner agreed to. It is
 * not a permanent fixture: startForeground() posts it, stopSelf() takes it away, and between two
 * prayers this service does not exist. There is no wake lock held beyond playback and no timer.

 * The sound comes from the page's own adhan set, carried in the APK (assets/www/adhan/*.mp3), played
 * on the alarm stream so a phone on silent still hears the call - the same choice a prayer alarm makes
 * on any phone, and the reason this is not a notification sound.
 */
public class AdhanService extends Service {
    static final String CHANNEL = "nur-adhan";
    static final String ACTION_STOP = "com.aethon.nur.ADHAN_STOP";
    static final int NOTIF_ID = 7301;
    private MediaPlayer player;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            /* Swiped away, or the stop button: the sound goes with it. A person who cannot silence the
               adhan from the shade uninstalls the app, so this is the one control that has to work. */
            Log.i(PrayerAdhan.TAG, "adhan stopped from the notification");
            stopSelf();
            return START_NOT_STICKY;
        }
        String name = intent == null ? "" : intent.getStringExtra(PrayerAdhan.EXTRA_NAME);
        String sound = intent == null ? "" : intent.getStringExtra(PrayerAdhan.EXTRA_SOUND);
        startInForeground(name == null ? "" : name);
        play(sound == null ? "" : sound);
        return START_NOT_STICKY;
    }

    private void startInForeground(String name) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL,
                    getString(R.string.app_name), NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("الأذان عند دخول وقت الصلاة");
            ch.setShowBadge(false);
            ch.setSound(null, null);
            nm.createNotificationChannel(ch);
        }
        Notification n = buildNotification(this, name);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIF_ID, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIF_ID, n);
            }
        } catch (Throwable t) {
            Log.i(PrayerAdhan.TAG, "startForeground refused: " + t);
        }
    }

    static Notification buildNotification(Context ctx, String name) {
        Intent open = new Intent(ctx, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, flags);
        PendingIntent stop = PendingIntent.getBroadcast(ctx, 1,
                new Intent(ctx, AdhanReceiver.class).setAction(ACTION_STOP), flags);
        String title = name == null || name.length() == 0
                ? ctx.getString(R.string.app_name)
                : "الأذان · " + name;
        return new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText("حان وقت الصلاة")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setContentIntent(pi)
                /* Not ongoing: swiping it away is how the sound stops. */
                .setOngoing(false)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .addAction(0, "إيقاف", stop)
                .setDeleteIntent(stop)
                .build();
    }

    /** The fallback when Android refuses to start a foreground service from the background. */
    static void notifyOnly(Context ctx, String name) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL,
                        ctx.getString(R.string.app_name), NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("الأذان عند دخول وقت الصلاة");
                nm.createNotificationChannel(ch);
            }
            nm.notify(NOTIF_ID, buildNotification(ctx, name));
        } catch (Throwable t) {
            Log.i(PrayerAdhan.TAG, "adhan notification could not be posted: " + t);
        }
    }

    private void play(String assetPath) {
        stopPlayer();
        try {
            String path = assetPath;
            if (path.startsWith("assets/")) {
                path = path.substring("assets/".length());
            }
            if (path.startsWith("/")) {
                path = path.substring(1);
            }
            if (path.length() == 0) {
                path = "www/adhan/aqib-azeez.mp3";
            }
            AssetFileDescriptor afd = getAssets().openFd(path);
            player = new MediaPlayer();
            if (Build.VERSION.SDK_INT >= 21) {
                player.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build());
            }
            player.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            player.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override
                public void onCompletion(MediaPlayer mp) {
                    Log.i(PrayerAdhan.TAG, "adhan finished");
                    stopSelf();
                }
            });
            player.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                @Override
                public boolean onError(MediaPlayer mp, int what, int extra) {
                    Log.i(PrayerAdhan.TAG, "adhan player error " + what + "/" + extra);
                    stopSelf();
                    return true;
                }
            });
            player.prepare();
            player.start();
            Log.i(PrayerAdhan.TAG, "adhan playing: " + path);
        } catch (Throwable t) {
            Log.i(PrayerAdhan.TAG, "adhan could not play " + assetPath + ": " + t);
            stopSelf();
        }
    }

    private void stopPlayer() {
        if (player != null) {
            try {
                player.stop();
            } catch (Throwable ignored) {
            }
            try {
                player.release();
            } catch (Throwable ignored) {
            }
            player = null;
        }
    }

    @Override
    public void onDestroy() {
        stopPlayer();
        try {
            stopForeground(true);
        } catch (Throwable ignored) {
        }
        super.onDestroy();
    }
}
