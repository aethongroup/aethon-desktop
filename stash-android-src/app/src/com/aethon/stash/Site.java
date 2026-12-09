package com.aethon.stash;

public final class Site {
    public static final String YOUTUBE = "youtube";
    public static final String TIKTOK = "tiktok";
    public static final String INSTAGRAM = "instagram";
    public static final String FACEBOOK = "facebook";
    public static final String SMULE = "smule";
    public static final String OTHER = "other";

    public static String of(String url) {
        String u = url == null ? "" : url.toLowerCase(java.util.Locale.ROOT);
        if (u.contains("youtube.com") || u.contains("youtu.be") || u.contains("music.youtube.com")) return YOUTUBE;
        if (u.contains("tiktok.com")) return TIKTOK;
        if (u.contains("instagram.com") || u.contains("instagr.am")) return INSTAGRAM;
        if (u.contains("facebook.com") || u.contains("fb.watch") || u.contains("fb.com")) return FACEBOOK;
        if (u.contains("smule.com")) return SMULE;
        return OTHER;
    }

    public static String name(String site) {
        if (YOUTUBE.equals(site)) return "YouTube";
        if (TIKTOK.equals(site)) return "TikTok";
        if (INSTAGRAM.equals(site)) return "Instagram";
        if (FACEBOOK.equals(site)) return "Facebook";
        if (SMULE.equals(site)) return "Smule";
        return "";
    }

    /** Pulls the first http(s) URL out of arbitrary shared text, trimming trailing punctuation. */
    public static String extract(String text) {
        if (text == null) return "";
        String s = text.trim();
        int i = s.indexOf("http://");
        int j = s.indexOf("https://");
        int start = -1;
        if (i >= 0 && j >= 0) start = Math.min(i, j);
        else if (i >= 0) start = i;
        else if (j >= 0) start = j;
        if (start < 0) return "";
        int end = s.length();
        for (int k = start; k < s.length(); k++) {
            char ch = s.charAt(k);
            if (ch == ' ' || ch == '\n' || ch == '\t' || ch == '"' || ch == '<' || ch == '>') { end = k; break; }
        }
        String url = s.substring(start, end);
        while (url.length() > 0) {
            char last = url.charAt(url.length() - 1);
            if (last == '.' || last == ',' || last == ')' || last == ']' || last == ';') url = url.substring(0, url.length() - 1);
            else break;
        }
        return url;
    }

    public static boolean valid(String url) {
        return url != null && (url.startsWith("http://") || url.startsWith("https://")) && url.length() > 10;
    }
}
