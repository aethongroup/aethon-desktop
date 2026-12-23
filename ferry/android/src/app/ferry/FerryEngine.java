package app.ferry;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.io.UnsupportedEncodingException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * FERRY engine, Java edition. The same protocol as engine/node/ferry-server.js (see PROTOCOL.md)
 * and the same page out of assets/, so the Android app is the product rather than a wrapper
 * around it.
 *
 * Written against java.net and java.io only. Android has no com.sun.net.httpserver, and a
 * dependency here would be a dependency in the APK, so the HTTP this needs is in this file:
 * request line, headers, Content-Length bodies, and Range on the way out. Nothing else.
 *
 * Runs on a plain JVM too, which is how the protocol is tested without a phone:
 *   java -cp out app.ferry.EngineMain --port 8081 --data /tmp/ferry --page ./page
 */
public final class FerryEngine {

    public interface Log { void line(String s); }

    private final File dataDir;
    private final File pageDir;
    /* Who is asking, for the transfer log: one thread per connection, so the address travels with
     * the thread rather than in a field two connections could overwrite. */
    private static final ThreadLocal<String> REMOTE = new ThreadLocal<String>();
    private final File logFile;
    private final File inboxDir;
    private final File shareDir;
    private final File partsDir;
    private final String version;
    private final String deviceName;
    private final Log log;
    private final int port;
    private final Map<String, Upload> uploads = new LinkedHashMap<String, Upload>();
    private final Map<String, String> byKey = new HashMap<String, String>();
    private final AtomicInteger active = new AtomicInteger();
    private ServerSocket socket;
    private ExecutorService pool;
    private volatile boolean running;
    /* While this is set the engine still answers - the page, the inbox, and the rest of an upload
     * that is already moving - but it refuses to START one. That is the difference between a stop
     * that finishes what it promised and one that closes the door on a client half way through:
     * the final request of an upload is a separate call, and a closed listener would never hear it. */
    private volatile boolean draining;

    public FerryEngine(File dataDir, File pageDir, String version, String deviceName, int port, Log log) {
        this.dataDir = dataDir;
        this.pageDir = pageDir;
        this.version = version == null ? "v0" : version;
        this.deviceName = deviceName == null ? "FERRY" : deviceName;
        this.port = port;
        this.log = log;
        this.logFile = new File(dataDir, "transfers.log");
        this.inboxDir = new File(dataDir, "inbox");
        this.shareDir = new File(dataDir, "share");
        this.partsDir = new File(dataDir, "parts");
        inboxDir.mkdirs();
        shareDir.mkdirs();
        partsDir.mkdirs();
        loadRecords();
    }

    public int getPort() { return port; }
    public File getShareDir() { return shareDir; }
    public File getInboxDir() { return inboxDir; }

    public void start() throws IOException {
        socket = new ServerSocket(port, 50, InetAddress.getByName("0.0.0.0"));
        pool = Executors.newFixedThreadPool(8);
        running = true;
        Thread t = new Thread(new Runnable() {
            public void run() {
                while (running) {
                    try {
                        final Socket s = socket.accept();
                        pool.execute(new Runnable() {
                            public void run() { serve(s); }
                        });
                    } catch (IOException e) {
                        if (running) log.line("accept: " + e.getMessage());
                    }
                }
            }
        }, "ferry-accept");
        t.setDaemon(true);
        t.start();
        log.line("FERRY " + version + " on 0.0.0.0:" + port + " data=" + dataDir);
    }

    public void stop() {
        running = false;
        try { if (socket != null) socket.close(); } catch (IOException e) {}
        if (pool != null) pool.shutdownNow();
    }

    /** How many requests are being served right now. */
    public int inFlight() { return active.get(); }

