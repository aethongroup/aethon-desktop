package com.aethon.stash;

import java.util.regex.Pattern;

/** Turns the junk titles the sites return into clean, readable file names (Arabic kept as-is). */
public final class NameCleaner {
    private static final Pattern ZERO_WIDTH = Pattern.compile("[\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]");
    private static final Pattern UNSAFE = Pattern.compile("[\\\\/:*?\"<>|]");
    private static final Pattern ALLOWED = Pattern.compile("[^\\p{L}\\p{M}\\p{N} .\\-()\\[\\],&'+#]");
    private static final Pattern SPACES = Pattern.compile("[\\s\\u00A0]+");
    private static final Pattern DOTS = Pattern.compile("\\.{2,}");
    private static final Pattern EDGE = Pattern.compile("^[.\\-\\s]+|[.\\-\\s]+$");
    private static final Pattern PCT = Pattern.compile("%([0-9A-Fa-f]{2})");

    public static String clean(String raw) {
        if (raw == null) return "";
        String s = raw;
        s = s.replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'")
             .replace("&apos;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ");
        s = percentDecode(s);
        s = ZERO_WIDTH.matcher(s).replaceAll("");
        s = UNSAFE.matcher(s).replaceAll(" ");
        s = ALLOWED.matcher(s).replaceAll(" ");
        s = SPACES.matcher(s).replaceAll(" ");
        s = DOTS.matcher(s).replaceAll(".");
        s = EDGE.matcher(s).replaceAll("");
        if (s.length() > 78) {
            int end = 78;
            if (Character.isHighSurrogate(s.charAt(end - 1))) end--;
            s = s.substring(0, end);
            int cut = s.lastIndexOf(' ');
            if (cut > 40) s = s.substring(0, cut);
            s = EDGE.matcher(s).replaceAll("");
        }
        s = limitBytes(s, MAX_BYTES);
        if (s.length() == 0) s = "video";
        return s;
    }

    /**
     * Decodes %XX the way a URL means it: runs of escapes are bytes of one UTF-8 text, so %D8%A7 is one Arabic
     * letter and not two Latin-1 ones. A run that is not valid UTF-8 is left exactly as it was written.
     */
    static String percentDecode(String s) {
        if (s.indexOf('%') < 0) return s;
        StringBuilder out = new StringBuilder();
        boolean any = false;
        int i = 0, n = s.length();
        while (i < n) {
            char ch = s.charAt(i);
            if (ch == '%' && hex2(s, i)) {
                int j = i;
                java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
                while (j < n && s.charAt(j) == '%' && hex2(s, j)) {
                    bytes.write(Integer.parseInt(s.substring(j + 1, j + 3), 16));
                    j += 3;
                }
                String run = s.substring(i, j);
                String decoded = utf8(bytes.toByteArray());
                if (decoded != null) { out.append(decoded); any = true; } else out.append(run);
                i = j;
            } else {
                out.append(ch);
                i++;
            }
        }
        return any ? out.toString() : s;
    }

    private static boolean hex2(String s, int i) {
        if (i + 2 >= s.length()) return false;
        char a = s.charAt(i + 1), b = s.charAt(i + 2);
        return isHex(a) && isHex(b);
    }

    private static boolean isHex(char c) {
        return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
    }

    private static String utf8(byte[] b) {
        try {
            java.nio.charset.CharsetDecoder d = java.nio.charset.Charset.forName("UTF-8").newDecoder()
                    .onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
                    .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT);
            return d.decode(java.nio.ByteBuffer.wrap(b)).toString();
        } catch (Exception e) { return null; }
    }

    /**
     * A file name is limited in bytes, not letters: 255 on Android, and the engine adds its own suffix while it works
     * (".f137.mp4.part"). Three-byte scripts hit that at about seventy letters, so the name keeps to this budget.
     */
    static final int MAX_BYTES = 200;

    static String limitBytes(String s, int max) {
        try {
            if (s.getBytes("UTF-8").length <= max) return s;
            int end = s.length();
            while (end > 0 && s.substring(0, end).getBytes("UTF-8").length > max) {
                end--;
                if (end > 0 && Character.isHighSurrogate(s.charAt(end - 1))) end--;
            }
            String t = s.substring(0, end);
            int cut = t.lastIndexOf(' ');
            if (cut > 20) t = t.substring(0, cut);
            return EDGE.matcher(t).replaceAll("");
        } catch (java.io.UnsupportedEncodingException e) { return s; }
    }

    /** The name without a media extension the source already put on it. */
    public static String stripExt(String name) {
        if (name == null) return "";
        int i = name.lastIndexOf('.');
        if (i <= 0 || name.length() - i > 6) return name;
        String e = name.substring(i + 1).toLowerCase(java.util.Locale.ROOT);
        for (int k = 0; k < e.length(); k++) if (!Character.isLetterOrDigit(e.charAt(k))) return name;
        return name.substring(0, i);
    }

    /** Adds the quality tag and avoids collisions: "Name [1080p] (2)" */
    public static String withTag(String base, String tag) {
        String s = base;
        if (tag != null && tag.length() > 0 && !s.toLowerCase(java.util.Locale.ROOT).contains(tag.toLowerCase(java.util.Locale.ROOT))) {
            s = s + " [" + tag + "]";
        }
        return s;
    }

    public static String uniqueName(java.io.File dir, String base, String ext) {
        String e = (ext == null || ext.length() == 0) ? "" : (ext.startsWith(".") ? ext : "." + ext);
        String name = base + e;
        int n = 1;
        while (new java.io.File(dir, name).exists() && n < 500) {
            n++;
            name = base + " (" + n + ")" + e;
        }
        return name;
    }
}
