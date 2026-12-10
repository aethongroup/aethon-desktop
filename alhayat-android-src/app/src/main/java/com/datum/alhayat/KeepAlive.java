package com.datum.alhayat;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/* Al-Hayat - keeps the app's own connection alive while the phone is not looking at it.
   The room's socket lives in the page inside the WebView. Android is free to freeze or kill a
   background app, and a frozen socket delivers nothing, so this foreground service holds the
   process up while the person is in a room. It carries no protocol of its own: when the page
   sees a chat message and the app is in the background, the page hands the text to the
   notification bridge below. */
public class KeepAlive extends Service {
    public static final String CHANNEL_ROOM = "room";
    public static final String CHANNEL_CHAT = "chat";
    public static final int SERVICE_ID = 1;

    private static String roomName = "";

    @Override
    public void onCreate() {
        super.onCreate();
        channels(this);
    }

    public static void channels(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel room = new NotificationChannel(CHANNEL_ROOM, "الغرفة", NotificationManager.IMPORTANCE_LOW);
        room.setShowBadge(false);
        room.setDescription("بيخلّي الغرفة شغالة والتطبيق في الخلفية");
        nm.createNotificationChannel(room);
        NotificationChannel chat = new NotificationChannel(CHANNEL_CHAT, "رسائل الغرفة", NotificationManager.IMPORTANCE_HIGH);
        chat.setDescription("رسالة جديدة في الغرفة");
        chat.enableVibration(true);
        nm.createNotificationChannel(chat);
    }

    @Override
    public int onStartCommand(Intent it, int flags, int startId) {
        if (it != null && it.getStringExtra("roomName") != null) roomName = it.getStringExtra("roomName");
        startForeground(SERVICE_ID, quiet());
        return START_STICKY;
    }

    private Notification quiet() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ROOM)
                : new Notification.Builder(this);
        b.setContentTitle(roomName.isEmpty() ? "الحياة" : roomName)
                .setContentText("الغرفة شغالة في الخلفية")
                .setSmallIcon(R.mipmap.ic_launcher_monochrome)
                .setOngoing(true)
                .setContentIntent(pi);
        return b.build();
    }

    @Override
    public IBinder onBind(Intent it) { return null; }
}
