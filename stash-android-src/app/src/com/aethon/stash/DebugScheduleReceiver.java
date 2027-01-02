package com.aethon.stash;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Schedules a download from the gate, so the scheduling path can be measured instead of exercised by hand.
 *
 * EXPORTED, AND INERT IN A RELEASE BUILD. The gate runs as the shell user, and a non-exported receiver cannot
 * be reached from another uid, so this one is exported - and then refuses to do anything unless the running
 * app is debuggable. A release APK answers every call with a Diag line and no task, which is why shipping this
 * class costs a release build nothing: there is no state it can create.
 *
 * What it deliberately does NOT do is build the task the way the sheet does: the sheet's path (probe the
 * source, build the rows, name the file, record the profile) is measured by the download rows. This exists to
 * make a task WAITING, and the row it serves asserts what happens after that - the app is killed or the device
 * reboots, and the download still starts.
 *
 *   adb shell am broadcast -n com.aethon.stash/.DebugScheduleReceiver \
 *     -a com.aethon.stash.DEBUG_SCHEDULE --es url <url> --ei seconds 120
 */
public final class DebugScheduleReceiver extends BroadcastReceiver {
    public static final String ACTION = "com.aethon.stash.DEBUG_SCHEDULE";

    @Override public void onReceive(Context c, Intent i) {
        if (c == null || i == null || !ACTION.equals(i.getAction())) return;
        boolean debuggable;
        try {
            debuggable = (c.getApplicationInfo().flags
                    & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        } catch (Throwable t) {
            debuggable = false;
        }
        if (!debuggable) {
            Diag.w("a debug schedule arrived on a build that is not debuggable, so nothing was scheduled");
            return;
        }
        String url = i.getStringExtra("url");
        int seconds = i.getIntExtra("seconds", 120);
        if (url == null || url.length() == 0 || seconds <= 0) {
            Diag.w("a debug schedule arrived with no url or no delay, so nothing was scheduled");
            return;
        }
        try {
            Store.load(c);
            Store.Task t = new Store.Task();
            t.id = "gate-sched-" + System.currentTimeMillis();
            t.url = url;
            t.site = Site.of(url);
            t.format = "best";
            t.tag = "best";
            t.container = "mp4";
            t.dir = Library.root(c).getAbsolutePath();
            t.base = t.id;
            t.created = System.currentTimeMillis();
            t.state = Store.SCHEDULED;
            t.startAt = System.currentTimeMillis() + seconds * 1000L;
            Store.add(t);
            Alarms.set(c, t.id, t.startAt);
            Diag.w("debug schedule: " + t.id + " armed for " + t.startAt);
        } catch (Throwable t) {
            Diag.w("a debug schedule could not be created", t);
        }
    }
}
