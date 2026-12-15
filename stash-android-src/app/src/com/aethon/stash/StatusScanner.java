package com.aethon.stash;

import android.content.Context;
import android.os.Environment;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/** Reads the WhatsApp status folders that people ask a status saver for. */
public final class StatusScanner {
    public static File[] dirs() {
        File ext = Environment.getExternalStorageDirectory();
        String[] rel = new String[]{
                "Android/media/com.whatsapp/WhatsApp/Media/.Statuses",
                "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses",
                "WhatsApp/Media/.Statuses",
                "WhatsApp Business/Media/.Statuses"
        };
        List<File> out = new ArrayList<File>();
        for (int i = 0; i < rel.length; i++) {
            File f = new File(ext, rel[i]);
            if (f.isDirectory()) out.add(f);
        }
        return out.toArray(new File[0]);
    }

    public static List<File> items() {
        List<File> out = new ArrayList<File>();
        File[] ds = dirs();
        for (int i = 0; i < ds.length; i++) {
            File[] fs = ds[i].listFiles();
            if (fs == null) continue;
            for (int k = 0; k < fs.length; k++) {
                File f = fs[k];
                if (f.isFile() && (Library.isVideo(f) || Library.isImage(f))) out.add(f);
            }
        }
        Collections.sort(out, new Comparator<File>() {
            public int compare(File a, File b) { return Long.compare(b.lastModified(), a.lastModified()); }
        });
        return out;
    }

    public static File save(Context c, File src) throws Exception {
        File dir = Library.sub(c, "Statuses");
        // The source name already ends in .mp4 or .jpg: take it off before the name is cleaned, or the
        // saved file ends up as name.mp4.mp4.
        File dst = new File(dir, NameCleaner.uniqueName(dir, NameCleaner.clean(NameCleaner.stripExt(stripPrefix(src.getName()))), Library.ext(src)));
        FileInputStream in = null;
        FileOutputStream out = null;
        boolean ok = false;
        try {
            in = new FileInputStream(src);
            out = new FileOutputStream(dst);
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            out.flush();
            ok = true;
        } finally {
            try { if (out != null) out.close(); } catch (Exception e) { }
            try { if (in != null) in.close(); } catch (Exception e) { }
            if (!ok) dst.delete();
        }
        return dst;
    }

    static String stripPrefix(String name) {
        return name.replaceAll("^(status_|IMG-|VID-)", "");
    }
}
