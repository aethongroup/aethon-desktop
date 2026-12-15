package com.aethon.stash;

import com.yausername.youtubedl_android.mapper.VideoFormat;
import com.yausername.youtubedl_android.mapper.VideoInfo;

import java.util.ArrayList;
import java.util.List;

/** Turns the extractor's format table into the rows a person chooses from. */
public final class Plan {
    public static class Option {
        public String label = "";
        public String tag = "";
        public String format = "";
        public String container = "";
        public String audioFormat = "";
        public long approxBytes = 0;
        public boolean audio = false;
        public boolean merge = false;
        public String videoFormat = "";
        public int height = 0;
        public int kbps = 0;
    }

    private static final int[] HEIGHTS = {2160, 1440, 1080, 720, 480, 360, 240, 144};

    public static List<Option> options(VideoInfo info) { return options(info, Engine.ffmpegAvailable()); }

    /** The gate is a parameter so the rule can be tested off the phone. */
    public static List<Option> options(VideoInfo info, boolean ffmpeg) {
        List<Option> out = new ArrayList<Option>();
        List<VideoFormat> formats = info == null ? null : info.getFormats();
        if (formats == null) formats = new ArrayList<VideoFormat>();

        // A direct file reports no height and no codec at all. The only honest request for it is
        // its own format id: an expression like bestvideo+bestaudio asks for streams the source
        // does not have, and the engine refuses it with "Requested format is not available".
        Option whole = wholeFile(formats);
        if (whole != null) out.add(whole);
        boolean audio = hasAudio(formats);

        // A tall video (Shorts, Reels, TikTok) is 1080 wide and 1920 high. Its quality is its short side,
        // and the engine filters on width for it, so a row is matched and requested by that side.
        boolean portrait = portraitOf(formats);
        String dim = portrait ? "width" : "height";

        if (!ffmpeg) {
            // No ffmpeg binary. A height served as separate video and audio streams is still
            // reachable: download both and join the tracks with the platform muxer, which copies
            // them. A height served as one finished file needs nothing at all.
            for (int i = 0; i < HEIGHTS.length; i++) {
                boolean videoOnly = false, single = false;
                long vSize = 0, sSize = 0;
                int cap = 0;
                for (int k = 0; k < formats.size(); k++) {
                    VideoFormat f = formats.get(k);
                    if (f == null || !isVideo(f)) continue;
                    int s = shortSide(f, portrait);
                    if (tierIndex(s) != i) continue;
                    if (s > cap) cap = s;
                    long sz = f.getFileSize() > 0 ? f.getFileSize() : f.getFileSizeApproximate();
                    String a = f.getAcodec();
                    if (a == null || "none".equals(a)) {
                        videoOnly = true;
                        if (sz > vSize) vSize = sz;
                    } else if (!isAudioOnly(f)) {
                        single = true;
                        if (sz > sSize) sSize = sz;
                    }
                }
                if (!videoOnly && !single) continue;
                Option o = new Option();
                o.height = cap; o.tag = cap + "p"; o.label = cap + "p";
                o.container = "mp4";
                if (single) {
                    o.format = "best[" + dim + "<=" + cap + "]/best";
                    o.approxBytes = sSize;
                } else if (!audio) {
                    // Nothing to join the video to: ask for the video stream itself, not a pair.
                    o.format = "bestvideo[" + dim + "<=" + cap + "]/best";
                    o.approxBytes = vSize;
                } else {
                    o.merge = true;
                    o.videoFormat = "bestvideo[" + dim + "<=" + cap + "][ext=mp4]/bestvideo[" + dim + "<=" + cap + "]";
                    o.audioFormat = "bestaudio[ext=m4a]/bestaudio";
                    o.format = o.videoFormat;
                    o.approxBytes = vSize + approxAudio(formats, 128);
                }
                out.add(o);
            }
            if (out.isEmpty()) {
                Option o = new Option();
                o.tag = "best"; o.label = "Best"; o.container = "mp4"; o.format = "best/bestvideo+bestaudio";
                out.add(o);
            }
            if (audio) {
                Option a = audioOption(formats, false);
                if (a != null) out.add(a);
            }
            return out;
        }

        for (int i = 0; i < HEIGHTS.length; i++) {
            long vSize = 0;
            boolean has = false;
            long bestAudio = 0;
            int cap = 0;
            for (int k = 0; k < formats.size(); k++) {
                VideoFormat f = formats.get(k);
                if (f == null || !isVideo(f)) continue;
                int s = shortSide(f, portrait);
                if (tierIndex(s) != i) continue;
                has = true;
                if (s > cap) cap = s;
                long sz = f.getFileSize() > 0 ? f.getFileSize() : f.getFileSizeApproximate();
                if (sz > vSize) vSize = sz;
            }
            if (!has) continue;
            for (int k = 0; k < formats.size(); k++) {
                VideoFormat f = formats.get(k);
                if (f == null) continue;
                if (isAudioOnly(f)) {
                    long s = f.getFileSize() > 0 ? f.getFileSize() : f.getFileSizeApproximate();
                    if (s > bestAudio) bestAudio = s;
                }
            }
            Option o = new Option();
            o.height = cap;
            o.tag = cap + "p";
            o.label = cap + "p";
            o.container = "mp4";
            o.format = "bestvideo[" + dim + "<=" + cap + "]+bestaudio/best[" + dim + "<=" + cap + "]/best";
            o.approxBytes = vSize > 0 ? vSize + Math.max(bestAudio, 0) : 0;
            out.add(o);
        }
        if (out.isEmpty()) {
            Option o = new Option();
            o.tag = "best"; o.label = "Best"; o.container = "mp4"; o.format = "best/bestvideo+bestaudio";
            out.add(o);
        }

        if (audio) {
            // Two audio choices when conversion is available: the untouched M4A stream and an MP3
            // conversion. Which one comes first is decided by what the site actually serves, so the
            // copy is the default when the source is already m4a - converting it would lose quality
            // for nothing.
            Option mp3 = audioOption(formats, ffmpeg);
            Option m4a = ffmpeg ? m4aOption(formats) : null;
            java.util.List<String> order = audioOrder(bestAudioExt(formats));
            for (int i = 0; i < order.size(); i++) {
                if ("M4A".equals(order.get(i))) { if (m4a != null) out.add(m4a); }
                else if (mp3 != null) out.add(mp3);
            }
        }
        return out;
    }

