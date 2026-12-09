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
            s = s.substring(0, 78);
            int cut = s.lastIndexOf(' ');
            if (cut > 40) s = s.substring(0, cut);
            s = EDGE.matcher(s).replaceAll("");
        }
        if (s.length() == 0) s = "video";
        return s;
    }

    static String percentDecode(String s) {
        if (s.indexOf('%') < 0) return s;
        StringBuffer out = new StringBuffer();
        java.util.regex.Matcher m = PCT.matcher(s);
        int last = 0;
        boolean any = false;
        while (m.find()) {
            out.append(s, last, m.start());
            try {
                out.append((char) Integer.parseInt(m.group(1), 16));
                any = true;
            } catch (Exception e) {
                out.append(m.group(0));
            }
            last = m.end();
        }
        out.append(s.substring(last));
        if (!any) return s;
        String decoded = out.toString();
        // if the percent-decoding produced mojibake, keep the original
        if (decoded.indexOf('\uFFFD') >= 0) return s;
        return decoded;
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
