package com.aethon.stash;

import android.media.MediaMetadataRetriever;

import java.io.File;

/**
 * The platform's answer to "how long is this and how big is the picture".
 *
 * Only video and audio are opened: a picture's size is not read here, because the retriever is a media
 * decoder and asking it about a PDF is a way to spend time to learn nothing. Every failure is a file the
 * library still lists, with no duration, which is the honest state: the row is real, the metadata is unknown.
 */
public final class MediaProbe implements LibraryIndex.Probe {
    public void fill(MediaItem it, File f) {
        if (it == null || f == null) return;
        if (it.kind != MediaKind.VIDEO && it.kind != MediaKind.AUDIO) return;
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(f.getAbsolutePath());
            it.durationMs = num(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            if (it.kind == MediaKind.VIDEO) {
                it.width = (int) num(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
                it.height = (int) num(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
                // A rotated phone video stores its size the other way round. Reporting the stored size would
                // tell a person their landscape video is portrait.
                String rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
                if ("90".equals(rot) || "270".equals(rot)) { int w = it.width; it.width = it.height; it.height = w; }
            }
        } catch (Throwable t) {
            Diag.w("no metadata could be read for " + it.name + "; the row stays, the duration is unknown", t);
        } finally {
            try { r.release(); } catch (Throwable t) { Diag.w("the metadata reader would not release for " + it.name, t); }
        }
    }

    private static long num(String s) {
        if (s == null || s.length() == 0) return 0;
        try { return Long.parseLong(s.trim()); } catch (Exception e) { return 0; }
    }
}
