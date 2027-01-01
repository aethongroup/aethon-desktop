package com.aethon.stash;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * The alarm went off: put the task the person scheduled into the queue and start the service.
 *
 * Everything it decides is stated rather than assumed. A fire for a task that is gone, or one that is
 * no longer waiting (already started by hand, cancelled, or failed while it waited), is reported and
 * dropped - it must not resurrect a download the person stopped, and it must not start one twice.
 */
public final class ScheduleReceiver extends BroadcastReceiver {
    public static final String ACTION_FIRE = "com.aethon.stash.SCHEDULE_FIRE";
    public static final String EXTRA_ID = "id";

    @Override public void onReceive(Context c, Intent i) {
        if (c == null || i == null) return;
        String id = i.getStringExtra(EXTRA_ID);
        if (id == null || id.length() == 0) {
            Diag.w("a scheduled download fired with no task id, so nothing was started");
            return;
        }
        try {
            Store.load(c);
            Store.Task t = Store.byId(id);
            if (t == null) {
                Diag.w("a scheduled download fired for a task that is no longer in the queue: " + id);
                return;
            }
            if (t.state != Store.SCHEDULED) {
                Diag.w("a scheduled download fired for " + id + " but its state is " + t.state
                        + ", so it was not waiting and nothing was started");
                return;
            }
            t.state = Store.QUEUED;
            t.startAt = 0;
            Store.save();
            DownloadService.start(c, id);
        } catch (Throwable t) {
            Diag.w("a scheduled download could not be started: " + id, t);
        }
    }
}
