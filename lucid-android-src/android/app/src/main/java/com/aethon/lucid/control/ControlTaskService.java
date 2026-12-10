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
    /* Whether the panel is what started this task. The panel finishes itself before the task starts,
       so there is nothing left to come back to; when the task ends the service puts it back - but only
       for a task the panel started. A task that ends while the person is in another app must not take
       the screen, and that is the difference this extra carries. */
    private static final String EXTRA_FROM_PANEL = "com.aethon.lucid.control.FROM_PANEL";

    private static volatile boolean running;
    private boolean fromPanel;
    /* How the last task ended, set by the engine before this service is stopped. Where a task started is
       not the same fact as where the person is when it ends: a task that stalled had its screen taken
       away, and putting the panel in front of whatever they are doing now is the grab the gate's stall
       leg exists to catch. */
    private static volatile String lastOutcome;

    static void setOutcome(String outcome) { lastOutcome = outcome; }

    /** Whether the panel should come back: only for a task the panel started, and only while the person is
        still on the screen that task was working on. Where they are decides it, not how it ended - a task
        that stalled under the panel is still one they are waiting on, and one that finished after they
        walked away must not pull them back. When the front window cannot be read, the answer is no: taking
        the screen on a guess is the fault this rule exists to prevent, and the notification opens the panel. */
    private static boolean stillOnTheTaskScreen(String here, String taskScreen) {
        if (here == null || here.isEmpty()) return false;
        if (here.equals(ownPackage)) return true;
        return taskScreen != null && !taskScreen.isEmpty() && here.equals(taskScreen);
    }

    private static String ownPackage;

    public static boolean isRunning() { return running; }

    /** Called from the panel's Start. The panel finishes behind it. */
    public static void run(Context c) { run(c, false); }

    /** Called from the panel's Start, which is the only caller that wants the panel back afterwards. */
    public static void run(Context c, boolean fromPanel) {
        Intent i = new Intent(c, ControlTaskService.class);
        i.setAction(ACTION_RUN);
        i.putExtra(EXTRA_FROM_PANEL, fromPanel);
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
        lastOutcome = null;
        ownPackage = getPackageName();
        if (intent != null && intent.hasExtra(EXTRA_FROM_PANEL)) fromPanel = intent.getBooleanExtra(EXTRA_FROM_PANEL, false);
        Log.i(TAG, "task service is foreground (specialUse): the task does not belong to the panel any more");
        ControlEngine.get(getApplicationContext()).start();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        Log.i(TAG, "task service stopped; the running notification goes with it");
        /* The panel finished itself when the task started, so if the panel is where this began, this is
           the only moment it can come back. Only then: a task started from anywhere else leaves the
           screen where the person left it, and the notification is the way back. */
        String here = null;
        String taskScreen = null;
        boolean recovered = false;
        try {
            ControlEngine engine = ControlEngine.get(getApplicationContext());
            here = engine.foregroundPackageNow();
            taskScreen = engine.taskScreenPackage();
            recovered = engine.screenRecovered();
        } catch (Throwable t) {
            Log.w(TAG, "could not read where the person is: " + t.getClass().getSimpleName());
        }
        if (recovered) {
            /* The person left the task's screen and the task put it back itself. "The screen in front is the
               task's own screen" is then a fact about what the task just did, not about where the person is,
               so it cannot be used to decide that they are still there - run 48499495561 pulled the panel
               back over the launcher on exactly that reasoning. The sentence below is the one that already
               exists for a task whose person moved on. */
            Log.i(TAG, "the screen it was working on had been left and was brought back by the task itself, so where the person is was not read from the window");
        }
        if (fromPanel && !recovered && stillOnTheTaskScreen(here, taskScreen)) {
            try {
                Intent back = new Intent(this, ControlPanelActivity.class);
                back.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(back);
                Log.i(TAG, "returned to the panel: this task was started from it");
            } catch (Throwable t) {
                Log.w(TAG, "could not return to the panel: " + t.getClass().getSimpleName() + ": " + t.getMessage());
            }
        } else if (fromPanel) {
            Log.i(TAG, "left the screen alone: the panel started this task, it ended "
                    + (lastOutcome == null ? "without an outcome" : lastOutcome)
                    + ", and the window in front is " + (here == null ? "unreadable" : here)
                    + " rather than the screen it was working on (" + (taskScreen == null ? "unknown" : taskScreen) + ")");
        } else {
            Log.i(TAG, "left the screen alone: this task was not started from the panel");
        }
        super.onDestroy();
    }
}
