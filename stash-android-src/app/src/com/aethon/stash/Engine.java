package com.aethon.stash;

import android.content.Context;
import android.util.Log;

import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.youtubedl_android.YoutubeDLResponse;
import com.yausername.youtubedl_android.mapper.VideoInfo;

import java.io.File;

import kotlin.Unit;
import kotlin.jvm.functions.Function3;

/**
 * The download engine.
 *
 * init() proves the engine works before it says so: it unpacks the payload, then runs the binary
 * and reads its version back. A payload that unpacks but will not execute is a failure, not a
 * success with an empty string in it - which is what shipped in 1.0.3, where init logged "ok" and
 * the version came back null while nothing could run.
 *
 * On that null version: YoutubeDL.versionName() only reads a version recorded by the updater, so
 * null on a fresh install is a missing label, not a failure. That is why the proof here is a real
 * command with a real exit code.
 */
public final class Engine {
    private static final String TAG = "STASH";

    public interface Tick { void onTick(float pct, long eta, String line); }

    private static volatile boolean ready = false;
    private static volatile String error = "";
    private static volatile String version = "";
    private static volatile String ffmpegPath = "";
    private static volatile String step = "not started";
    /** The engine's own debug output is for builds that can be debugged; a release prints only what a person needs. */
    private static volatile boolean verbose = false;

