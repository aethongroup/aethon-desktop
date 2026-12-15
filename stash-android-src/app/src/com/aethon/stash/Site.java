package com.aethon.stash;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class Site {
    public static final String YOUTUBE = "youtube";
    public static final String TIKTOK = "tiktok";
    public static final String INSTAGRAM = "instagram";
    public static final String FACEBOOK = "facebook";
    public static final String SMULE = "smule";
    public static final String OTHER = "other";

    /** The host of a link, lower case, without port or credentials. Empty when there is none. */
    static String hostOf(String url) {
        if (url == null) return "";
        String s = url.trim();
        int i = s.indexOf("://");
        if (i >= 0) s = s.substring(i + 3);
        int end = s.length();
        for (int k = 0; k < s.length(); k++) {
            char ch = s.charAt(k);
            if (ch == '/' || ch == '?' || ch == '#') { end = k; break; }
        }
        s = s.substring(0, end);
        int at = s.lastIndexOf('@');
        if (at >= 0) s = s.substring(at + 1);
        int colon = s.indexOf(':');
        if (colon >= 0) s = s.substring(0, colon);
        return s.toLowerCase(Locale.ROOT);
    }

    private static boolean hostIs(String host, String domain) {
        return host.equals(domain) || host.endsWith("." + domain);
    }

    /** Decided by the host, never by a word that happens to appear somewhere in the link. */
    public static String of(String url) {
        String h = hostOf(url);
        if (h.length() == 0) return OTHER;
        if (hostIs(h, "youtube.com") || hostIs(h, "youtu.be")) return YOUTUBE;
        if (hostIs(h, "tiktok.com")) return TIKTOK;
        if (hostIs(h, "instagram.com") || hostIs(h, "instagr.am")) return INSTAGRAM;
        if (hostIs(h, "facebook.com") || hostIs(h, "fb.watch") || hostIs(h, "fb.com")) return FACEBOOK;
        if (hostIs(h, "smule.com")) return SMULE;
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

    private static int startOf(String s, int from) {
        int i = s.indexOf("http://", from);
        int j = s.indexOf("https://", from);
        if (i >= 0 && j >= 0) return Math.min(i, j);
        return i >= 0 ? i : j;
    }

    private static String cut(String s, int start) {
        int end = s.length();
        for (int k = start; k < s.length(); k++) {
            char ch = s.charAt(k);
            if (Character.isWhitespace(ch) || ch == '\u00A0' || ch == '"' || ch == '<' || ch == '>') { end = k; break; }
        }
        String url = s.substring(start, end);
        while (url.length() > 0) {
            char last = url.charAt(url.length() - 1);
            if (last == '.' || last == ',' || last == ')' || last == ']' || last == ';' || last == '!' || last == '?'
                    || last == ':' || last == '\'' || last == '}' || last == '\u201D' || last == '\u2019' || last == '\u2026') {
                url = url.substring(0, url.length() - 1);
            } else break;
        }
        return url;
    }

    /** Pulls the first http(s) URL out of arbitrary shared text, trimming trailing punctuation. */
    public static String extract(String text) {
        if (text == null) return "";
        String s = text.trim();
        int start = startOf(s, 0);
        if (start < 0) return "";
        return cut(s, start);
    }

    /** Every distinct http(s) link in the text, in the order they appear. */
    public static List<String> extractAll(String text) {
        List<String> out = new ArrayList<String>();
        if (text == null) return out;
        String s = text.trim();
        int from = 0;
        while (from < s.length()) {
            int start = startOf(s, from);
            if (start < 0) break;
            String url = cut(s, start);
            int advance = Math.max(url.length(), 1);
            if (valid(url) && !out.contains(url)) out.add(url);
            from = start + advance;
        }
        return out;
    }

    public static boolean valid(String url) {
        return url != null && (url.startsWith("http://") || url.startsWith("https://")) && url.length() > 10;
    }
}