    /** The width the extractor reported, read without depending on the mapper class having the getter. */
    private static java.lang.reflect.Method widthGetter;
    private static boolean widthTried = false;

    static int widthOf(VideoFormat f) {
        try {
            if (!widthTried) {
                widthTried = true;
                try { widthGetter = VideoFormat.class.getMethod("getWidth"); } catch (Throwable t) { widthGetter = null; }
            }
            if (widthGetter == null || f == null) return 0;
            Object v = widthGetter.invoke(f);
            return v instanceof Number ? ((Number) v).intValue() : 0;
        } catch (Throwable t) { return 0; }
    }

    /** True when most of the sized video streams are taller than wide. Unknown widths count as not tall. */
    static boolean portraitOf(List<VideoFormat> formats) {
        int tall = 0, wide = 0;
        for (int k = 0; k < formats.size(); k++) {
            VideoFormat f = formats.get(k);
            if (f == null) continue;
            int w = widthOf(f), h = f.getHeight();
            if (w <= 0 || h <= 0) continue;
            if (w < h) tall++; else wide++;
        }
        return tall > wide;
    }

    /** The side that names the quality: the height of a wide video, the width of a tall one. */
    static int shortSide(VideoFormat f, boolean portrait) {
        return portrait ? widthOf(f) : f.getHeight();
    }

    /** Which row a stream belongs to: the largest standard step it reaches, within a few pixels. */
    static int tierIndex(int side) {
        for (int i = 0; i < HEIGHTS.length; i++) if (side >= HEIGHTS[i] - 16) return i;
        return -1;
    }

    /**
     * The audio-only row.
     *
     * With ffmpeg it is MP3, converted. Without ffmpeg nothing is converted, so the row has to
     * name the container the source actually has: an M4A row that lands an Opus file gives the
     * person a file that will not play.
     */
    /** The untouched audio stream as a file of its own. */
    static Option m4aOption(List<VideoFormat> formats) {
        Option m4a = new Option();
        m4a.audio = true; m4a.tag = "M4A"; m4a.label = "M4A"; m4a.container = "m4a";
        m4a.format = "bestaudio[ext=m4a]/bestaudio/best"; m4a.audioFormat = "m4a";
        m4a.approxBytes = approxAudio(formats, 128);
        return m4a;
    }

    /** True when the site already serves the audio as m4a, so the copy is the honest first choice. */
    public static boolean preferM4a(String ext) {
        return ext != null && "m4a".equals(ext.trim().toLowerCase(java.util.Locale.ROOT));
    }

    /** The order the two audio choices appear in: the copy first when the source is already m4a. */
    public static java.util.List<String> audioOrder(String bestAudioExt) {
        java.util.List<String> out = new java.util.ArrayList<String>();
        if (preferM4a(bestAudioExt)) { out.add("M4A"); out.add("MP3"); }
        else { out.add("MP3"); out.add("M4A"); }
        return out;
    }

    /** The container of the biggest audio-only stream the site offers, or "" when there is none. */
    public static String bestAudioExt(List<VideoFormat> formats) {
        if (formats == null) return "";
        String best = "";
        long bestSize = -1;
        for (int i = 0; i < formats.size(); i++) {
            VideoFormat f = formats.get(i);
            if (f == null || !isAudioOnly(f)) continue;
            long s = f.getFileSize() > 0 ? f.getFileSize() : f.getFileSizeApproximate();
            if (s > bestSize) {
                bestSize = s;
                best = f.getExt() == null ? "" : f.getExt();
            }
        }
        return best;
    }

