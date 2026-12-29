package com.aethon.stash;

/**
 * Waiting between attempts, without swallowing the cancel.
 *
 * A retry loop that swallows an InterruptedException keeps retrying and nothing downstream can stop it: the
 * flag is gone, so the next wait sleeps the full interval and the loop runs to its attempt limit no matter
 * what the person pressed. Pure logic, no Android, so the JVM tests can prove the flag survives.
 */
public final class Retry {
    private Retry() { }

    /** True when the wait finished and the next attempt may run; false when the thread was interrupted. */
    public static boolean waitBeforeRetry(long ms) {
        try { Thread.sleep(ms); return true; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); return false; }
    }
}
