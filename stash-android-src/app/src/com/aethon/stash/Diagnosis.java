package com.aethon.stash;

import java.util.Locale;

/**
 * Which kind of failure this is, said in a way that sends a person to the right place.
 *
 * A diagnostic that says "download failed" is worth nothing: the four failures below are fixed by four
 * different actions, and a person reading one sentence for all of them learns only that the app is unhappy.
 *
 *   HOST_REFUSED    the source would not serve it: a private video, a bot check, a link that wants a
 *                   signed-in visitor, a format the source does not have. Nothing about the phone is wrong,
 *                   and trying again changes nothing. The person's next move is the source, not the app.
 *   BYTES_MISMATCH  the download finished and the bytes are not the ones the source promised. Something
 *                   between the phone and the source rewrote the file - a mirror, a proxy, a captive portal.
 *                   Retrying gets the same wrong bytes, so the app must not keep the file and must not loop.
 *   TRUNCATED       the connection ended before the file did: part of it arrived. This is the one where the
 *                   part is worth keeping, because the next attempt continues from it.
 *   NO_NETWORK      the phone never reached the host at all. Worth retrying by itself, and the person's move
 *                   is the connection.
 *
 * Plus NO_SPACE, which is not a network question at all, and STOPPED, which is not a failure.
 *
 * The decision is a pure function of the engine's own words plus the size the source promised and the size
 * that arrived, so it is tested off the phone. The sentences live in the locale packs under the keys below,
 * and a test asserts every kind has one.
 */
public final class Diagnosis {
    public static final int UNKNOWN = 0;
    public static final int HOST_REFUSED = 1;
    public static final int BYTES_MISMATCH = 2;
    public static final int TRUNCATED = 3;
    public static final int NO_NETWORK = 4;
    public static final int NO_SPACE = 5;
    public static final int STOPPED = 6;

    private static final String[] HOST = {
        "http error 401", "http error 403", "http error 404", "http error 410", "http error 429",
        "sign in to confirm", "not a bot", "login required", "requires authentication", "private video",
        "video unavailable", "this video is not available", "has been removed", "members-only",
        "age-restricted", "copyright", "unsupported url", "is not a valid url", "requested format is not available",
        "no video formats", "geo restrict", "not available in your country", "too many requests"
    };
    private static final String[] NETWORK = {
        "unable to resolve", "name resolution", "unknownhost", "network is unreachable", "no route to host",
        "connection refused", "failed to connect", "connect timed out", "connection timed out", "timed out",
        "timeout", "connection reset", "connection aborted", "broken pipe", "remote end closed",
        "ssl", "handshake", "temporary failure in name", "transport error", "transporterror", "offline"
    };
    private static final String[] CHECKSUM = {
        "checksum", "sha256", "sha1", "md5", "digest", "does not match", "size mismatch", "content-length mismatch"
    };
    private static final String[] TRUNCATION = {
        "unexpected end", "eof occurred", "incompleteread", "truncated", "partial file", "incomplete download"
    };
    private static final String[] SPACE = {
        "no space left", "disk full", "enospc", "not enough space"
    };

    /**
     * @param raw       the engine's own message, as it arrived
     * @param promised  bytes the source said the file would be, or 0 when it never said
     * @param got       bytes actually on disk for this download, or 0 when nothing was written
     * @param networkUp whether the phone had a network at the moment of the failure
     */
    public static int kind(String raw, long promised, long got, boolean networkUp) {
        String low = raw == null ? "" : raw.toLowerCase(Locale.ROOT);
        // Our own sentinel first: a stop is not a failure and must not be dressed as one.
        if (low.equals("stopped") || low.equals("java.lang.exception: stopped")) return STOPPED;
        if (hit(low, SPACE)) return NO_SPACE;
        // The size evidence outranks the words: a finished download whose bytes are wrong is not a network
        // complaint, whatever the engine said while finishing it.
        if (hit(low, CHECKSUM)) return BYTES_MISMATCH;
        if (promised > 0 && got > promised) return BYTES_MISMATCH;
        if (hit(low, TRUNCATION)) return TRUNCATED;
        if (promised > 0 && got > 0 && got < promised) return TRUNCATED;
        // A host that refused is a host that refused, whether or not there was a network: a phone with a
        // connection can still be told to sign in.
        if (hit(low, HOST)) return HOST_REFUSED;
        if (hit(low, NETWORK)) return NO_NETWORK;
        // The engine's message said nothing specific. Whether the phone had a connection is then the only
        // fact left, and a failure with no network is a network failure.
        if (!networkUp) return NO_NETWORK;
        return UNKNOWN;
    }

    private static boolean hit(String low, String[] words) {
        for (int i = 0; i < words.length; i++) if (low.indexOf(words[i]) >= 0) return true;
        return false;
    }

    /** The locale key for this kind's sentence. UNKNOWN has none: the engine's own words are the honest answer. */
    public static String key(int kind) {
        switch (kind) {
            case HOST_REFUSED: return "diag.host";
            case BYTES_MISMATCH: return "diag.bytes";
            case TRUNCATED: return "diag.truncated";
            case NO_NETWORK: return "diag.network";
            case NO_SPACE: return "diag.space";
            case STOPPED: return "diag.stopped";
            default: return "";
        }
    }

    /** A stable name for logs and records, so a saved failure can be read without the numbers beside it. */
    public static String code(int kind) {
        switch (kind) {
            case HOST_REFUSED: return "host-refused";
            case BYTES_MISMATCH: return "bytes-mismatch";
            case TRUNCATED: return "truncated";
            case NO_NETWORK: return "no-network";
            case NO_SPACE: return "no-space";
            case STOPPED: return "stopped";
            default: return "unknown";
        }
    }

    /** The sentence a person reads. UNKNOWN keeps the engine's own last line, which is all that is known. */
    public static String message(int kind, String raw, long promised, long got) {
        String k = key(kind);
        if (k.length() == 0) return ErrorText.say(raw);
        switch (kind) {
            case HOST_REFUSED: return L10n.t(k, ErrorText.pick(raw));
            case NO_NETWORK: return L10n.t(k, ErrorText.pick(raw));
            case BYTES_MISMATCH:
            case TRUNCATED: return L10n.t(k, Fmt.bytes(got), Fmt.bytes(promised));
            default: return L10n.t(k);
        }
    }
}