    static Option audioOption(List<VideoFormat> formats, boolean ffmpeg) {
        Option o = new Option();
        o.audio = true;
        if (ffmpeg) {
            o.tag = "MP3"; o.label = "MP3"; o.container = "mp3";
            o.format = "bestaudio/best"; o.audioFormat = "mp3"; o.kbps = 192;
            o.approxBytes = approxAudio(formats, 192);
            return o;
        }
        String best = null;
        int bestScore = 0;
        for (int k = 0; k < formats.size(); k++) {
            VideoFormat f = formats.get(k);
            if (f == null || !isAudioOnly(f)) continue;
            String e = f.getExt() == null ? "" : f.getExt().toLowerCase();
            int score = audioScore(e);
            if (score > bestScore) { bestScore = score; best = e; }
        }
        if (best == null) {
            // No audio-only stream in the source, and no ffmpeg to extract one with: an audio row
            // here would ask the engine for a stream the file does not have.
            return null;
        }
        o.format = "bestaudio[ext=" + best + "]/bestaudio";
        if ("m4a".equals(best) || "aac".equals(best)) { o.tag = "M4A"; o.label = "M4A"; o.container = "m4a"; }
        else if ("mp3".equals(best)) { o.tag = "MP3"; o.label = "MP3"; o.container = "mp3"; }
        else if ("opus".equals(best) || "webm".equals(best)) { o.tag = "OPUS"; o.label = "Opus"; o.container = "opus"; }
        else { o.tag = best.toUpperCase(); o.label = best.toUpperCase(); o.container = best; }
        o.approxBytes = approxAudio(formats, 128);
        return o;
    }

    /** Which audio container plays on any phone: AAC first, then MP3, then Opus. */
    public static int audioScore(String ext) {
        if ("m4a".equals(ext) || "aac".equals(ext)) return 3;
        if ("mp3".equals(ext)) return 2;
        if ("webm".equals(ext) || "opus".equals(ext) || "ogg".equals(ext) || "oga".equals(ext)) return 1;
        return 0;
    }

    static long approxAudio(List<VideoFormat> formats, int kbps) {
        for (int k = 0; k < formats.size(); k++) {
            VideoFormat f = formats.get(k);
            if (f == null || !isAudioOnly(f)) continue;
            long s = f.getFileSize() > 0 ? f.getFileSize() : f.getFileSizeApproximate();
            if (s > 0) return s;
        }
        return 0;
    }

    /**
     * A source that is one finished file, not a menu of streams.
     *
     * The generic extractor answers with a single format: no height, no vcodec, no acodec, just an
     * id and an ext. The row for it asks for that id, because anything else is a request for
     * streams that are not there.
     */
    static Option wholeFile(List<VideoFormat> formats) {
        for (int k = 0; k < formats.size(); k++) {
            VideoFormat f = formats.get(k);
            if (f != null && f.getHeight() > 0) return null; // a real stream list, not a bare file
        }
        for (int k = 0; k < formats.size(); k++) {
            VideoFormat f = formats.get(k);
            if (f == null) continue;
            if (f.getHeight() > 0) continue;
            if (f.getVcodec() != null || f.getAcodec() != null) continue; // codecs known: not a bare file
            String id = f.getFormatId();
            String ext = f.getExt() == null ? "" : f.getExt().toLowerCase(java.util.Locale.ROOT);
            if (id == null || id.length() == 0 || ext.length() == 0) continue;
            Option o = new Option();
            o.tag = ext.toUpperCase(java.util.Locale.ROOT);
            o.label = o.tag;
            o.container = ext;
            o.format = id;
            o.approxBytes = f.getFileSize() > 0 ? f.getFileSize() : f.getFileSizeApproximate();
            return o;
        }
        return null;
    }

    /** How many of the source's formats carry audio at all, separate or inside one file. */
    public static int audioFormatCount(List<VideoFormat> formats) {
        if (formats == null) return 0;
        int n = 0;
        for (int k = 0; k < formats.size(); k++) {
            VideoFormat f = formats.get(k);
            if (f == null) continue;
            if (isAudioOnly(f)) { n++; continue; }
            String a = f.getAcodec();
            if (a != null && !"none".equals(a)) n++;
        }
        return n;
    }

    /** Whether the source carries any audio at all, separate or inside one file. */
    static boolean hasAudio(List<VideoFormat> formats) {
        return audioFormatCount(formats) > 0;
    }

    static boolean isVideo(VideoFormat f) {
        String v = f.getVcodec();
        if (f.getHeight() <= 0) return false;
        // some extractors (archive.org, direct files) report no codec at all
        return v == null || !"none".equals(v);
    }

    static boolean isAudioOnly(VideoFormat f) {
        String v = f.getVcodec();
        String a = f.getAcodec();
        boolean noVideo = v == null || "none".equals(v);
        boolean hasAudio = a != null && !"none".equals(a);
        return noVideo && hasAudio;
    }
}
