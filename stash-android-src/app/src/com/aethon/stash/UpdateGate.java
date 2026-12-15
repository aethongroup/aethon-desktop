package com.aethon.stash;

/**
 * When the app looks for an update on its own, when that attempt counts, and when it is allowed to
 * say anything about it.
 *
 * This lives outside {@link Updater} on purpose: the rule used to sit inside {@code autoCheck}, where
 * the only way to exercise it was to have already tapped "check", which is exactly the state it was
 * broken in. A fresh install never checked, because the gate waited for a channel entry that only a
 * successful check could write. Here the rule is plain functions a JVM test can start from zero.
 */
public final class UpdateGate {
    /** At most one answered check in this window. */
    public static final long FLOOR_MS = 6L * 60L * 60L * 1000L;

    private UpdateGate() { }

    /**
     * True when a check is due: nothing answered yet (0), the stored time is in the future because the
     * clock moved, or the floor has passed. A fresh install is the case that matters - an updater that
     * waits for a tap is an updater that never runs.
     */
    public static boolean due(long lastCheckMs, long nowMs) {
        if (lastCheckMs <= 0) return true;
        if (nowMs < lastCheckMs) return true;
        return nowMs - lastCheckMs >= FLOOR_MS;
    }

    /**
     * What to store as the last check: the time only when the server actually answered, otherwise
     * whatever was there before. "We tried and got nothing" is not "we checked" - an install that was
     * opened with no connection must look again the next time it is opened, not six hours later.
     */
    public static long recordAfter(long previousLastCheckMs, boolean answered, long nowMs) {
        return answered ? nowMs : previousLastCheckMs;
    }

    /**
     * Only an available update is worth a word. Every failure - no network, a rate limit, a feed that
     * will not parse - stays silent, because a message nobody asked for is how people learn to ignore
     * the one that matters.
     */
    public static boolean shouldOffer(int status, boolean hasUpdate) {
        return status == Updater.AVAILABLE && hasUpdate;
    }
}
