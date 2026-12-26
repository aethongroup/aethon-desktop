package com.datum.shareprobe;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/* WHAT THE RECEIVER GOT, WRITTEN WHERE THE RUN CAN READ IT.
 *
 * The sender's own log says what it meant to send, and a share that hands over a zero-byte file logs the same line
 * as one that works. So this activity reads the stream it is actually given and writes down four separate things:
 * the name, the byte count, the type it was told, and whether the stream could be opened at all. The last one is its
 * own field because "handed a URI and the stream would not open" is a different failure from "handed zero bytes",
 * and a record that merged them would send the reader looking in the wrong place.
 *
 * It writes one line of JSON to its own external files directory, which is the one place adb can read without any
 * permission, and it never throws: a probe that dies before writing leaves a missing record, which the run treats
 * as a failure rather than as a pass.
 */
public class ShareProbe extends Activity {

    private static final String TAG = "ShareProbe";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String action = "";
        String intentType = "";
        String uriText = "";
        String displayName = "";
        String title = "";
        String resolvedType = "";
        String openError = "";
        boolean opened = false;
        long bytes = -1;
        try {
            Intent in = getIntent();
            if (in != null) {
                action = String.valueOf(in.getAction());
                intentType = String.valueOf(in.getType());
                title = in.getStringExtra(Intent.EXTRA_TITLE) == null ? "" : in.getStringExtra(Intent.EXTRA_TITLE);
                Object extra = in.getParcelableExtra(Intent.EXTRA_STREAM);
                Uri uri = extra instanceof Uri ? (Uri) extra : null;
                if (uri == null) {
                    openError = "no EXTRA_STREAM on the intent";
                } else {
                    uriText = uri.toString();
                    try { resolvedType = String.valueOf(getContentResolver().getType(uri)); }
                    catch (Exception e) { resolvedType = "unreadable: " + e; }
                    try {
                        Cursor c = getContentResolver().query(uri, null, null, null, null);
                        if (c != null) {
                            try {
                                int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                                if (i >= 0 && c.moveToFirst()) displayName = String.valueOf(c.getString(i));
                            } finally { c.close(); }
                        }
                    } catch (Exception e) { Log.w(TAG, "display name: " + e); }
                    try {
                        InputStream s = getContentResolver().openInputStream(uri);
                        if (s == null) {
                            openError = "openInputStream returned null";
                        } else {
                            opened = true;
                            byte[] buf = new byte[8192];
                            long n = 0;
                            int r;
                            while ((r = s.read(buf)) > 0) n += r;
                            try { s.close(); } catch (Exception ignored) { }
                            bytes = n;
                        }
                    } catch (Exception e) {
                        openError = e.getClass().getName() + ": " + e.getMessage();
                    }
                }
            } else {
                openError = "no intent";
            }
        } catch (Throwable t) {
            openError = "probe threw: " + t;
        }
        String record = "{\"action\":" + q(action)
                + ",\"intent_type\":" + q(intentType)
                + ",\"resolved_type\":" + q(resolvedType)
                + ",\"uri\":" + q(uriText)
                + ",\"display_name\":" + q(displayName)
                + ",\"title\":" + q(title)
                + ",\"opened\":" + opened
                + ",\"open_error\":" + q(openError)
                + ",\"bytes\":" + bytes
                + ",\"at\":" + q(now()) + "}\n";
        try {
            File dir = getExternalFilesDir(null);
            if (dir != null) {
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, "share-probe.txt");
                FileOutputStream out = new FileOutputStream(f, true);
                try { out.write(record.getBytes("UTF-8")); } finally { out.close(); }
                Log.i(TAG, "recorded " + f.getAbsolutePath() + ": " + record.trim());
            } else {
                Log.w(TAG, "no external files dir; the record is only in this log");
            }
        } catch (Exception e) {
            Log.w(TAG, "could not write the record: " + e);
        }
        finish();
    }

    private static String q(String s) {
        if (s == null) return "null";
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c)); else b.append(c);
            }
        }
        return b.append('"').toString();
    }

    private static String now() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }
}
