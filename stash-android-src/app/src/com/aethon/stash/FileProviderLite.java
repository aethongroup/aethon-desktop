package com.aethon.stash;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;

public class FileProviderLite extends ContentProvider {
    public static final String AUTH = "com.aethon.stash.files";

    public static Uri uriFor(File f) {
        return Uri.parse("content://" + AUTH + "/" + Uri.encode(f.getAbsolutePath()));
    }

    @Override public boolean onCreate() { return true; }

    private File fileFor(Uri uri) {
        String p = uri.getPath();
        if (p == null) return null;
        // The path has been decoded once already by Uri. Decoding it again changed any name that contains a %.
        if (p.startsWith("/")) p = p.substring(1);
        File f = new File(p);
        return allowed(f) ? f : null;
    }

    /** Only what the app itself owns or saves is served: its downloads folder, its own storage, public Downloads. */
    private boolean allowed(File f) {
        try {
            android.content.Context c = getContext();
            if (c == null) return false;
            String cp = f.getCanonicalPath();
            File[] roots = {
                c.getExternalFilesDir(null), c.getFilesDir(), c.getCacheDir(), Library.root(c),
                android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS)
            };
            for (int i = 0; i < roots.length; i++) {
                if (roots[i] == null) continue;
                String r = roots[i].getCanonicalPath();
                if (cp.equals(r) || cp.startsWith(r + "/")) return true;
            }
        } catch (Throwable t) { }
        return false;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws java.io.FileNotFoundException {
        File f = fileFor(uri);
        if (f == null || !f.exists()) throw new java.io.FileNotFoundException(String.valueOf(uri));
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri uri, String[] projection, String sel, String[] args, String order) {
        File f = fileFor(uri);
        if (f == null) return null;
        String[] cols = projection != null ? projection : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
            else row[i] = null;
        }
        c.addRow(row);
        return c;
    }

    @Override public String getType(Uri uri) {
        String n = uri.getLastPathSegment();
        if (n != null && n.endsWith(".apk")) return "application/vnd.android.package-archive";
        if (n != null && n.endsWith(".mp4")) return "video/mp4";
        if (n != null && n.endsWith(".mp3")) return "audio/mpeg";
        if (n != null && n.endsWith(".m4a")) return "audio/mp4";
        if (n != null && (n.endsWith(".jpg") || n.endsWith(".jpeg"))) return "image/jpeg";
        if (n != null && n.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
