package com.datum.alhayat;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/* The download, and the hash of what was downloaded, in one pass.

   No Android imports on purpose: this is the part of the updater that has to be right, and keeping
   it to the JDK means the exact code that ships can be run against a real server and a real package
   before anybody trusts it with an install. */
final class Fetch {
    interface Progress { void onProgress(int pct, long got, long total); }

/* One pass: read the network, write the file, feed the hash. Returns the sha256 as hex. */
    static String download(String url, File out, long size, Progress p) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("Accept", "application/octet-stream");
        c.connect();
        int code = c.getResponseCode();
        if (code < 200 || code >= 300) throw new Exception("HTTP " + code);
        long total = c.getContentLength() > 0 ? c.getContentLength() : size;
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = c.getInputStream();
        OutputStream os = new FileOutputStream(out);
        byte[] buf = new byte[64 * 1024];
        long got = 0;
        int lastPct = -1;
        try {
            int n;
            while ((n = in.read(buf)) > 0) {
                os.write(buf, 0, n);
                md.update(buf, 0, n);
                got += n;
                int pct = total > 0 ? (int) (got * 100 / total) : -1;
                if (pct != lastPct) { lastPct = pct; p.onProgress(pct, got, total); }
            }
            os.flush();
        } finally {
            try { in.close(); } catch (Throwable e) {}
            try { os.close(); } catch (Throwable e) {}
            try { c.disconnect(); } catch (Throwable e) {}
        }
        byte[] d = md.digest();
        StringBuilder sb = new StringBuilder(d.length * 2);
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
