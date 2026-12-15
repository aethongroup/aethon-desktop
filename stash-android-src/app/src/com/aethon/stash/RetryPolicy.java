package com.aethon.stash;

import java.util.Locale;

/**
 * Decides whether a failed download is worth trying again by itself, and how long to wait.
 * A dead link, a private video or a bot check will fail the same way every time, so those are never retried.
 * Pure logic, no Android.
 */
public final class RetryPolicy {
    public static final int MAX_ATTEMPTS = 3;

    private static final String[] PERMANENT = {
        "unsupported url", "private video", "video unavailable", "not available", "sign in to confirm",
        "not a bot", "login required", "requested format is not available", "this video has been removed",
        "copyright", "members-only", "age-restricted", "no video formats", "is not a valid url", "http error 404",
        "http error 403", "http error 401", "geo", "disk full", "no space left", "permission denied", "file name too long"
    };
    private static final String[] TRANSIENT = {
        "timed out", "timeout", "connection reset", "connection refused", "connection aborted", "unable to download",
        "temporary failure", "network is unreachable", "no route to host", "incompleteread", "ssl", "eof occurred",
        "http error 5", "http error 429", "too many requests", "remote end closed", "unexpected end", "broken pipe",
        "name resolution", "unknownhost", "unable to resolve", "failed to connect", "transporterror", "read error"
    };

    public static boolean transientError(String error) {
        if (error == null) return false;
        String low = error.toLowerCase(Locale.ROOT);
        for (int i = 0; i < PERMANENT.length; i++) if (low.contains(PERMANENT[i])) return false;
        for (int i = 0; i < TRANSIENT.length; i++) if (low.contains(TRANSIENT[i])) return true;
        return false;
    }

    public static boolean shouldRetry(String error, int attemptsSoFar, boolean enabled) {
        return enabled && attemptsSoFar < MAX_ATTEMPTS && transientError(error);
    }

    /** 20 s, 60 s, 180 s. */
    public static long delayMs(int attemptsSoFar) {
        int n = Math.max(0, Math.min(attemptsSoFar, 4));
        long ms = 20000L;
        for (int i = 0; i < n; i++) ms *= 3;
        return ms;
    }
}
