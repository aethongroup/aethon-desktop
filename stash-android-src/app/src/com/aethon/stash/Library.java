package com.aethon.stash;

import android.content.Context;
import android.os.Environment;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public final class Library {
    public static final int BY_DATE = 0, BY_NAME = 1, BY_SIZE = 2, BY_TYPE = 3;

    public static File root(Context c) {
        String custom = Prefs.folder(c);
        if (custom != null && custom.length() > 0) {
            File f = new File(custom);
            if (f.exists() || f.mkdirs()) return f;
        }
        File pub = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "STASH");
        if (pub.exists() || pub.mkdirs()) return pub;
        File app = c.getExternalFilesDir("Downloads");
        if (app == null) app = c.getFilesDir();
        if (!app.exists()) app.mkdirs();
        return app;
    }

    /** The folder as a person would say it, for the empty state. */
    public static String displayPath(Context c) {
        File r = root(c);
        String p = r.getAbsolutePath();
        if (p.endsWith("/Download/STASH")) return "Downloads/STASH";
        return p;
    }

    public static boolean inPublic(Context c) {
        String custom = Prefs.folder(c);
        if (custom != null && custom.length() > 0) return true;
        File pub = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "STASH");
        return pub.exists() && pub.canWrite();
    }

    /**
     * Whether a name belongs in the library. One rule, used by the folder listing and by the index, because two
     * copies of this test is how a file ends up in one list and not the other.
     */
    public static boolean visible(String name) {
        if (name == null || name.length() == 0 || name.startsWith(".")) return false;
        return !(name.endsWith(".part") || name.endsWith(".ytdl") || name.endsWith(".temp"));
    }

    public static List<File> files(File dir, int sort, boolean desc) {
        List<File> out = new ArrayList<File>();
        File[] fs = dir == null ? null : dir.listFiles();
        if (fs != null) for (int i = 0; i < fs.length; i++) {
            if (!visible(fs[i].getName())) continue;
            out.add(fs[i]);
        }
        final int s = sort;
        Collections.sort(out, new Comparator<File>() {
            public int compare(File a, File b) {
                if (s == BY_NAME) return a.getName().compareToIgnoreCase(b.getName());
                if (s == BY_SIZE) return Long.compare(b.length(), a.length());
                if (s == BY_TYPE) {
                    int c = ext(a).compareTo(ext(b));
                    if (c != 0) return c;
                    return a.getName().compareToIgnoreCase(b.getName());
                }
                return Long.compare(b.lastModified(), a.lastModified());
            }
        });
        if (desc) Collections.reverse(out);
        return out;
    }

    public static String ext(File f) {
        String n = f.getName();
        int i = n.lastIndexOf('.');
        return i > 0 ? n.substring(i + 1).toLowerCase(java.util.Locale.ROOT) : "";
    }

    public static boolean isVideo(File f) {
        String e = ext(f);
        return "mp4".equals(e) || "mkv".equals(e) || "webm".equals(e) || "mov".equals(e) || "3gp".equals(e) || "m4v".equals(e);
    }

    public static boolean isAudio(File f) {
        String e = ext(f);
        return "mp3".equals(e) || "m4a".equals(e) || "aac".equals(e) || "opus".equals(e) || "ogg".equals(e) || "wav".equals(e) || "flac".equals(e);
    }

    public static boolean isImage(File f) {
        String e = ext(f);
        return "jpg".equals(e) || "jpeg".equals(e) || "png".equals(e) || "webp".equals(e) || "gif".equals(e);
    }

    public static long size(File dir) {
        long n = 0;
        File[] fs = dir.listFiles();
        if (fs != null) for (int i = 0; i < fs.length; i++) n += fs[i].isDirectory() ? size(fs[i]) : fs[i].length();
        return n;
    }

    public static File sub(Context c, String name) {
        File f = new File(root(c), name);
        if (!f.exists()) f.mkdirs();
        return f;
    }

    /**
     * Deletes one file, and refuses a directory.
     *
     * The refusal is the point. This used to walk a directory recursively, and the library's delete button
     * is offered over a list that includes whatever folders are in the download folder - so a folder of the
     * person's own files inside Download/STASH went with one confirmation that named a single item. Nothing
     * of the app's own is refused here: STASH creates no folder in the library.
     */
    public static boolean delete(File f) {
        if (f == null || !f.isFile()) return false;
        return f.delete();
    }
}
