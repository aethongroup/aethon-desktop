package com.aethon.stash;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Smule has no yt-dlp extractor, so its performance page is read directly:
 * the page carries the recording's media URL in its JSON payload.
 */
public final class Smule {
    public static class Track {
        public String title = "";
        public String url = "";
        public String ext = "m4a";
        public long bytes = 0;
    }

    private static final Pattern MEDIA = Pattern.compile("\"media_url\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern MEDIA2 = Pattern.compile("\"mediaUrl\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern OG_TITLE = Pattern.compile("<meta[^>]+property=\"og:title\"[^>]+content=\"([^\"]*)\"");
    private static final Pattern TITLE = Pattern.compile("<title>([^<]*)</title>");

    public static Track read(String pageUrl) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(pageUrl).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(20000);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36");
        c.setInstanceFollowRedirects(true);
        int code = c.getResponseCode();
        if (code >= 400) { c.disconnect(); throw new Exception("HTTP Error " + code); }
        String html = readAll(c.getInputStream());
        c.disconnect();

        Track t = new Track();
        Matcher m = MEDIA.matcher(html);
        if (!m.find()) m = MEDIA2.matcher(html);
        if (!m.find(0)) {
            Matcher m2 = MEDIA2.matcher(html);
            if (m2.find()) t.url = m2.group(1);
        } else {
            t.url = m.group(1);
        }
        if (t.url.length() == 0) throw new Exception(L10n.t("err_smule_format"));
        t.url = t.url.replace("\\/", "/");
        // Cleartext traffic is off in this app, so a page that hands out an http link would fail on it.
        if (t.url.startsWith("http://")) t.url = "https://" + t.url.substring(7);
        if (t.url.contains(".mp3")) t.ext = "mp3";

        Matcher om = OG_TITLE.matcher(html);
        if (om.find()) t.title = unescape(om.group(1));
        else {
            Matcher tm = TITLE.matcher(html);
            if (tm.find()) t.title = unescape(tm.group(1));
        }
        if (t.title.length() == 0) t.title = "Smule";
        return t;
    }

    public static void download(Track t, File dir, String base, Engine.Tick tick) throws Exception {
        download(t, dir, base, tick, null);
    }

    /**
     * Writes to a ".part" file and renames it when it is whole, so a failed or stopped download leaves nothing
     * that the library would show as a finished file. The task is checked on every block so Stop really stops.
     */
    public static void download(Track t, File dir, String base, Engine.Tick tick, Store.Task task) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(t.url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13)");
        File out = new File(dir, base + "." + t.ext);
        File part = new File(dir, base + "." + t.ext + ".part");
        InputStream in = null;
        FileOutputStream fos = null;
        boolean ok = false;
        try {
            c.connect();
            int code = c.getResponseCode();
            if (code >= 400) throw new Exception("HTTP Error " + code);
            long total = c.getContentLength();
            in = c.getInputStream();
            if (!dir.exists()) dir.mkdirs();
            fos = new FileOutputStream(part);
            byte[] buf = new byte[64 * 1024];
            long got = 0;
            int n;
            int lastPct = -1;
            while ((n = in.read(buf)) > 0) {
                if (task != null && task.stop) throw new Exception("stopped");
                fos.write(buf, 0, n);
                got += n;
                if (total > 0 && tick != null) {
                    int p = (int) (got * 100 / total);
                    if (p != lastPct) { lastPct = p; tick.onTick(p, -1, ""); }
                }
            }
            fos.flush();
            fos.close();
            fos = null;
            if (out.exists()) out.delete();
            if (!part.renameTo(out)) throw new Exception("could not save the file");
            ok = true;
        } finally {
            try { if (fos != null) fos.close(); } catch (Exception e) { }
            try { if (in != null) in.close(); } catch (Exception e) { }
            c.disconnect();
            if (!ok) part.delete();
        }
        if (tick != null) tick.onTick(100, -1, "");
    }

    static String readAll(InputStream in) throws Exception {
        BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = r.readLine()) != null) sb.append(line).append('\n');
        r.close();
        return sb.toString();
    }

    static String unescape(String s) {
        return s.replace("&amp;", "&").replace("&#39;", "'").replace("&quot;", "\"").replace("&lt;", "<").replace("&gt;", ">");
    }
}
