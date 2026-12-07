package dev.aethongroup.prism;

import android.content.Context;
import android.net.Uri;

import java.io.File;

/**
 * A content:// URI the share sheet can grant to another app. Android 10 and later never needs this -
 * MediaStore hands back its own content:// URI - but a file written into the public directory on an
 * older version does, or the receiving app cannot read it.
 */
final class FileUris {

    private FileUris() {
    }

    static Uri forFile(Context ctx, File f) {
        try {
            return androidx.core.content.FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
        } catch (Throwable t) {
            return Uri.fromFile(f);
        }
    }
}
