package com.aethon.lucid.control;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

/**
 * The one door an ordinary Android app has into another app.
 *
 * A normal app can only act inside its own window. Reading what is on the screen and pressing a
 * control that belongs to Settings (or to any other app) needs an accessibility service: the user
 * turns it on in Settings past Android's own warning, and from then on this service is bound by the
 * system and can see the active window and act on it.
 *
 * Nothing here runs until the user turns it on, and everything it does goes through ControlEngine,
 * which shows each step before it runs and stops the moment the user says stop.
 */
public class LucidControlService extends AccessibilityService {

    private static final String TAG = "LUCID-Control";
    private static volatile LucidControlService instance;
    private static volatile AccessibilityNodeInfo lastOtherSource;

    public static boolean isOn() { return instance != null; }

    /* isOn() is only true while the connection is live, and that connection drops while the panel is
       in front on some builds: the panel then told people "phone control is off" while it was on and
       the off button was showing. The system's own enabled-services list is the durable truth, and it
       is what Settings and the gate read, so the panel asks it too. */
    public static boolean enabledInSystem(android.content.Context ctx) {
        if (ctx == null) return false;
        try {
            String flat = android.provider.Settings.Secure.getString(
                    ctx.getContentResolver(),
                    android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (flat == null) return false;
            String me = ctx.getPackageName() + "/" + LucidControlService.class.getName();
            for (String s : flat.split(":")) if (s.equalsIgnoreCase(me)) return true;
        } catch (Throwable ignored) { }
        return false;
    }

    public static LucidControlService get() { return instance; }

    /* One tap off, from inside the app. The system toggle is the only other way off, and it is four
       screens away - a bad answer for a permission that can read every screen on the phone. This is
       the platform's own call for exactly this: disableSelf() disables the service the same way the
       Settings toggle does, and the user turns it back on in Settings if they want it again. */
    public static boolean disableSelfNow() {
        LucidControlService s = instance;
        if (s == null) return false;
        if (android.os.Build.VERSION.SDK_INT < 24) return false;
        /* Said as his action, because it is: the unbind that follows this call is caused by this line,
           not by the system taking the service away, and the two must not read the same in the log. */
        ControlEngine.get(s).stop("you turned phone control off");
        try {
            s.disableSelf();
            Log.i(TAG, "service disabled itself on request");
            return true;
        } catch (Throwable t) {
            Log.i(TAG, "disableSelf threw " + t.getClass().getSimpleName());
            return false;
        }
    }

    /* The stored window is another app's node. It is dropped the moment a task stops: holding a node
       from an app nobody is working on is the thing this permission should not do. Not recycled -
       the engine's search runs on its own thread and a node freed under it would throw there. */
    public static void clearLastOtherSource() { lastOtherSource = null; }

    /** When the last accessibility event of any kind arrived. Diagnostic only: read by the engine's log. */
    public static volatile long lastEventAt;

    private static int connects;
    private static long lastBoundAt;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        /* Deliberately no setServiceInfo() here. The service's configuration comes from
           res/xml/lucid_control_service.xml, and calling setServiceInfo() from onServiceConnected makes
           the system re-bind the service with the new configuration - which calls onServiceConnected
           again, which sets it again. The emulator log shows the loop exactly: connect, unbind, connect,
           unbind, once a second. Everything downstream of it failed because isOn() was false about half
           the time, including the Start tap that decided the task could not run. */
        /* The count and the gap are here because the connect/unbind loop is the thing being chased:
           eight connects in ninety seconds, each starting from an empty window list. A line that shows
           how many and how far apart says whether the system is rebinding once or churning. */
        connects++;
        long now = System.currentTimeMillis();
        long gap = lastBoundAt == 0 ? -1 : now - lastBoundAt;
        lastBoundAt = now;
        Log.i(TAG, "service connected #" + connects + (gap < 0 ? " (first)" : " after " + gap + "ms bound"));
        ControlEngine.get(this).onServiceState(true);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        /* The task does not follow a stream of events: it reads the window when it needs it. One thing
           is worth keeping, though - the source of the last event from another app. The 1.9.65 gate
           showed getWindows() handing back two windows while Settings was in front, with a null active
           window and only 24 nodes across everything it walked. The event source comes from the window
           the system is actually reporting on, so it is the one root that is known to be current. */
        if (event == null) return;
        lastEventAt = android.os.SystemClock.elapsedRealtime();
        /* Every event is logged before anything else decides whether it matters. The 1.9.76 gate ends
           with the focused window's root null at every re-read and no event source ever kept, and that
           leaves two possibilities: the system delivers nothing to this service, or it delivers events
           and the roots are still unreadable. This line is what tells them apart, and it has to be
           unconditional - the handler below deliberately drops events while no task is running. */
        try {
            Log.i(TAG, "event type=" + event.getEventType() + " pkg=" + event.getPackageName()
                    + " cls=" + event.getClassName() + " hasSource=" + (event.getSource() != null));
        } catch (Throwable ignored) { }
        try {
            CharSequence p = event.getPackageName();
            if (p == null || p.toString().equals(getPackageName())) return;
            /* Nothing is kept while no task is running. After Stop the service holds nothing from
               another app and starts holding nothing new; before this, a stopped task left the last
               window it had seen sitting in a static field. */
            if (!ControlEngine.get(this).isRunning()) return;
            AccessibilityNodeInfo src = event.getSource();
            /* The event's own source window can be null while the screen is perfectly readable. The
               1.9.78 gate caught exactly that: a Settings event arrived with no source window, and two
               milliseconds later getRootInActiveWindow() handed back a real root (a FrameLayout in
               window 44). Keeping only the event source therefore kept nothing, and every later read
               had nothing to read - which is what every gate so far reported as "no active window".
               So when the source is missing, take the active root, and only if it belongs to the app
               the event came from: keeping our own panel's tree would make the task read its own
               window, which is the thing the service must never do. */
            boolean fromActive = false;
            if (src == null) {
                AccessibilityNodeInfo active = getRootInActiveWindow();
                if (active != null && p.equals(active.getPackageName())) {
                    src = active;
                    fromActive = true;
                }
            }
            if (src != null) {
                lastOtherSource = src;
                Log.i(TAG, "kept source " + p + (fromActive ? " (from the active root, the event carried none)" : ""));
            }
        } catch (Throwable ignored) {
        }
    }

    /** The root of the last window another app reported an event from, or null. */
    public static AccessibilityNodeInfo lastOtherSource() { return lastOtherSource; }

    @Override
    public void onInterrupt() {
        /* Not the end of the task. The engine decides, and only ends it if the service really is gone. */
        ControlEngine.get(this).onInterrupted();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        instance = null;
        clearLastOtherSource();
        /* What the system says when it takes the service away, so the cause can be named instead of
           guessed: the action it carries and the keys of whatever it attached. */
        String what = intent == null ? "null intent"
            : "action=" + String.valueOf(intent.getAction())
              + " extras=" + (intent.getExtras() == null ? "none" : intent.getExtras().keySet().toString());
        Log.i(TAG, "service unbound (" + what + ") after " + (System.currentTimeMillis() - lastBoundAt) + "ms bound");
        ControlEngine.get(this).onServiceState(false);
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        instance = null;
        super.onDestroy();
    }
}
