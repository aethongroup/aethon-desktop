package com.datum.alhayat;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;

/* A FILE THE PERSON WROTE, HANDED TO ANOTHER APP.

   WHY THIS EXISTS. Measured 2026-12-26: every file in the code section lives in one localStorage value and the tree
   has no download, share or export anywhere in it, so a student could write a file, rename it, run it and find it
   again - and could not send it to anybody or open it in anything else. A files app whose files cannot leave it is a
   notepad with folders drawn on it.

   So a file goes to Android's own share sheet, and the sheet needs a content:// URI, because a file:// URI handed to
   another app has thrown since Android 7. This provider serves exactly one directory - this app's own cache/share -
   and nothing else: the name is stripped to a base name before it is joined to that directory, so a name carrying
   "../" cannot walk out of it. It is not exported, and every URI it hands out carries a one-press read grant. */
public final class ShareProvider extends ContentProvider {
    static final String DIR = "share";

    static File dir(android.content.Context c) {
        File d = new File(c.getCacheDir(), DIR);
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /* the name as it will be written and as it will be read back: one path segment, nothing that can climb */
    static String safe(String name) {
        String n = name == null ? "" : name.trim();
        int slash = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        if (slash >= 0) n = n.substring(slash + 1);
        n = n.replaceAll("[\\p{Cntrl}]", "").replace("..", "_");
        if (n.isEmpty()) n = "file.txt";
        return n;
    }

    static Uri uriFor(android.content.Context c, String name) {
        return Uri.parse("content://" + c.getPackageName() + ".share/" + Uri.encode(safe(name)));
    }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws java.io.FileNotFoundException {
        File f = new File(dir(getContext()), safe(uri.getLastPathSegment()));
        if (!f.exists()) throw new java.io.FileNotFoundException("no shared file at " + f.getName());
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        File f = new File(dir(getContext()), safe(uri.getLastPathSegment()));
        String[] cols = projection != null ? projection : new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        MatrixCursor cur = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
            else row[i] = null;
        }
        cur.addRow(row);
        return cur;
    }

    @Override public String getType(Uri uri) {
        String n = safe(uri.getLastPathSegment()).toLowerCase();
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".py")) return "text/x-python";
        if (n.endsWith(".js") || n.endsWith(".mjs")) return "text/javascript";
        if (n.endsWith(".md")) return "text/markdown";
        return "text/plain";
    }

    /* the type for a URI this provider already handed out, so the caller does not have to know the extension */
    static String mimeOf(android.content.Context c, Uri uri) {
        String n = safe(uri.getLastPathSegment()).toLowerCase();
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".py")) return "text/x-python";
        if (n.endsWith(".js") || n.endsWith(".mjs")) return "text/javascript";
        if (n.endsWith(".md")) return "text/markdown";
        return "text/plain";
    }

    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String selection, String[] args) { return 0; }
    @Override public int update(Uri uri, ContentValues values, String selection, String[] args) { return 0; }
}
