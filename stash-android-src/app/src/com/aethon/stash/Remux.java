package com.aethon.stash;

import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.os.Build;
import android.util.Log;

import java.io.File;
import java.nio.ByteBuffer;

/**
 * Joins a video-only file and an audio-only file into one, by copying the tracks.
 *
 * This is a remux, not a transcode: the encoded samples are written unchanged, so nothing is
 * re-encoded, no quality is lost, no binary is needed and no codec library is shipped. That is how
 * a site that stores 1080p as two streams can still be saved as one file on a phone that has no
 * ffmpeg at all.
 */
public final class Remux {
    private static final String TAG = "STASH";

    /** MP4 always; WebM only where the platform muxer writes it. */
    public static boolean supported(String container) {
        if (container == null) return false;
        if ("mp4".equals(container)) return true;
        return "webm".equals(container) && Build.VERSION.SDK_INT >= 29;
    }

    public static void merge(File video, File audio, File out, String container) throws Exception {
        if (!supported(container)) throw new Exception("this phone cannot write " + container + " files");
        MediaExtractor vx = new MediaExtractor();
        MediaExtractor ax = new MediaExtractor();
        MediaMuxer mux = null;
        try {
            vx.setDataSource(video.getAbsolutePath());
            ax.setDataSource(audio.getAbsolutePath());
            int vTrack = first(vx, "video/");
            int aTrack = first(ax, "audio/");
            if (vTrack < 0) throw new Exception("no video track in " + video.getName());
            if (aTrack < 0) throw new Exception("no audio track in " + audio.getName());
            MediaFormat vf = vx.getTrackFormat(vTrack);
            MediaFormat af = ax.getTrackFormat(aTrack);
            vx.selectTrack(vTrack);
            ax.selectTrack(aTrack);
            int flags = "webm".equals(container)
                    ? MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM
                    : MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4;
            mux = new MediaMuxer(out.getAbsolutePath(), flags);
            int outV = mux.addTrack(vf);
            int outA = mux.addTrack(af);
            Log.d(TAG, "mux tracks: video " + vf.getString(MediaFormat.KEY_MIME) + " audio " + af.getString(MediaFormat.KEY_MIME));
            mux.start();
            long vEnd = copy(vx, mux, outV, 0L);
            long aEnd = copy(ax, mux, outA, 0L);
            mux.stop();
            Log.d(TAG, "mux done: video ends at " + vEnd + "us, audio ends at " + aEnd + "us");
        } finally {
            try { if (mux != null) mux.release(); } catch (Throwable t) { }
            try { vx.release(); } catch (Throwable t) { }
            try { ax.release(); } catch (Throwable t) { }
        }
    }

    /** What the finished file itself says it is: resolution and duration read back from disk. */
    public static String describe(File f) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(f.getAbsolutePath());
            String w = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH);
            String h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT);
            String ms = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            String ac = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO);
            long dur = ms == null ? 0 : Long.parseLong(ms);
            return (w == null || h == null ? "unknown size" : w + "x" + h)
                    + ", " + (dur / 1000) + "." + ((dur % 1000) / 100) + "s"
                    + ", audio=" + ("yes".equals(ac) ? "yes" : "no");
        } catch (Throwable t) {
            return "unreadable (" + t + ")";
        } finally {
            try { r.release(); } catch (Throwable t) { }
        }
    }

    private static int first(MediaExtractor ex, String prefix) {
        for (int i = 0; i < ex.getTrackCount(); i++) {
            MediaFormat f = ex.getTrackFormat(i);
            String mime = f == null ? null : f.getString(MediaFormat.KEY_MIME);
            if (mime != null && mime.startsWith(prefix)) return i;
        }
        return -1;
    }

    /** Copies every sample of one track. Returns the last presentation time seen. */
    private static long copy(MediaExtractor ex, MediaMuxer mux, int track, long offsetUs) {
        ByteBuffer buf = ByteBuffer.allocateDirect(4 * 1024 * 1024);
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        long last = 0;
        while (true) {
            buf.clear();
            int size = ex.readSampleData(buf, 0);
            if (size < 0) break;
            long when = ex.getSampleTime();
            info.offset = 0;
            info.size = size;
            info.presentationTimeUs = when + offsetUs;
            info.flags = ex.getSampleFlags();
            mux.writeSampleData(track, buf, info);
            last = info.presentationTimeUs;
            ex.advance();
        }
        return last;
    }
}
