package com.aethon.stash;

/**
 * Picks the line of an engine failure that a person should read.
 *
 * The engine's stderr can carry many lines: debug output, warnings, and finally the "ERROR:" line that
 * says what actually went wrong. The first line is almost never that one, so the last ERROR line wins.
 * Pure logic, no Android.
 */
public final class ErrorText {
    public static String pick(String raw) {
        if (raw == null) return "";
        String[] lines = raw.split("\\r?\\n");
        String lastError = null;
        String lastPlain = null;
        for (int i = 0; i < lines.length; i++) {
            String s = lines[i].trim();
            if (s.length() == 0) continue;
            if (s.startsWith("ERROR:")) lastError = s.substring(6).trim();
            else if (s.startsWith("[debug]") || s.startsWith("WARNING:") || s.startsWith("[download]")) continue;
            else lastPlain = s;
        }
        String out = lastError != null ? lastError : (lastPlain != null ? lastPlain : raw.trim());
        if (out.length() > 400) out = out.substring(0, 397) + "...";
        return out;
    }

    /**
     * The message key a person should read for this failure, or "" when the engine's own sentence is the
     * honest answer. Pure logic, so the strings stay in the locale files: the UI asks for the key and looks
     * it up. Two of these are not the app's fault and must not read like it - a site that refuses a shared
     * network, and a site that wants a signed-in visitor - because the person's own phone may well succeed
     * where a runner cannot, and if it does not they need to read why.
     */
    public static String key(String raw) {
        if (raw == null) return "";
        String low = raw.toLowerCase(java.util.Locale.ROOT);
        if (low.contains("not a bot") || low.contains("sign in to confirm") || low.contains("confirm you")) {
            return "err_bot";
        }
        if (low.contains("empty media response") || low.contains("login required")
                || low.contains("--cookies") || low.contains("requires authentication")
                || low.contains("rate-limit reached") || low.contains("http error 401")
                || low.contains("http error 403")) {
            return "err_login";
        }
        if (low.contains("video unavailable") || low.contains("private video")
                || low.contains("this video is not available") || low.contains("http error 404")) {
            return "err_unavailable";
        }
        return "";
    }

    /**
     * The sentence a person reads for this failure: the translated one when the failure is about the site,
     * and the engine's own last ERROR line when it is not. One place decides that, so the download path and
     * its test cannot disagree about which words reach the screen. A refusal that maps to no key must still
     * say something - an empty queue row is the failure this replaces.
     */
    public static String say(String raw) {
        String k = key(raw);
        if (k.length() > 0) {
            String s = L10n.t(k);
            if (s != null && s.length() > 0 && !s.equals(k)) return s;
        }
        return pick(raw);
    }

    /**
     * The sentence a person sees when a step fails, with the reason attached.
     *
     * A message that says only "the update failed" tells the person that something went wrong and nothing
     * about what, and leaves the reason in a log line they will never read. A cause with no message of its own
     * still names its class, so the sentence can be vague but it can never be empty.
     */
    public static String withReason(String base, Throwable t) {
        if (t == null) return base;
        String m = t.getMessage();
        String why = t.getClass().getSimpleName() + (m == null || m.length() == 0 ? "" : ": " + m);
        return base + " (" + why + ")";
    }
}
