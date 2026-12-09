package com.aethon.lucid.control;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/**
 * Where the task lives once the panel is gone.
 *
 * The panel used to start the task itself and then move itself to the back, and on Android 14 that
 * left the task running from an app with no standing: the run that failed first (control gate
 * 48248840193) shows the tap, then ten seconds of the panel still holding the focused window, and a
 * service that read windows=2 active=null mine=0 - the launcher, with no Settings on it, because the
 * start of Settings was never allowed to happen. A foreground service is the standing the app needs:
 * the task outlives the screen, the notification with Stop is carried by the service rather than by a
 * posted notification that can be cancelled under it, and the panel finishes instead of hiding.
 *
 * The first thing this does is startForeground. A service started with startForegroundService that
 * does not call it within a few seconds is killed by the system, and on Android 14 that arrives as an
 * ANR-shaped trace that reads exactly like the freeze this app already fought.
 */
public class ControlTaskService extends Service {

    private static final String TAG = "LUCID-Control";
    private static final String ACTION_RUN = "com.aethon.lucid.control.RUN";

    private static volatile boolean running;

    public static boolean isRunning() { return running; }

    /** Called from the panel's Start. The panel finishes behind it. */
    public static void run(Context c) {
        Intent i = new Intent(c, ControlTaskService.class);
        i.setAction(ACTION_RUN);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) c.startForegroundService(i);
            else c.startService(i);
        } catch (Throwable t) {
            Log.w(TAG, "could not start the task service: " + t.getClass().getSimpleName());
        }
    }

    /** Called when the task ends, whichever way it ended. Takes the notification with it. */
    public static void stop(Context c) {
        try { c.stopService(new Intent(c, ControlTaskService.class)); } catch (Throwable ignored) { }
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        /* Before any task work, so the notification exists from the first second and the service is
           never late enough to be killed for it. */
        try {
            startForeground(ControlNotify.ID_RUNNING, ControlNotify.running(this, "Starting"));
        } catch (Throwable t) {
            /* Android 14 refuses a foreground start whose type the app may not use. Say which one it
               was instead of dying silently in the task thread. */
            Log.i(TAG, "startForeground was refused: " + t.getClass().getSimpleName() + ": " + t.getMessage());
        }
        running = true;
        Log.i(TAG, "task service is foreground (specialUse): the task does not belong to the panel any more");
        ControlEngine.get(getApplicationContext()).start();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        Log.i(TAG, "task service stopped; the running notification goes with it");
        super.onDestroy();
    }
}
