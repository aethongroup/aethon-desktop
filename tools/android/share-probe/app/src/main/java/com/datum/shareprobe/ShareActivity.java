package com.datum.shareprobe;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStreamWriter;

/**
 * Reads the stream a share actually hands over, and writes down what arrived.
 *
 * FOUR FACTS, SEPARATELY, because one "ok" line hides the failures that matter:
 *   name      - the display name the sender attached, if it attached one
 *   bytes     - how many bytes were readable from the stream (0 is a fact, not an error)
 *   type      - the MIME type the sender claimed
 *   opened    - whether the stream could be opened at all; when it could not, why
 *
 * The record is written to this app's external files dir, which is the path the workflow reads back:
 * Android/data/com.datum.shareprobe/files/share-probe.txt
 */
public class ShareActivity extends Activity {

    private static void write(String text) {
        try {
            File dir = new File("/sdcard/Android/data/com.datum.shareprobe/files");
            if (!dir.exists()) dir.mkdirs();
            FileOutputStream out = new FileOutputStream(new File(dir, "share-probe.txt"));
            OutputStreamWriter w = new OutputStreamWriter(out, "UTF-8");
            w.write(text);
            w.close();
        } catch (Exception e) {
            // Nothing else to do: if the record cannot be written, the workflow sees a missing file and says so,
            // which is the failure it is built to report.
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent in = getIntent();
        String action = in == null ? "" : String.valueOf(in.getAction());
        String type = in == null ? "" : String.valueOf(in.getType());
        Uri stream = in == null ? null : (Uri) in.getParcelableExtra(Intent.EXTRA_STREAM);
        String name = "";
        long bytes = -1;
        String opened = "no";

        if (stream != null) {
            try {
                Cursor c = getContentResolver().query(stream, null, null, null, null);
                if (c != null) {
                    int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (i >= 0 && c.moveToFirst()) name = String.valueOf(c.getString(i));
                    c.close();
                }
            } catch (Exception e) {
                name = "unreadable:" + e.getClass().getSimpleName();
            }
            try {
                InputStream is = getContentResolver().openInputStream(stream);
                if (is == null) {
                    opened = "no:openInputStream returned null";
                } else {
                    byte[] buf = new byte[8192];
                    long n = 0;
                    int r;
                    while ((r = is.read(buf)) > 0) n += r;
                    is.close();
                    bytes = n;
                    opened = "yes";
                }
            } catch (Exception e) {
                opened = "no:" + e.getClass().getSimpleName() + ":" + e.getMessage();
            }
        } else {
            opened = "no:the intent carried no EXTRA_STREAM";
        }

        write("action=" + action + "\n"
            + "name=" + name + "\n"
            + "bytes=" + bytes + "\n"
            + "type=" + type + "\n"
            + "opened=" + opened + "\n");
        finish();
    }
}
