package com.aethon.lucid.control;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;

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

    public static boolean isOn() { return instance != null; }

    public static LucidControlService get() { return instance; }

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
        Log.i(TAG, "service connected");
        ControlEngine.get(this).onServiceState(true);
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        /* The task does not follow a stream of events: it reads the window when it needs it. Keeping
           this empty means the service is not doing work in the background between tasks. */
    }

    @Override
    public void onInterrupt() {
        ControlEngine.get(this).stop("the system interrupted the service");
    }

    @Override
    public boolean onUnbind(Intent intent) {
        instance = null;
        Log.i(TAG, "service unbound");
        ControlEngine.get(this).onServiceState(false);
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        instance = null;
        super.onDestroy();
    }
}
