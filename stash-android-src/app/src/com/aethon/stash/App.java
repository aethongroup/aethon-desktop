package com.aethon.stash;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;

public class App extends Application {
    private static App self;

    public static App get() { return self; }

    @Override public void onCreate() {
        super.onCreate();
        self = this;
        try { Theme.init(this); } catch (Throwable t) { Diag.w("theme init failed, the app draws with its defaults", t); }
        try { L10n.init(this); } catch (Throwable t) { Diag.w("the language files could not be read, so the app shows its keys", t); }
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                NotificationChannel ch = new NotificationChannel("downloads", getString(R.string.channel_downloads), NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
                NotificationChannel pb = new NotificationChannel("playback", getString(R.string.channel_downloads), NotificationManager.IMPORTANCE_LOW);
                pb.setShowBadge(false);
                nm.createNotificationChannel(pb);
            }
        }
        try { Store.load(this); } catch (Throwable t) { Diag.w("the saved queue could not be read; starting with an empty one", t); }
    }
}