    /** Returns true only when the engine has answered for itself. */
    public static synchronized boolean init(Context c) {
        if (ready) return true;
        if (error.length() > 0) return false;
        error = "";
        try { verbose = (c.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0; } catch (Throwable t) { verbose = false; }
        version = "";
        ffmpegPath = "";

        step = "unpacking";
        Log.d(TAG, "engine unpack start");
        long t0 = System.currentTimeMillis();
        try {
            YoutubeDL.getInstance().init(c);
            Log.d(TAG, "engine unpack returned in " + (System.currentTimeMillis() - t0) + "ms");
        } catch (Throwable t) {
            fail("unpack failed: " + msg(t));
            return false;
        }
        // ffmpeg has its own extractor and its own init. Without this call the payload in
        // lib/libffmpeg.zip.so is never unpacked, findFfmpeg finds nothing, and the app decides
        // conversion formats are off while the binary sits in the package unopened.
        step = "unpacking ffmpeg";
        t0 = System.currentTimeMillis();
        try {
            FFmpeg.getInstance().init(c);
            Log.d(TAG, "ffmpeg unpack returned in " + (System.currentTimeMillis() - t0) + "ms");
        } catch (Throwable t) {
            Log.d(TAG, "ffmpeg unpack failed after " + (System.currentTimeMillis() - t0) + "ms: " + msg(t));
        }

        step = "asking the engine for its version";
        String why = "";
        long tv = System.currentTimeMillis();
        for (int i = 0; i < 3; i++) {
            try {
                YoutubeDLRequest r = new YoutubeDLRequest("--version");
                YoutubeDLResponse resp = YoutubeDL.getInstance().execute(r);
                String out = resp.getOut() == null ? "" : resp.getOut().trim();
                String err = resp.getErr() == null ? "" : resp.getErr().trim();
                Log.d(TAG, "version probe: exit=" + resp.getExitCode() + " out=[" + out + "] err=[" + firstLine(err) + "]");
                if (resp.getExitCode() == 0 && out.length() > 0) {
                    version = out.split("\\s+")[0];
                    break;
                }
                why = "exit " + resp.getExitCode() + (err.length() > 0 ? ": " + firstLine(err) : "");
            } catch (Throwable t) {
                why = msg(t);
                Log.d(TAG, "version probe threw: " + why);
            }
            try { Thread.sleep(600); }
            catch (InterruptedException e) {
                // The flag is restored and the probe stops: a swallowed interrupt here leaves a probe loop that
                // keeps retrying and that nothing downstream can cancel, and the reason reaches the visible
                // "engine will not run (...)" line rather than disappearing.
                Thread.currentThread().interrupt();
                why = "interrupted while waiting to retry the version probe";
                break;
            }
        }
        if (version.length() == 0) {
            fail("engine will not run (" + why + ")");
            return false;
        }

        step = "looking for ffmpeg";
        File ff = findFfmpeg(c);
        ffmpegPath = ff == null ? "" : ff.getAbsolutePath();
        Log.d(TAG, "ffmpeg: " + (ff == null ? "no executable in the payload - conversion formats are off" : ff.getAbsolutePath()));

        step = "ready";
        // A timeout may have written an error while the unpack was still running; it did finish.
        error = "";
        ready = true;
        Log.d(TAG, "engine ready, version=" + version + " after " + (System.currentTimeMillis() - tv) + "ms of version probing");
        return true;
    }

    /** Give up waiting in a way the screen can show. */
    public static void timeout() {
        if (!ready && error.length() == 0) {
            error = "engine did not answer in time (last step: " + step + ")";
            Log.e(TAG, "engine failed: " + error);
        }
    }

    public static synchronized void reset() {
        ready = false;
        error = "";
        version = "";
        ffmpegPath = "";
        step = "not started";
    }

    public static boolean ready() { return ready; }
    public static String error() { return error; }
    public static String version() { return version; }
    public static String step() { return step; }
    public static boolean ffmpegAvailable() { return ffmpegPath.length() > 0; }

    private static void fail(String s) {
        ready = false;
        error = s;
        Log.e(TAG, "engine failed: " + s);
    }

    private static String msg(Throwable t) {
        String m = t.getMessage();
        return (m == null || m.length() == 0) ? t.toString() : m;
    }

    private static String firstLine(String s) {
        if (s == null) return "";
        int i = s.indexOf('\n');
        String one = i < 0 ? s : s.substring(0, i);
        return one.length() > 120 ? one.substring(0, 117) + "..." : one;
    }

    /**
     * The ffmpeg executable, which the engine runs from the APK's own library directory.
     *
     * There is no executable inside the ffmpeg package: FFmpeg.init unpacks usr/lib, and the binary
     * itself is the ELF shipped as libffmpeg.so in nativeLibraryDir. The engine passes
     * --ffmpeg-location for that file and puts the unpacked usr/lib on LD_LIBRARY_PATH itself, so
     * the only question here is whether both halves are present and runnable.
     */
    static File findFfmpeg(Context c) {
        try {
            File bin = new File(c.getApplicationInfo().nativeLibraryDir, "libffmpeg.so");
            File libs = new File(c.getNoBackupFilesDir(), "youtubedl-android/packages/ffmpeg/usr/lib");
            boolean usable = usable(bin, libs);
            Log.d(TAG, "ffmpeg payload: " + bin.getAbsolutePath() + " (exists=" + bin.exists()
                    + " len=" + bin.length() + " exec=" + bin.canExecute() + "), libs " + libs.getAbsolutePath()
                    + " (exists=" + libs.exists() + ") -> " + (usable ? "usable" : "not usable"));
            return usable ? bin : null;
        } catch (Throwable t) {
            Log.d(TAG, "ffmpeg payload could not be checked: " + msg(t));
            return null;
        }
    }

    /** The rule, without Android: an executable file and the shared libraries it runs against. */
    public static boolean usable(File bin, File libs) {
        return bin != null && bin.isFile() && bin.length() > 0 && bin.canExecute()
                && libs != null && libs.isDirectory();
    }

    private static File walk(File dir, int depth) {
        if (dir == null || depth > 5 || !dir.isDirectory()) return null;
        File[] kids = dir.listFiles();
        if (kids == null) return null;
        for (File f : kids) {
            if (f.isFile() && f.getName().equals("ffmpeg") && f.length() > 0) return f;
        }
        for (File f : kids) {
            if (f.isDirectory()) {
                File got = walk(f, depth + 1);
                if (got != null) return got;
            }
        }
        return null;
    }

    /** The last line the engine printed. Kept so a failure can say what the engine last said. */
    public static volatile String lastLine = "";

    /** The probe running now, if any. Kept so the next attempt can kill it instead of stacking. */
    private static volatile String probeId = "";

    /**
     * Kills the probe that is running, if one is.
     *
     * The sheet gives up at 30 s and the probe's own watchdog fires at 40, so a retry lands in
     * between, while the first engine is still alive. Without this, a retry starts a second engine
     * on top of a live one and every attempt that hangs leaves a child behind.
     */
    public static void killProbe() {
        String id = probeId;
        if (id.length() == 0) return;
        probeId = "";
        Log.d(TAG, "killing probe " + id);
        try {
            YoutubeDL.getInstance().destroyProcessById(id);
        } catch (Throwable t) {
            Log.d(TAG, "probe kill failed for " + id + ": " + msg(t));
        }
    }

    /**
     * Asks the engine what formats a link has.
     *
     * This does not call getInfo: it runs the engine itself with --dump-single-json and reads the
     * answer, because that gives the call a process id of our own. With an id we can bound the
     * wait and kill a process that never answers, and every line the engine prints goes to the
     * log. A probe that hangs with no way to see why is how 1.0.4 sat on "Reading the link...".
     */
    public static VideoInfo probe(String url) throws Exception {
        if (!ready) throw new Exception(L10n.t("err_engine") + " " + error);
        YoutubeDLRequest r = new YoutubeDLRequest(url);
        r.addOption("--no-playlist");
        r.addOption("--no-warnings");
        r.addOption("--socket-timeout", "20");
        r.addOption("--retries", "2");
        r.addOption("--no-progress");
        // Verbose on purpose while nothing has been proven on a device: with it the engine says
        // what it is doing line by line, and a stall names its own step instead of going silent.
        if (verbose) r.addOption("--verbose");
        r.addOption("--dump-single-json");
        killProbe();
        final String pid = "probe-" + System.currentTimeMillis();
        probeId = pid;
        lastLine = "";
        Log.d(TAG, "probe " + url + " (process " + pid + ")");
        final java.util.concurrent.atomic.AtomicBoolean done = new java.util.concurrent.atomic.AtomicBoolean(false);
        Thread wd = new Thread(new Runnable() {
            public void run() {
                try { Thread.sleep(40000); } catch (InterruptedException e) { return; }
                if (done.get()) return;
                Log.e(TAG, "probe watchdog: no answer after 40s, last line: " + lastLine);
                if (pid.equals(probeId)) probeId = "";
                try { YoutubeDL.getInstance().destroyProcessById(pid); } catch (Throwable t) { Log.e(TAG, "probe watchdog could not kill " + pid, t); }
            }
        });
        wd.setDaemon(true);
        wd.start();
        YoutubeDLResponse resp;
        try {
            resp = YoutubeDL.getInstance().execute(r, pid, new Function3<Float, Long, String, Unit>() {
                public Unit invoke(Float pct, Long eta, String line) {
                    if (line != null && line.length() > 0) {
                        lastLine = line;
                        Log.d(TAG, "probe line: " + line);
                    }
                    return Unit.INSTANCE;
                }
            });
        } catch (Throwable t) {
            // The call threw while the child may still be running: do not leave it behind.
            killProbe();
            String m = t.getMessage();
            throw new Exception(m == null || m.length() == 0 ? t.toString() : ErrorText.pick(m));
        } finally {
            done.set(true);
            if (pid.equals(probeId)) probeId = "";
        }
        String out = resp.getOut() == null ? "" : resp.getOut();
        String err = resp.getErr() == null ? "" : resp.getErr();
        Log.d(TAG, "probe exit=" + resp.getExitCode() + " out=" + out.length() + "B err=[" + firstLine(err) + "]");
        if (resp.getExitCode() != 0) {
            String why = ErrorText.pick(err);
            throw new Exception(why.length() > 0 ? why : "the engine exited " + resp.getExitCode());
        }
        VideoInfo info = parseInfo(out);
        Log.d(TAG, "probe ok: " + (info == null ? "no info" : info.getTitle()));
        return info;
    }

    /** Reads the engine's --dump-single-json answer. A field we do not know about is not an error. */
    public static VideoInfo parseInfo(String out) throws Exception {
        if (out == null || out.trim().length() == 0) throw new Exception("the engine returned nothing");
        String json = null;
        String[] lines = out.split("\n");
        for (int i = 0; i < lines.length; i++) {
            String t = lines[i].trim();
            if (t.startsWith("{")) json = t;
        }
        if (json == null) throw new Exception("the engine returned no format data: " + firstLine(out));
        com.fasterxml.jackson.databind.ObjectMapper m = new com.fasterxml.jackson.databind.ObjectMapper();
        m.configure(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        return m.readValue(json, VideoInfo.class);
    }

    /**
     * Gets a video and an audio stream as two files, then joins them with the platform muxer.
     *
     * The tracks are copied, not re-encoded, so this needs no ffmpeg binary and loses nothing.
     */
    public static File fetchMerged(Context c, Store.Task t, final Tick tick) throws Exception {
        if (!ready) throw new Exception(L10n.t("err_engine") + " " + error);
        File dir = new File(t.dir);
        if (!dir.exists()) dir.mkdirs();
        String vBase = t.base + " [v]";
        String aBase = t.base + " [a]";
        // Audio first: the audio container decides which video container can be joined to it.
        Log.d(TAG, "merge audio: " + t.audioFormat);
        runOne(t.url, t.audioFormat, dir, aBase, t.id + "-a", scale(tick, 0f, 30f));
        if (t.stop) { cleanupStreams(dir, t.base); throw new Exception("stopped"); }
        File a = find(dir, aBase);
        if (a == null) throw new Exception("the audio stream did not download");
        Log.d(TAG, "audio ok: " + a.getName() + " " + a.length() + " bytes, file says " + Remux.describe(a));
        String aext0 = extOf(a);
        boolean opusAudio = "webm".equals(aext0) || "opus".equals(aext0) || "ogg".equals(aext0) || "oga".equals(aext0);
        String vFormat = opusAudio ? t.videoFormat.replace("[ext=mp4]", "[ext=webm]") : t.videoFormat;
        Log.d(TAG, "merge video: " + vFormat);
        runOne(t.url, vFormat, dir, vBase, t.id + "-v", scale(tick, 30f, 85f));
        File v = find(dir, vBase);
        if (t.stop) { cleanupStreams(dir, t.base); throw new Exception("stopped"); }
        if (v == null) {
            a.delete();
            throw new Exception("the video stream did not download");
        }
        // The container follows what actually arrived, not what the plan expected: H.264+AAC go in
        // MP4, and only a WebM pair can go in WebM.
        String vext = extOf(v), aext = extOf(a);
        String ext;
        if ("webm".equals(vext) && "webm".equals(aext)) ext = "webm";
        else ext = "mp4";
        Log.d(TAG, "merge pair: " + vext + " + " + aext + " -> " + ext);
        File out = new File(dir, t.base + "." + ext);
        if (out.exists()) out.delete();
        if (tick != null) tick.onTick(90f, -1L, "joining the tracks");
        Log.d(TAG, "mux " + v.getName() + " + " + a.getName() + " -> " + out.getName());
        try {
            Remux.merge(v, a, out, ext);
        } catch (Exception e) {
            Log.e(TAG, "mux failed", e);
            v.delete();
            a.delete();
            throw e;
        }
        if (!out.exists() || out.length() == 0) {
            v.delete();
            a.delete();
            throw new Exception("the joined file was not written");
        }
        v.delete();
        a.delete();
        Log.d(TAG, "merged ok: " + out.getName() + " " + out.length() + " bytes, file says " + Remux.describe(out));
        // Named here, at the only place that knows the joined file exists and is non-empty, and before the
        // tick and the return: a stop that arrives after this line has nothing left to cancel.
        t.complete = true;
        if (tick != null) tick.onTick(100f, -1L, "joined " + out.getName());
        return out;
    }

    private static void runOne(String url, String format, File dir, String base, String id, final Tick tick) throws Exception {
        YoutubeDLRequest r = new YoutubeDLRequest(url);
        r.addOption("-f", format);
        r.addOption("-o", new File(dir, base + ".%(ext)s").getAbsolutePath());
        r.addOption("--no-playlist");
        r.addOption("--newline");
        r.addOption("--no-mtime");
        r.addOption("--retries", "5");
        r.addOption("--socket-timeout", "20");
        Log.d(TAG, "stream start fmt=" + format);
        YoutubeDL.getInstance().execute(r, id, new Function3<Float, Long, String, Unit>() {
            public Unit invoke(Float pct, Long eta, String line) {
                Log.d(TAG, "stream line: " + line);
                if (tick != null) tick.onTick(pct == null ? -1f : pct.floatValue(), eta == null ? -1L : eta.longValue(), line);
                return Unit.INSTANCE;
            }
        });
        Log.d(TAG, "stream finished id=" + id);
    }

    /** Maps a stream's own 0..100 into a slice of the task's overall progress. */
    private static Tick scale(final Tick inner, final float from, final float to) {
        if (inner == null) return null;
        return new Tick() {
            public void onTick(float pct, long eta, String line) {
                float p = pct < 0 ? from : from + (to - from) * Math.max(0f, Math.min(1f, pct / 100f));
                inner.onTick(p, eta, line);
            }
        };
    }

    public static String extOf(File f) {
        String n = f.getName();
        int i = n.lastIndexOf('.');
        return i < 0 ? "" : n.substring(i + 1).toLowerCase();
    }

    /**
     * Removes the half-streams a stopped merged download left behind.
     *
     * A merged download arrives as two streams named "base [a]" and "base [v]". If it is stopped between
     * them, the stream that already finished is a complete file under a name nobody asked for, and the
     * library lists it as a download. The streams that finished are not resumable and are not the thing the
     * person wanted, so they go. The .part files stay: those are what the next attempt continues from.
     */
    public static int cleanupStreams(File dir, String base) {
        if (dir == null || base == null || base.length() == 0) return 0;
        File[] all = dir.listFiles();
        if (all == null) return 0;
        String prefix = base + " [";
        int n = 0;
        for (int i = 0; i < all.length; i++) {
            File f = all[i];
            if (!f.isFile()) continue;
            String nm = f.getName();
            if (!nm.startsWith(prefix)) continue;
            if (nm.endsWith(".part") || nm.endsWith(".ytdl")) continue;
            if (f.delete()) n++;
        }
        return n;
    }

    static File find(File dir, String base) {
        File[] fs = dir.listFiles();
        if (fs == null) return null;
        File best = null;
        for (int i = 0; i < fs.length; i++) {
            File f = fs[i];
            if (!f.isFile()) continue;
            if (!f.getName().startsWith(base + ".")) continue;
            if (f.getName().endsWith(".part") || f.getName().endsWith(".ytdl")) continue;
            if (best == null || f.length() > best.length()) best = f;
        }
        return best;
    }

    private static boolean extrasWanted(Context c, Store.Task t) {
        if (!ffmpegAvailable()) return false;
        return Prefs.embedMeta(c) || Prefs.embedThumb(c) || (Prefs.subs(c) && !t.audio);
    }

    /** Subtitle languages: the app's own language and English, as patterns so "en" also takes "en-US". */
    static String subLangs(String appCode) {
        String base = appCode == null || appCode.length() == 0 ? "en" : appCode.split("-")[0];
        return "en".equals(base) ? "en.*" : base + ".*,en.*";
    }

    private static boolean embedFailure(String m) {
        if (m == null) return false;
        String low = m.toLowerCase(java.util.Locale.ROOT);
        return low.contains("ffmpeg") || low.contains("thumbnail") || low.contains("embed") || low.contains("subtitle")
                || low.contains("postprocess") || low.contains("conversion failed") || low.contains("atomicparsley") || low.contains("mutagen");
    }

    /**
     * Downloads with the extras the person turned on. If the extras are what broke it (a thumbnail the container
     * cannot hold, a subtitle track it cannot take), the file is fetched again without them rather than lost.
     */
    public static void download(Context c, Store.Task t, final Tick tick) throws Exception {
        boolean extras = extrasWanted(c, t);
        try {
            downloadOnce(c, t, tick, extras);
        } catch (Throwable e) {
            String m = e.getMessage();
            if (t.stop || !extras || !embedFailure(m)) {
                if (e instanceof Exception && (m == null || m.length() == 0 || m.indexOf('\n') < 0)) throw (Exception) e;
                throw new Exception(m == null || m.length() == 0 ? e.toString() : ErrorText.pick(m));
            }
            Log.d(TAG, "extras failed, trying again without them: " + ErrorText.pick(m));
            downloadOnce(c, t, tick, false);
        }
    }

    /** Stops every process this task may have started: the plain download and both halves of a joined one. */
    public static void stop(Store.Task t) {
        if (t == null) return;
        t.stop = true;
        cancel(t.id);
        cancel(t.id + "-a");
        cancel(t.id + "-v");
    }

    /** The title of one link, read before its download starts. Empty when it cannot be had. */
    public static String quickTitle(String url) {
        if (!ready) return "";
        try {
            YoutubeDLRequest r = new YoutubeDLRequest(url);
            r.addOption("--no-playlist");
            r.addOption("--no-warnings");
            r.addOption("--socket-timeout", "20");
            r.addOption("--retries", "2");
            r.addOption("--print", "%(title)s");
            YoutubeDLResponse resp = YoutubeDL.getInstance().execute(r);
            if (resp.getExitCode() != 0) return "";
            String out = resp.getOut() == null ? "" : resp.getOut().trim();
            int nl = out.indexOf('\n');
            if (nl > 0) out = out.substring(0, nl);
            out = out.trim();
            return "NA".equals(out) ? "" : out;
        } catch (Throwable t) {
            Log.d(TAG, "quick title failed: " + msg(t));
            return "";
        }
    }

    private static volatile String playlistId = "";

    public static void killPlaylist() {
        String id = playlistId;
        if (id.length() == 0) return;
        playlistId = "";
        cancel(id);
    }

    /** The entries of a playlist link, without opening each one. */
    public static java.util.List<PlaylistLogic.Item> probePlaylist(String url) throws Exception {
        if (!ready) throw new Exception(L10n.t("err_engine") + " " + error);
        YoutubeDLRequest r = new YoutubeDLRequest(url);
        r.addOption("--flat-playlist");
        r.addOption("--no-warnings");
        r.addOption("--playlist-end", "200");
        r.addOption("--socket-timeout", "20");
        r.addOption("--retries", "2");
        r.addOption("--print", PlaylistLogic.PRINT);
        killPlaylist();
        final String pid = "plist-" + System.currentTimeMillis();
        playlistId = pid;
        YoutubeDLResponse resp;
        try {
            resp = YoutubeDL.getInstance().execute(r, pid, new Function3<Float, Long, String, Unit>() {
                public Unit invoke(Float pct, Long eta, String line) { return Unit.INSTANCE; }
            });
        } catch (Throwable t) {
            String m = t.getMessage();
            throw new Exception(m == null || m.length() == 0 ? t.toString() : ErrorText.pick(m));
        } finally {
            if (pid.equals(playlistId)) playlistId = "";
        }
        java.util.List<PlaylistLogic.Item> items = PlaylistLogic.parse(resp.getOut());
        if (items.isEmpty()) {
            String why = ErrorText.pick(resp.getErr());
            throw new Exception(why.length() > 0 ? why : "nothing was found in this list");
        }
        return items;
    }

    private static void downloadOnce(Context c, Store.Task t, final Tick tick, boolean extras) throws Exception {
        if (!ready) throw new Exception(L10n.t("err_engine") + " " + error);
        File dir = new File(t.dir);
        if (!dir.exists()) dir.mkdirs();
        YoutubeDLRequest r = new YoutubeDLRequest(t.url);
        r.addOption("-f", t.format);
        r.addOption("-o", Resume.outputTemplate(dir, t.base));
        Log.d(TAG, "download: " + Resume.describe(dir, t.base));
        r.addOption("--no-playlist");
        r.addOption("--newline");
        r.addOption("--no-mtime");
        r.addOption("--retries", "5");
        r.addOption("--socket-timeout", "20");
        if (ffmpegAvailable()) {
            if (t.audio && "mp3".equals(t.container)) {
                r.addOption("-x");
                r.addOption("--audio-format", "mp3");
                r.addOption("--audio-quality", "0");
            } else if (t.audio && "m4a".equals(t.container)) {
                r.addOption("-x");
                r.addOption("--audio-format", "m4a");
            }
            // A pair of streams is joined into an MP4 the phone and WhatsApp can play, and the sort prefers
            // H.264 and AAC at the chosen size, because VP9 and Opus would otherwise end up in WebM or MKV.
            if (!t.audio && "mp4".equals(t.container) && t.format != null && t.format.indexOf('+') > 0) {
                r.addOption("--merge-output-format", "mp4");
                r.addOption("-S", "res,vcodec:h264,acodec:m4a");
            }
            if (extras) {
                if (Prefs.embedMeta(c)) r.addOption("--embed-metadata");
                String ct = t.container == null ? "" : t.container;
                boolean holdsArt = "mp4".equals(ct) || "m4a".equals(ct) || "mp3".equals(ct);
                if (Prefs.embedThumb(c) && holdsArt) {
                    r.addOption("--embed-thumbnail");
                    r.addOption("--convert-thumbnails", "jpg");
                }
                if (Prefs.subs(c) && !t.audio) {
                    r.addOption("--write-subs");
                    r.addOption("--sub-langs", subLangs(L10n.code()));
                    r.addOption("--embed-subs");
                }
            }
        }
        Function3<Float, Long, String, Unit> cb = new Function3<Float, Long, String, Unit>() {
            public Unit invoke(Float pct, Long eta, String line) {
                Log.d(TAG, "line: " + line);
                if (line != null && line.length() > 0) lastLine = line;
                if (tick != null) tick.onTick(pct == null ? -1f : pct.floatValue(), eta == null ? -1L : eta.longValue(), line);
                return Unit.INSTANCE;
            }
        };
        // A download that goes quiet is the same defect as a probe that hangs: say so while it is
        // happening, so a log taken later can tell "still working" from "stopped and nobody knew".
        final java.util.concurrent.atomic.AtomicBoolean live = new java.util.concurrent.atomic.AtomicBoolean(true);
        Thread quiet = new Thread(new Runnable() {
            public void run() {
                int secs = 0;
                while (live.get()) {
                    try { Thread.sleep(60000); } catch (InterruptedException e) { return; }
                    if (!live.get()) return;
                    secs += 60;
                    Log.d(TAG, "download still running after " + secs + "s, last line: " + lastLine);
                }
            }
        });
        quiet.setDaemon(true);
        quiet.start();
        Log.d(TAG, "download start fmt=" + t.format + " url=" + t.url);
        try {
            YoutubeDL.getInstance().execute(r, t.id, cb);
            Log.d(TAG, "download finished id=" + t.id);
        } catch (Throwable t2) {
            Log.e(TAG, "download failed", t2);
            throw t2;
        } finally {
            live.set(false);
        }
    }

    public static void cancel(String id) {
        try { YoutubeDL.getInstance().destroyProcessById(id); } catch (Throwable t) { }
    }

    public static String update(Context c) throws Exception {
        Object st = YoutubeDL.getInstance().updateYoutubeDL(c, YoutubeDL.UpdateChannel._STABLE);
        String v = YoutubeDL.getInstance().versionName(c);
        if (v != null && v.length() > 0) version = v;
        return String.valueOf(st);
    }
}
