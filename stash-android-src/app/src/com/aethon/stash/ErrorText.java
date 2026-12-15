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
}
