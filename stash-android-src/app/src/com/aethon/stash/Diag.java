package com.aethon.stash;

/**
 * One place to say something went wrong without letting the saying be the next failure.
 *
 * The app runs in two places: on a phone, where android.util.Log exists, and on the JVM, where the
 * unit tests run these same classes against no Android runtime at all. A log call in a low-level
 * class used to be a landmine for the tests, and that is part of why failures were swallowed
 * instead of reported. Here the call is attempted and its own failure is ignored, deliberately and
 * in one place, so a message can be added to a data path without putting the test run at risk.
 */
public final class Diag {
    private Diag() { }

    public static void w(String what, Throwable t) {
        try { android.util.Log.w("STASH", what, t); } catch (Throwable noAndroidRuntime) { }
    }

    public static void w(String what) { w(what, null); }
}
