package com.aethon.stash;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Playlists and batches without Android: what counts as a playlist link, how the engine's flat listing is
 * read, and the format rows a batch uses when it cannot probe every item.
 */
public final class PlaylistLogic {
    public static final class Item {
        public String id = "";
        public String title = "";
        public String url = "";
        public String duration = "";
        public boolean on = true;
    }

    /** The field order the engine is asked to print, tab separated, one entry per line. */
    public static final String PRINT = "%(id)s\t%(title)s\t%(url)s\t%(duration_string)s";

    /** A link that names a whole playlist and no single video in it. */
    public static boolean isPlaylistUrl(String url) {
        if (url == null) return false;
        String u = url.toLowerCase(Locale.ROOT);
        if (!(u.contains("youtube.com") || u.contains("music.youtube.com"))) return false;
        if (u.contains("/playlist")) return u.contains("list=");
        boolean hasList = u.contains("list=");
        boolean hasVideo = u.contains("v=") || u.contains("youtu.be/");
        return hasList && !hasVideo;
    }

    /** True when the link has both a video and a list, so the person decides which one they meant. */
    public static boolean isVideoInPlaylist(String url) {
        if (url == null) return false;
        String u = url.toLowerCase(Locale.ROOT);
        if (!(u.contains("youtube.com") || u.contains("youtu.be"))) return false;
        return u.contains("list=") && (u.contains("v=") || u.contains("youtu.be/")) && !u.contains("/playlist");
    }

    /** The playlist link for a video link that carries a list id; the link itself when there is none. */
    public static String listUrl(String url) {
        if (url == null) return "";
        int i = url.indexOf("list=");
        if (i < 0) return url;
        int j = i + 5;
        while (j < url.length()) {
            char ch = url.charAt(j);
            if (!(Character.isLetterOrDigit(ch) || ch == '_' || ch == '-')) break;
            j++;
        }
        String id = url.substring(i + 5, j);
        return id.length() == 0 ? url : "https://www.youtube.com/playlist?list=" + id;
    }

    /** Reads the flat listing. Lines that do not carry an id and a link are ignored. */
    public static List<Item> parse(String out) {
        List<Item> items = new ArrayList<Item>();
        if (out == null) return items;
        String[] lines = out.split("\\r?\\n");
        java.util.HashSet<String> seen = new java.util.HashSet<String>();
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i];
            if (line.indexOf('\t') < 0) continue;
            String[] f = line.split("\t", -1);
            if (f.length < 3) continue;
            Item it = new Item();
            it.id = clean(f[0]);
            it.title = clean(f[1]);
            it.url = clean(f[2]);
            it.duration = f.length > 3 ? clean(f[3]) : "";
            if (!Site.valid(it.url)) continue;
            if (!seen.add(it.url)) continue;
            items.add(it);
        }
        return items;
    }

    private static String clean(String s) {
        if (s == null) return "";
        String t = s.trim();
        return "NA".equals(t) || "None".equals(t) ? "" : t;
    }

    public static int selected(List<Item> items) {
        int n = 0;
        for (int i = 0; i < items.size(); i++) if (items.get(i).on) n++;
        return n;
    }

    /** What a batch asks the engine for, as a plain description Plan.Option is built from. */
    public static final String P_BEST = "best", P_720 = "720", P_480 = "480", P_AUDIO = "audio";

    public static String videoFormat(String preset, boolean ffmpeg) {
        int h = P_720.equals(preset) ? 720 : P_480.equals(preset) ? 480 : 1080;
        if (ffmpeg) return "bestvideo[height<=" + h + "]+bestaudio/best[height<=" + h + "]/best";
        // Without ffmpeg a pair cannot be joined here without probing each item, so ask for one finished file.
        return "best[height<=" + Math.min(h, 720) + "]/best";
    }
}
