package com.aethon.stash;

/**
 * What a file is, decided once and in one place.
 *
 * The old library asked "is this a video" with a five-extension test and then used a different test for
 * the icon, so a .mkv could be a video to the player and a folder to the list. A kind is a fact about a
 * file, so it is computed here from the two things a file actually carries: its name and, when the system
 * supplies one, its mime type. The mime type wins when it is present and specific, because it is what the
 * system indexed, and the name is the fallback for the files this app wrote itself.
 *
 * No Android type appears in this class: the unit tests run it on a plain JVM.
 */
public final class MediaKind {
    public static final int VIDEO = 0, AUDIO = 1, IMAGE = 2, DOCUMENT = 3, OTHER = 4;
    public static final int COUNT = 5;

    private MediaKind() { }

    private static final String[] VIDEO_EXT = {"mp4", "mkv", "webm", "mov", "3gp", "m4v", "avi", "flv", "ts", "m2ts", "ogv"};
    private static final String[] AUDIO_EXT = {"mp3", "m4a", "aac", "opus", "ogg", "oga", "wav", "flac", "amr", "wma", "mka"};
    private static final String[] IMAGE_EXT = {"jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp", "avif", "tif", "tiff"};
    private static final String[] DOC_EXT = {"pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "rtf",
            "csv", "json", "xml", "epub", "srt", "vtt", "ass", "ssa", "html", "htm"};

    /** The extension, lowercased, without the dot. Empty when the name has none. */
    public static String ext(String name) {
        if (name == null) return "";
        int i = name.lastIndexOf('.');
        if (i <= 0 || i == name.length() - 1) return "";
        return name.substring(i + 1).toLowerCase(java.util.Locale.ROOT);
    }

    private static boolean in(String[] set, String v) {
        for (int i = 0; i < set.length; i++) if (set[i].equals(v)) return true;
        return false;
    }

    /**
     * The kind of a file.
     *
     * A mime type is trusted only when it is specific: "video/mp4" names a video, but "application/octet-stream"
     * names nothing and would make every such file OTHER, including the .mp4 the app just downloaded. So the
     * generic types fall through to the extension, and the extension is the last word.
     */
    public static int of(String name, String mime) {
        String m = mime == null ? "" : mime.trim().toLowerCase(java.util.Locale.ROOT);
        if (m.startsWith("video/")) return VIDEO;
        if (m.startsWith("audio/")) return AUDIO;
        if (m.startsWith("image/")) return IMAGE;
        if (m.startsWith("text/")) return DOCUMENT;
        if (m.equals("application/pdf") || m.equals("application/epub+zip") || m.equals("application/msword")
                || m.equals("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
                || m.equals("application/vnd.ms-excel")
                || m.equals("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                || m.equals("application/vnd.ms-powerpoint")
                || m.equals("application/vnd.openxmlformats-officedocument.presentationml.presentation")
                || m.equals("application/rtf") || m.equals("application/json")) return DOCUMENT;

        String e = ext(name);
        if (in(VIDEO_EXT, e)) return VIDEO;
        if (in(AUDIO_EXT, e)) return AUDIO;
        if (in(IMAGE_EXT, e)) return IMAGE;
        if (in(DOC_EXT, e)) return DOCUMENT;
        return OTHER;
    }

    /** A stable word for a kind, used as a translation key and in saved records. */
    public static String key(int kind) {
        switch (kind) {
            case VIDEO: return "video";
            case AUDIO: return "audio";
            case IMAGE: return "image";
            case DOCUMENT: return "document";
            default: return "other";
        }
    }

    /** The kind a saved record named, or OTHER for a word this build does not know. */
    public static int parse(String key) {
        if ("video".equals(key)) return VIDEO;
        if ("audio".equals(key)) return AUDIO;
        if ("image".equals(key)) return IMAGE;
        if ("document".equals(key)) return DOCUMENT;
        return OTHER;
    }
}
