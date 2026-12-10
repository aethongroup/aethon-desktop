package com.datum.alhayat;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/* Al-Hayat - push while the app is closed.
   This class is only compiled when google-services.json is present (see app/build.gradle), so the
   build stays green while Firebase is not set up yet. When it is, the phone gets a token here,
   the page registers it with the roster Worker when someone joins a room, and a message that
   arrives with the app closed lands in onMessageReceived and becomes a normal notification.
   The in-app socket path in MainActivity is untouched: this is the second road, not a replacement. */
public class Push extends FirebaseMessagingService {

    public static String token(Context c) {
        SharedPreferences p = c.getSharedPreferences("alhayat", Context.MODE_PRIVATE);
        return p.getString("fcm_token", "");
    }

    @Override
    public void onNewToken(String t) {
        getSharedPreferences("alhayat", Context.MODE_PRIVATE).edit().putString("fcm_token", t).apply();
    }

    @Override
    public void onMessageReceived(RemoteMessage m) {
        String room = "";
        String body = "";
        if (m.getData() != null) {
            room = m.getData().get("room") == null ? "" : m.getData().get("room");
        }
        if (m.getNotification() != null) {
            body = m.getNotification().getBody() == null ? "" : m.getNotification().getBody();
        } else if (m.getData() != null && m.getData().get("body") != null) {
            body = m.getData().get("body");
        }
        show(room.isEmpty() ? "الحياة" : room, body, room);
    }

    private void show(String title, String body, String room) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        KeepAlive.channels(this);
        Intent open = new Intent(this, MainActivity.class);
        open.putExtra("room", room);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent pi = PendingIntent.getActivity(this, (int) System.currentTimeMillis(), open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, KeepAlive.CHANNEL_CHAT)
                : new Notification.Builder(this);
        b.setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setSmallIcon(R.mipmap.ic_launcher_monochrome)
                .setAutoCancel(true)
                .setContentIntent(pi);
        nm.notify((int) (System.currentTimeMillis() & 0xffff), b.build());
    }
}