    /**
     * Stop taking new work and let the work already in hand finish.
     *
     * Closing the listening socket is what stops new transfers: the accept loop ends on the next
     * failure, and a connection that has not been accepted yet is refused by the OS. The handlers
     * already running are untouched, so a file that is half way across finishes instead of being
     * cut in the middle. Returns true when everything in flight had finished inside the wait.
     */
    public boolean drain(long millis) {
        draining = true;
        log.line("draining: no new transfers, finishing what is in hand");
        long until = System.currentTimeMillis() + millis;
        int quiet = 0;
        while (System.currentTimeMillis() < until) {
            if (active.get() == 0) {
                quiet++;
                // a client's last call arrives a moment after its last byte, so the door stays open
                // until the line has been quiet for three seconds rather than the instant it is
                // empty: the "done" call is what makes the file appear, and it is a separate request
                if (quiet >= 30) break;
            } else {
                quiet = 0;
            }
            try { Thread.sleep(100); } catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
        }
        boolean clean = active.get() == 0;
        running = false;
        try { if (socket != null) socket.close(); } catch (IOException e) {}
        if (pool != null) pool.shutdown();
        log.line("drained: " + (clean ? "nothing left in flight" : active.get() + " still running after " + millis + " ms"));
        return clean;
    }

    /* ------------------------------------------------------------------ http */

