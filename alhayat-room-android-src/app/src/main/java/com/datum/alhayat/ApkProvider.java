package com.datum.alhayat;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;

/* The update, handed to the phone's own file opener.

   WHY THIS EXISTS. The session installer is the right way to replace an app: the system owns the screen, the
   person confirms, and nothing installs without that press. But when the session cannot commit - a phone that
   refuses the session, a device where the installer answers nothing - the person sees a dead button and no
   reason, which is exactly the report "I press Update and nothing happens". A downloaded file they can open
   themselves is the fallback that survives a phone we cannot see: it installs from the file manager whatever
   the session did, and if it installs there and not through the session, the bug is in the session.

   A provider, not a file path: since Android 7 a file:// URI handed to another app throws, and the installer is
   another app. This serves one file - the update in this app's own cache - and nothing else. It is not exported
   and every URI it hands out carries a one-press read grant. */
public final class ApkProvider extends ContentProvider {
    static final String AUTHORITY = "com.alhayat.room.apk";
    static final String NAME = "update.apk";

    static File file(android.content.Context c) { return new File(c.getCacheDir(), NAME); }

    static Uri uriFor(android.content.Context c) { return Uri.parse("content://" + AUTHORITY + "/" + NAME); }

    @Override public boolean onCreate() { return true; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws java.io.FileNotFoundException {
        File f = file(getContext());
        if (!f.exists()) throw new java.io.FileNotFoundException("no update at " + f);
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    /* The installer asks for the name and the size before it will look at the package, and a provider that
       answers nothing here gets a package the system calls invalid. */
    @Override public Cursor query(Uri uri, String[] projection, String sel, String[] args, String sort) {
        File f = file(getContext());
        String[] cols = projection != null ? projection : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            if (OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
            else row[i] = NAME;
        }
        c.addRow(row);
        return c;
    }

    @Override public String getType(Uri uri) { return "application/vnd.android.package-archive"; }
    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
