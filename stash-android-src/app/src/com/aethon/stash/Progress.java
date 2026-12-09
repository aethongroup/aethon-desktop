package com.aethon.stash;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Parses yt-dlp / http progress lines. Pure logic, unit-tested on the JVM. */
public final class Progress {
    private static final Pattern PCT = Pattern.compile("\\[download\\]\\s+([0-9]+(?:\\.[0-9]+)?)%");
    private static final Pattern OF = Pattern.compile("of\\s+~?\\s*([0-9]+(?:\\.[0-9]+)?)\\s*([KMGTP]?i?B)");
    private static final Pattern ETA = Pattern.compile("ETA\\s+([0-9]+):([0-9]{2})(?::([0-9]{2}))?");
    private static final Pattern SPEED = Pattern.compile("at\\s+~?\\s*([0-9]+(?:\\.[0-9]+)?)\\s*([KMGTP]?i?B)/s");

    public static float percent(String line) {
        if (line == null) return -1f;
        Matcher m = PCT.matcher(line);
        if (!m.find()) return -1f;
        try { return Float.parseFloat(m.group(1)); } catch (Exception e) { return -1f; }
    }

    public static long totalBytes(String line) {
        if (line == null) return -1;
        Matcher m = OF.matcher(line);
        if (!m.find()) return -1;
        return toBytes(m.group(1), m.group(2));
    }

    public static long etaSeconds(String line) {
        if (line == null) return -1;
        Matcher m = ETA.matcher(line);
        if (!m.find()) return -1;
        try {
            int a = Integer.parseInt(m.group(1));
            int b = Integer.parseInt(m.group(2));
            if (m.group(3) != null) return a * 3600L + b * 60L + Integer.parseInt(m.group(3));
            return a * 60L + b;
        } catch (Exception e) { return -1; }
    }

    public static long speedBytes(String line) {
        if (line == null) return -1;
        Matcher m = SPEED.matcher(line);
        if (!m.find()) return -1;
        return toBytes(m.group(1), m.group(2));
    }

    static long toBytes(String num, String unit) {
        double v;
        try { v = Double.parseDouble(num); } catch (Exception e) { return -1; }
        String u = unit.toUpperCase(java.util.Locale.ROOT);
        if (u.startsWith("K")) v *= 1024;
        else if (u.startsWith("M")) v *= 1024 * 1024;
        else if (u.startsWith("G")) v *= 1024L * 1024 * 1024;
        else if (u.startsWith("T")) v *= 1024L * 1024 * 1024 * 1024;
        return (long) v;
    }

    /**
     * Which part of the work a line belongs to. The engine names its own stages, and a stage that
     * prints no percentage is still worth saying out loud: a conversion is not a download, and a
     * bar that claims 0% through one looks broken.
     */
    public static String phase(String line) {
        if (line == null) return "";
        if (line.contains("[ExtractAudio]") || line.contains("[Merger]") || line.contains("[VideoConvertor]")) return "converting";
        if (line.contains("[download]") || line.contains("[hlsnative]") || line.contains("[http]")) return "downloading";
        return "";
    }

    /** "[download] Destination: /path/file.mp4" -> path */
    public static String destination(String line) {
        if (line == null) return null;
        String k = "[download] Destination: ";
        int i = line.indexOf(k);
        if (i < 0) return null;
        return line.substring(i + k.length()).trim();
    }

    /** "[Merger] Merging formats into "/path/file.mp4"" -> path */
    public static String merged(String line) {
        if (line == null) return null;
        String k = "Merging formats into \"";
        int i = line.indexOf(k);
        if (i < 0) return null;
        int j = line.indexOf('"', i + k.length());
        if (j < 0) return null;
        return line.substring(i + k.length(), j).trim();
    }
}
