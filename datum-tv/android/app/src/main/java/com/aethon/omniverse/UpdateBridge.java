package com.aethon.omniverse;

import android.webkit.JavascriptInterface;

/**
 * The Java half of window.aethonDesktop.
 *
 * The page's update panel awaits three things: updateCheck(), updateApply() and onUpdateProgress(cb).
 * A JavascriptInterface method returns synchronously, so it cannot be a Promise by itself - the shim
 * injected at page load wraps these two calls in Promises and stores the resolvers, and this class
 * answers them by evaluating the stored resolver with the JSON that comes back. Progress is pushed the
 * same way, to the callback the page registered.
 *
 * The object is named AethonUpdater in the page and is NOT window.aethonDesktop: the shim owns that
 * name, because the page expects the desktop shell's shape and an Android package has to provide it.
 */
final class UpdateBridge {

    private final MainActivity act;

    UpdateBridge(MainActivity act) {
        this.act = act;
    }

    /** Resolve the page's pending Promise with one JSON object, on the UI thread. */
    private void resolve(final String slot, final String json) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                /* Inlined rather than a class of its own: the shell is the five classes decision 2 names, and
                   this was a one-line helper that only this file ever called. */
                try {
                    if (act.web != null) act.web.evaluateJavascript("window." + slot + " && window." + slot + "(" + json + ")", null);
                } catch (Throwable t) {
                    android.util.Log.i("DATUMTV", "script could not be evaluated: " + t);
                }
            }
        });
    }

    @JavascriptInterface
    public void check() {
        Updater.check(act, new Updater.Sink() {
            @Override
            public void send(String json) {
                resolve("__updCheckRes", json);
            }
        });
    }

    @JavascriptInterface
    public void apply() {
        Updater.apply(act, new Updater.Sink() {
            @Override
            public void send(String json) {
                resolve("__updApplyRes", json);
            }
        });
    }
}
