package dev.aethongroup.prism;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Saving an export where the person can find it again.
 *
 * The page hands files to the browser with an &lt;a download&gt; on a blob: URL. A WebView has no download
 * listener, so on the phone that button looked like success and wrote nothing. This is the path that
 * actually lands a file: MediaStore on Android 10 and later (so it appears in the Files app under
 * Movies/PRISM or Downloads/PRISM, named after the project), and the public directory plus a media scan
 * on older versions.
 *
 * Chunked on purpose. A finished video can be hundreds of megabytes; one base64 string across the
 * JavaScript bridge would be that size again in memory twice over. The page opens a session, sends
 * chunks, and closes it.
 */
final class SaveBridge {

    private static final String TAG = "PRISMSAVE";
    private static final String FOLDER = "PRISM";

    private static final class Session {
        final OutputStream out;
        final Uri uri;
        final String display;
        final String mime;
        final String name;

        Session(OutputStream out, Uri uri, String display, String mime, String name) {
            this.out = out;
            this.uri = uri;
            this.display = display;
            this.mime = mime;
            this.name = name;
        }
    }

    private static final Map<String, Session> OPEN = new HashMap<String, Session>();
    private static int counter = 0;

    private SaveBridge() {
    }

    static boolean isVideo(String mime, String name) {
        String m = mime == null ? "" : mime.toLowerCase();
        String n = name == null ? "" : name.toLowerCase();
        if (m.startsWith("video/")) return true;
        return n.endsWith(".mp4") || n.endsWith(".webm") || n.endsWith(".mov") || n.endsWith(".mkv");
    }

    static String safeName(String name) {
        String n = name == null || name.length() == 0 ? "PRISM" : name;
        n = n.replaceAll("[^A-Za-z0-9._\\- ]+", "_");
        if (n.length() > 120) n = n.substring(n.length() - 120);
        return n;
    }

    /** Opens a session. Returns "ok:&lt;token&gt;" or "err:&lt;why&gt;". */
    static synchronized String begin(Context ctx, String name, String mime) {
        if (ctx == null) return "err:no-context";
        String safe = safeName(name);
        String type = mime == null || mime.length() == 0 ? "application/octet-stream" : mime;
        boolean video = isVideo(type, safe);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = ctx.getContentResolver();
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                cv.put(MediaStore.MediaColumns.MIME_TYPE, type);
                cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri collection;
                String relative;
                if (video) {
                    collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                    relative = Environment.DIRECTORY_MOVIES + "/" + FOLDER;
                } else {
                    collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                    relative = Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER;
                }
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, relative);
                Uri uri = cr.insert(collection, cv);
                if (uri == null) return "err:insert-failed";
                OutputStream out = cr.openOutputStream(uri);
                if (out == null) return "err:open-failed";
                String token = "s" + (++counter);
                OPEN.put(token, new Session(out, uri, relative + "/" + safe, type, safe));
                Log.i(TAG, "begin " + token + " -> " + relative + "/" + safe);
                return "ok:" + token;
            }
            File dir = new File(Environment.getExternalStoragePublicDirectory(
                    video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS), FOLDER);
            if (!dir.exists() && !dir.mkdirs()) return "err:mkdir-failed";
            File f = new File(dir, safe);
            OutputStream out = new FileOutputStream(f);
            String token = "s" + (++counter);
            OPEN.put(token, new Session(out, Uri.fromFile(f),
                    (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS) + "/" + FOLDER + "/" + safe,
                    type, safe));
            Log.i(TAG, "begin " + token + " (legacy) -> " + f.getAbsolutePath());
            return "ok:" + token;
        } catch (SecurityException se) {
            Log.i(TAG, "begin denied: " + se);
            return "err:permission";
        } catch (Throwable t) {
            Log.i(TAG, "begin failed: " + t);
            return "err:" + (t.getMessage() == null ? t.toString() : t.getMessage());
        }
    }

    static synchronized String chunk(Context ctx, String token, String base64) {
        Session s = OPEN.get(token);
        if (s == null) return "err:no-session";
        try {
            byte[] b = Base64.decode(base64, Base64.DEFAULT);
            s.out.write(b);
            return "ok";
        } catch (Throwable t) {
            Log.i(TAG, "chunk failed: " + t);
            return "err:" + (t.getMessage() == null ? t.toString() : t.getMessage());
        }
    }

    /** Closes the session and publishes the file. Returns "ok:&lt;uri&gt;|&lt;display path&gt;" or "err:&lt;why&gt;". */
    static synchronized String end(Context ctx, String token) {
        Session s = OPEN.remove(token);
        if (s == null) return "err:no-session";
        try {
            s.out.flush();
            s.out.close();
            Uri shareUri = s.uri;
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.IS_PENDING, 0);
                ctx.getContentResolver().update(s.uri, cv, null, null);
            } else {
                File f = new File(s.uri.getPath() == null ? "" : s.uri.getPath());
                try {
                    MediaScannerConnection.scanFile(ctx, new String[]{f.getAbsolutePath()},
                            new String[]{s.mime}, null);
                } catch (Throwable ignored) {
                }
                shareUri = FileUris.forFile(ctx, f);
            }
            Log.i(TAG, "end " + token + " -> " + s.display);
            return "ok:" + shareUri + "|" + s.display;
        } catch (Throwable t) {
            Log.i(TAG, "end failed: " + t);
            return "err:" + (t.getMessage() == null ? t.toString() : t.getMessage());
        }
    }

    static synchronized void abort(Context ctx, String token) {
        Session s = OPEN.remove(token);
        if (s == null) return;
        try {
            s.out.close();
        } catch (Throwable ignored) {
        }
        try {
            if (ctx != null && Build.VERSION.SDK_INT >= 29) ctx.getContentResolver().delete(s.uri, null, null);
        } catch (Throwable ignored) {
        }
    }

    /** The system share sheet with the saved file attached. */
    static void share(Context ctx, String uriString, String mime, String name) {
        if (ctx == null || uriString == null) return;
        try {
            Uri uri = Uri.parse(uriString);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime == null || mime.length() == 0 ? "application/octet-stream" : mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_TITLE, name == null ? "PRISM" : name);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, name == null ? "PRISM" : name);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(chooser);
        } catch (Throwable t) {
            Log.i(TAG, "share failed: " + t);
        }
    }
}