    private void serve(Socket s) {
        active.incrementAndGet();
        InputStream in = null;
        OutputStream out = null;
        try {
            s.setSoTimeout(120000);
            try { REMOTE.set(s.getInetAddress() == null ? "" : s.getInetAddress().getHostAddress()); }
            catch (Throwable t) { REMOTE.set(""); }
            in = new BufferedInputStream(s.getInputStream(), 65536);
            out = new BufferedOutputStream(s.getOutputStream(), 65536);
            String requestLine = readLine(in);
            if (requestLine == null || requestLine.length() == 0) return;
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) { writeText(out, 400, "bad request"); return; }
            String method = parts[0];
            String target = parts[1];
            Map<String, String> headers = new HashMap<String, String>();
            String line;
            while ((line = readLine(in)) != null && line.length() > 0) {
                int c = line.indexOf(':');
                if (c > 0) headers.put(line.substring(0, c).trim().toLowerCase(Locale.US), line.substring(c + 1).trim());
            }
            String path = target;
            String query = "";
            int q = target.indexOf('?');
            if (q >= 0) { path = target.substring(0, q); query = target.substring(q + 1); }
            path = decode(path);
            handle(method, path, query, headers, in, out);
            out.flush();
        } catch (IOException e) {
            /* a phone that sleeps mid-chunk lands here; the partial file is kept for resume */
        } finally {
            try { if (out != null) out.flush(); } catch (IOException e) {}
            try { if (s != null) s.close(); } catch (IOException e) {}
            active.decrementAndGet();
        }
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream(128);
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (c != '\r') b.write(c);
            if (b.size() > 8192) break;
        }
        if (c == -1 && b.size() == 0) return null;
        return new String(b.toByteArray(), "UTF-8");
    }

    private void handle(String method, String path, String query, Map<String, String> h, InputStream in, OutputStream out) throws IOException {
        if (path.equals("/api/health")) { json(out, 200, "{\"ok\":true,\"version\":" + q(version) + "}"); return; }
        if (path.equals("/api/info")) { json(out, 200, infoJson()); return; }

        if (path.equals("/api/upload/init") && method.equals("POST")) {
            if (draining) {
                json(out, 503, "{\"error\":\"FERRY stopped serving: nothing new is accepted, transfers already running are finishing\"}");
                return;
            }
            String body = new String(readBody(in, h, 65536), "UTF-8");
            Map<String, String> f = flatJson(body);
            String name = safeName(f.get("name"));
            if (name == null) { json(out, 400, "{\"error\":\"bad name\"}"); return; }
            long size = parseLong(f.get("size"), 0);
            String rel = safeRel(f.get("rel"));
            long lm = parseLong(f.get("lastModified"), 0);
            String key = name + "|" + size + "|" + lm;
            String priorId = byKey.get(key);
            if (priorId != null && uploads.containsKey(priorId)) {
                Upload prior = uploads.get(priorId);
                long held = prior.part.length();
                prior.received = held;
                json(out, 200, "{\"id\":" + q(prior.id) + ",\"offset\":" + held + ",\"size\":" + prior.size + ",\"resumed\":" + (held > 0) + "}");
                return;
            }
            Upload u = new Upload();
            u.id = "u_" + Long.toHexString(System.nanoTime()) + Integer.toHexString((int) (Math.random() * 0xffff));
            u.key = key;
            u.name = name;
            u.rel = rel;
            u.size = size;
            u.lastModified = lm;
            u.part = new File(partsDir, u.id + ".part");
            u.part.createNewFile();
            uploads.put(u.id, u);
            byKey.put(key, u.id);
            saveRecord(u);
            json(out, 200, "{\"id\":" + q(u.id) + ",\"offset\":0,\"size\":" + size + ",\"resumed\":false}");
            return;
        }

        if (path.startsWith("/api/upload/")) {
            String rest = path.substring("/api/upload/".length());
            boolean done = rest.endsWith("/done");
            String id = done ? rest.substring(0, rest.length() - 5) : rest;
            Upload u = uploads.get(id);
            if (u == null) { json(out, 404, "{\"error\":\"no such upload\"}"); return; }
            if (method.equals("GET") && !done) {
                long held = u.part.length();
                u.received = held;
                json(out, 200, "{\"id\":" + q(u.id) + ",\"received\":" + held + ",\"size\":" + u.size + ",\"name\":" + q(u.name) + ",\"rel\":" + q(u.rel) + "}");
                return;
            }
            if (method.equals("PUT") && !done) {
                long offset = parseLong(param(query, "offset"), 0);
                long held = u.part.length();
                if (offset != held) {
                    json(out, 409, "{\"error\":\"offset\",\"received\":" + held + "}");
                    return;
                }
                long written = appendBody(in, h, u.part, offset);
                u.received = offset + written;
                saveRecord(u);
                json(out, 200, "{\"received\":" + u.received + ",\"size\":" + u.size + "}");
                return;
            }
            if (method.equals("POST") && done) {
                readBody(in, h, 1024);
                long st = u.part.length();
                if (u.size > 0 && st != u.size) {
                    json(out, 400, "{\"error\":\"size " + st + " is not " + u.size + "\"}");
                    return;
                }
                String sha = sha256(u.part);
                File dir = u.rel.length() > 0 ? new File(inboxDir, u.rel) : inboxDir;
                dir.mkdirs();
                File dest = new File(dir, u.name);
                int n = 2;
                while (dest.exists()) {
                    String base = u.name;
                    String ext = "";
                    int dot = base.lastIndexOf('.');
                    if (dot > 0) { ext = base.substring(dot); base = base.substring(0, dot); }
                    dest = new File(dir, base + " (" + n + ")" + ext);
                    n++;
                }
                if (!u.part.renameTo(dest)) {
                    copy(u.part, dest);
                    u.part.delete();
                }
                String relOut = relativeTo(inboxDir, dest);
                uploads.remove(u.id);
                byKey.remove(u.key);
                new File(partsDir, u.id + ".meta").delete();
                logTransfer("in", dest.getName(), st, sha);
                json(out, 200, "{\"name\":" + q(dest.getName()) + ",\"rel\":" + q(relOut) + ",\"size\":" + st + ",\"sha256\":" + q(sha) + "}");
                return;
            }
            if (method.equals("DELETE")) {
                uploads.remove(u.id);
                byKey.remove(u.key);
                u.part.delete();
                new File(partsDir, u.id + ".meta").delete();
                json(out, 200, "{\"cancelled\":true}");
                return;
            }
        }

        if (path.equals("/api/transfers")) { json(out, 200, transfersJson()); return; }
        if (path.equals("/api/inbox")) { json(out, 200, listJson(inboxDir)); return; }
        if (path.equals("/api/share")) { json(out, 200, listJson(shareDir)); return; }
        if (path.equals("/api/share/clear") && method.equals("POST")) {
            for (File f : allFiles(shareDir)) f.delete();
            json(out, 200, listJson(shareDir));
            return;
        }

        if (path.startsWith("/api/inbox/") || path.startsWith("/api/share/")) {
            boolean inbox = path.startsWith("/api/inbox/");
            String rel = safeRel(path.substring(inbox ? "/api/inbox/".length() : "/api/share/".length()));
            if (rel == null) { json(out, 400, "{\"error\":\"bad name\"}"); return; }
            File base = inbox ? inboxDir : shareDir;
            File f = new File(base, rel);
            if (!isInside(base, f) || !f.isFile()) { json(out, 404, "{\"error\":\"not found\"}"); return; }
            sendFile(out, method, f, h, true);
            return;
        }

        if (method.equals("GET") || method.equals("HEAD")) {
            String rel = path.equals("/") ? "index.html" : safeRel(path.substring(1));
            if (rel != null) {
                File f = new File(pageDir, rel);
                if (isInside(pageDir, f) && f.isFile()) { sendFile(out, method, f, h, false); return; }
            }
        }
        json(out, 404, "{\"error\":\"not found\"}");
    }

    /* ------------------------------------------------------------------ bodies */

    private byte[] readBody(InputStream in, Map<String, String> h, int limit) throws IOException {
        long len = parseLong(h.get("content-length"), 0);
        if (len <= 0) return new byte[0];
        int n = (int) Math.min(len, limit);
        byte[] buf = new byte[n];
        int off = 0;
        while (off < n) {
            int r = in.read(buf, off, n - off);
            if (r < 0) break;
            off += r;
        }
        return buf;
    }

    /** Streams a request body straight to disk at an offset. 64 KiB in flight, never the whole file. */
    private long appendBody(InputStream in, Map<String, String> h, File part, long offset) throws IOException {
        long len = parseLong(h.get("content-length"), 0);
        RandomAccessFile raf = new RandomAccessFile(part, "rw");
        try {
            raf.seek(offset);
            byte[] buf = new byte[65536];
            long left = len;
            long written = 0;
            while (left > 0) {
                int r = in.read(buf, 0, (int) Math.min(buf.length, left));
                if (r < 0) break;
                raf.write(buf, 0, r);
                written += r;
                left -= r;
            }
            return written;
        } finally {
            raf.close();
        }
    }

    private void sendFile(OutputStream out, String method, File f, Map<String, String> h, boolean download) throws IOException {
        long size = f.length();
        // a whole-file download of an inbox or share file is a transfer that left the phone; a range
        // request is one slice of one and is not counted again
        if (download && h.get("range") == null) logTransfer("out", f.getName(), size, null);
        String etag = "\"" + Long.toHexString(size) + "-" + Long.toHexString(f.lastModified()) + "\"";
        String inm = h.get("if-none-match");
        if (etag.equals(inm)) {
            writeHead(out, 304, "Not Modified", new String[][]{{"ETag", etag}}, 0);
            return;
        }
        long start = 0;
        long end = size - 1;
        int code = 200;
        String range = h.get("range");
        Map<String, String> extra = new LinkedHashMap<String, String>();
        if (range != null && range.startsWith("bytes=")) {
            String spec = range.substring(6).trim();
            int dash = spec.indexOf('-');
            if (dash >= 0) {
                String a = spec.substring(0, dash).trim();
                String b = spec.substring(dash + 1).trim();
                try {
                    if (a.length() == 0 && b.length() > 0) {
                        start = Math.max(0, size - Long.parseLong(b));
                    } else {
                        start = Long.parseLong(a);
                        if (b.length() > 0) end = Math.min(Long.parseLong(b), size - 1);
                    }
                } catch (NumberFormatException e) { start = 0; end = size - 1; }
                if (start > end || start >= size) {
                    writeHead(out, 416, "Range Not Satisfiable", new String[][]{{"Content-Range", "bytes */" + size}}, 0);
                    return;
                }
                code = 206;
                extra.put("Content-Range", "bytes " + start + "-" + end + "/" + size);
            }
        }
        long length = Math.max(0, end - start + 1);
        List<String[]> hs = new ArrayList<String[]>();
        hs.add(new String[]{"Content-Type", mime(f.getName())});
        hs.add(new String[]{"Accept-Ranges", "bytes"});
        hs.add(new String[]{"ETag", etag});
        hs.add(new String[]{"Cache-Control", "no-cache"});
        hs.add(new String[]{"Last-Modified", httpDate(f.lastModified())});
        // Only a file the person is taking OFF the device gets Content-Disposition: attachment.
        // The page's own files must render: with attachment on index.html a WebView downloads the
        // page instead of drawing it, so the app sat on its splash with no error to show for it.
        if (download) {
            hs.add(new String[]{"Content-Disposition", "attachment; filename=\"" + f.getName().replace("\"", "_") + "\"; filename*=UTF-8''" + urlEncode(f.getName())});
        }
        for (Map.Entry<String, String> e : extra.entrySet()) hs.add(new String[]{e.getKey(), e.getValue()});
        writeHead(out, code, code == 206 ? "Partial Content" : "OK", hs.toArray(new String[0][]), length);
        if (method.equals("HEAD")) return;
        FileInputStream fis = new FileInputStream(f);
        try {
            fis.getChannel().position(start);
            byte[] buf = new byte[65536];
            long left = length;
            while (left > 0) {
                int r = fis.read(buf, 0, (int) Math.min(buf.length, left));
                if (r < 0) break;
                out.write(buf, 0, r);
                left -= r;
            }
        } finally {
            fis.close();
        }
    }

    /* ------------------------------------------------------------------ json */

    private String infoJson() {
        StringBuilder sb = new StringBuilder();
        sb.append("{\"app\":\"FERRY\",\"by\":\"DATUM\",\"version\":").append(q(version));
        sb.append(",\"device\":").append(q(deviceName));
        sb.append(",\"platform\":\"android\",\"port\":").append(port);
        sb.append(",\"addresses\":[");
        List<String[]> addrs = addresses();
        for (int i = 0; i < addrs.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append("{\"iface\":").append(q(addrs.get(i)[0])).append(",\"address\":").append(q(addrs.get(i)[1]))
              .append(",\"url\":").append(q("http://" + addrs.get(i)[1] + ":" + port + "/")).append('}');
        }
        sb.append("],\"inbox\":").append(listJson(inboxDir));
        sb.append(",\"share\":").append(listJson(shareDir));
        sb.append(",\"limits\":{\"chunk\":8388608}}");
        return sb.toString();
    }

    private List<String[]> addresses() {
        List<String[]> out = new ArrayList<String[]>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address)) continue;
                    String ip = a.getHostAddress();
                    if (ip.startsWith("127.")) continue;
                    out.add(new String[]{ni.getName(), ip});
                }
            }
        } catch (Exception e) { /* an interface list that fails is an empty list */ }
        // the hotspot address first: 192.168.43.x is what an Android hotspot hands out
        Collections.sort(out, new Comparator<String[]>() {
            public int compare(String[] a, String[] b) {
                return rank(a[1]) - rank(b[1]);
            }
            private int rank(String ip) {
                if (ip.startsWith("192.168.43.")) return 0;
                if (ip.startsWith("192.168.")) return 1;
                if (ip.startsWith("10.")) return 2;
                if (ip.startsWith("172.")) return 3;
                return 4;
            }
        });
        return out;
    }

    private String listJson(File dir) {
        List<File> files = allFiles(dir);
        Collections.sort(files, new Comparator<File>() {
            public int compare(File a, File b) { return Long.valueOf(b.lastModified()).compareTo(a.lastModified()); }
        });
        StringBuilder sb = new StringBuilder("{\"files\":[");
        for (int i = 0; i < files.size(); i++) {
            File f = files.get(i);
            if (i > 0) sb.append(',');
            String rel = relativeTo(dir, f);
            sb.append("{\"name\":").append(q(f.getName()))
              .append(",\"rel\":").append(q(rel))
              .append(",\"size\":").append(f.length())
              .append(",\"mtime\":").append(f.lastModified()).append('}');
        }
        sb.append("],\"version\":").append(q(version)).append('}');
        return sb.toString();
    }

    private static List<File> allFiles(File dir) {
        List<File> out = new ArrayList<File>();
        File[] list = dir.listFiles();
        if (list == null) return out;
        for (File f : list) {
            if (f.getName().startsWith(".")) continue;
            if (f.isDirectory()) out.addAll(allFiles(f));
            else out.add(f);
        }
        return out;
    }

    private static String relativeTo(File base, File f) {
        String b = base.getAbsolutePath();
        String p = f.getAbsolutePath();
        if (p.startsWith(b + File.separator)) p = p.substring(b.length() + 1);
        return p.replace(File.separatorChar, '/');
    }

    private static String q(String s) {
        if (s == null) return "\"\"";
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
            }
        }
        return sb.append('"').toString();
    }

    private void json(OutputStream out, int code, String body) throws IOException {
        byte[] b = body.getBytes("UTF-8");
        writeHead(out, code, code == 200 ? "OK" : code == 404 ? "Not Found" : code == 409 ? "Conflict" : code == 400 ? "Bad Request" : "Error",
                new String[][]{{"Content-Type", "application/json; charset=utf-8"}, {"Cache-Control", "no-store"}, {"X-Content-Type-Options", "nosniff"}},
                b.length);
        out.write(b);
        out.flush();
    }

    private static void writeText(OutputStream out, int code, String text) throws IOException {
        byte[] b = text.getBytes("UTF-8");
        writeHead(out, code, "Error", new String[][]{{"Content-Type", "text/plain; charset=utf-8"}}, b.length);
        out.write(b);
    }

    private static void writeHead(OutputStream out, int code, String reason, String[][] headers, long length) throws IOException {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(code).append(' ').append(reason).append("\r\n");
        for (String[] h : headers) sb.append(h[0]).append(": ").append(h[1]).append("\r\n");
        sb.append("Content-Length: ").append(length).append("\r\n");
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes("UTF-8"));
    }

    /* ------------------------------------------------------------------ files */

    public static String safeName(String raw) {
        if (raw == null) return null;
        String s = raw.replace('\\', '/');
        int slash = s.lastIndexOf('/');
        if (slash >= 0) s = s.substring(slash + 1);
        s = s.replaceAll("[\\u0000-\\u001f\\u007f]", "").replaceAll("^\\.+", "").trim();
        if (s.length() == 0 || s.equals(".") || s.equals("..")) return null;
        return s.length() > 180 ? s.substring(0, 180) : s;
    }

    public static String safeRel(String raw) {
        if (raw == null) return "";
        String[] segs = raw.replace('\\', '/').split("/");
        StringBuilder sb = new StringBuilder();
        int used = 0;
        for (String seg : segs) {
            String s = seg.replaceAll("[\\u0000-\\u001f\\u007f]", "").trim();
            if (s.length() == 0 || s.equals(".") || s.equals("..")) continue;
            if (s.length() > 120) s = s.substring(0, 120);
            if (sb.length() > 0) sb.append('/');
            sb.append(s);
            if (++used >= 12) break;
        }
        return sb.toString();
    }

    private static boolean isInside(File base, File f) {
        try {
            String b = base.getCanonicalPath();
            String p = f.getCanonicalPath();
            return p.equals(b) || p.startsWith(b + File.separator);
        } catch (IOException e) { return false; }
    }

    private static void copy(File from, File to) throws IOException {
        FileInputStream in = new FileInputStream(from);
        FileOutputStream out = new FileOutputStream(to);
        try {
            byte[] buf = new byte[65536];
            int r;
            while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
        } finally {
            in.close();
            out.close();
        }
    }

    /* A completed transfer, written where it can be read back.
     *
     * The engine forgot every transfer the moment it finished, which is why no screen could honestly
     * show a history or a list of devices: there was nothing to show. One JSON object per line,
     * appended; /api/transfers reads the tail back. A device is not stored separately - it falls out
     * of the "from" field of these lines, which is the only place the app ever learns about one. */
    private synchronized void logTransfer(String kind, String name, long size, String sha) {
        try {
            String from = REMOTE.get();
            if (from == null) from = "";
            StringBuilder sb = new StringBuilder(192);
            sb.append("{\"kind\":\"").append(kind).append("\",\"name\":").append(q(name))
              .append(",\"size\":").append(size)
              .append(",\"sha256\":").append(q(sha == null ? "" : sha))
              .append(",\"from\":").append(q(from))
              .append(",\"at\":").append(System.currentTimeMillis()).append("}\n");
            FileOutputStream fos = new FileOutputStream(logFile, true);
            try { fos.write(sb.toString().getBytes("UTF-8")); } finally { fos.close(); }
        } catch (Throwable t) {
            android.util.Log.w("FERRY", "transfer log: " + t);
        }
    }

    /** The last two hundred lines of the log, as JSON. No log yet is an empty list, not an error. */
    private String transfersJson() {
        StringBuilder sb = new StringBuilder("{\"transfers\":[");
        java.io.BufferedReader r = null;
        try {
            if (logFile.exists()) {
                java.util.ArrayDeque<String> keep = new java.util.ArrayDeque<String>();
                r = new java.io.BufferedReader(new java.io.InputStreamReader(new java.io.FileInputStream(logFile), "UTF-8"));
                String line;
                while ((line = r.readLine()) != null) {
                    line = line.trim();
                    if (line.length() == 0) continue;
                    keep.addLast(line);
                    while (keep.size() > 200) keep.removeFirst();
                }
                boolean first = true;
                for (String l : keep) {
                    if (!first) sb.append(',');
                    sb.append(l);
                    first = false;
                }
            }
        } catch (Throwable t) {
            android.util.Log.w("FERRY", "transfers read: " + t);
        } finally {
            if (r != null) { try { r.close(); } catch (Throwable t) {} }
        }
        sb.append("]}");
        return sb.toString();
    }

    private static String sha256(File f) throws IOException {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            FileInputStream in = new FileInputStream(f);
            try {
                byte[] buf = new byte[65536];
                int r;
                while ((r = in.read(buf)) > 0) md.update(buf, 0, r);
            } finally {
                in.close();
            }
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private static String mime(String name) {
        String n = name.toLowerCase(Locale.US);
        if (n.endsWith(".html") || n.endsWith(".htm")) return "text/html; charset=utf-8";
        if (n.endsWith(".css")) return "text/css; charset=utf-8";
        if (n.endsWith(".js")) return "text/javascript; charset=utf-8";
        if (n.endsWith(".json")) return "application/json; charset=utf-8";
        if (n.endsWith(".webmanifest")) return "application/manifest+json";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".txt")) return "text/plain; charset=utf-8";
        if (n.endsWith(".mp4")) return "video/mp4";
        if (n.endsWith(".mp3")) return "audio/mpeg";
        if (n.endsWith(".pdf")) return "application/pdf";
        if (n.endsWith(".zip")) return "application/zip";
        if (n.endsWith(".apk")) return "application/vnd.android.package-archive";
        return "application/octet-stream";
    }

    private static String httpDate(long ms) {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US);
        f.setTimeZone(java.util.TimeZone.getTimeZone("GMT"));
        return f.format(new java.util.Date(ms));
    }

    private static String urlEncode(String s) {
        try {
            return java.net.URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) { return s; }
    }

    private static String decode(String s) {
        try { return URLDecoder.decode(s, "UTF-8"); } catch (Exception e) { return s; }
    }

    private static long parseLong(String s, long d) {
        if (s == null) return d;
        try { return Long.parseLong(s.trim()); } catch (NumberFormatException e) { return d; }
    }

    private static String param(String query, String key) {
        if (query == null) return null;
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0 && pair.substring(0, eq).equals(key)) return decode(pair.substring(eq + 1));
        }
        return null;
    }

    /** The four fields the init call carries, read without pulling in a JSON library. */
    private static Map<String, String> flatJson(String body) {
        Map<String, String> out = new HashMap<String, String>();
        if (body == null) return out;
        int i = 0;
        while (i < body.length()) {
            int k1 = body.indexOf('"', i);
            if (k1 < 0) break;
            int k2 = body.indexOf('"', k1 + 1);
            if (k2 < 0) break;
            String key = body.substring(k1 + 1, k2);
            int colon = body.indexOf(':', k2);
            if (colon < 0) break;
            int v = colon + 1;
            while (v < body.length() && Character.isWhitespace(body.charAt(v))) v++;
            if (v < body.length() && body.charAt(v) == '"') {
                int e = v + 1;
                StringBuilder sb = new StringBuilder();
                while (e < body.length() && body.charAt(e) != '"') {
                    if (body.charAt(e) == '\\' && e + 1 < body.length()) e++;
                    sb.append(body.charAt(e));
                    e++;
                }
                out.put(key, sb.toString());
                i = e + 1;
            } else {
                int e = v;
                while (e < body.length() && ",}".indexOf(body.charAt(e)) < 0) e++;
                out.put(key, body.substring(v, e).trim());
                i = e;
            }
        }
        return out;
    }

    /* ------------------------------------------------------------------ records */

    private void saveRecord(Upload u) {
        Properties p = new Properties();
        p.setProperty("id", u.id);
        p.setProperty("key", u.key);
        p.setProperty("name", u.name);
        p.setProperty("rel", u.rel);
        p.setProperty("size", String.valueOf(u.size));
        p.setProperty("lastModified", String.valueOf(u.lastModified));
        try {
            FileOutputStream out = new FileOutputStream(new File(partsDir, u.id + ".meta"));
            p.store(out, "ferry upload");
            out.close();
        } catch (IOException e) { /* a record we cannot write still works in memory */ }
    }

    /** Resume survives the service being killed: the part file and its record are both on disk. */
    private void loadRecords() {
        File[] metas = partsDir.listFiles();
        if (metas == null) return;
        for (File m : metas) {
            if (!m.getName().endsWith(".meta")) continue;
            Properties p = new Properties();
            try {
                FileInputStream in = new FileInputStream(m);
                p.load(in);
                in.close();
                Upload u = new Upload();
                u.id = p.getProperty("id");
                u.key = p.getProperty("key");
                u.name = p.getProperty("name");
                u.rel = p.getProperty("rel", "");
                u.size = parseLong(p.getProperty("size"), 0);
                u.lastModified = parseLong(p.getProperty("lastModified"), 0);
                u.part = new File(partsDir, u.id + ".part");
                if (u.part.exists()) {
                    u.received = u.part.length();
                    uploads.put(u.id, u);
                    byKey.put(u.key, u.id);
                }
            } catch (IOException e) { /* a record we cannot read is a record we drop */ }
        }
    }

    static final class Upload {
        String id;
        String key;
        String name;
        String rel = "";
        long size;
        long lastModified;
        long received;
        File part;
    }
}
