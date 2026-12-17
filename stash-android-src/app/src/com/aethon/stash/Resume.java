package com.aethon.stash;

import java.io.File;
import java.util.Locale;

/**
 * What happens to a download that was in flight when the process died.
 *
 * The engine writes to a name it can continue: yt-dlp keeps a `.part` beside the destination and,
 * unless it is told otherwise, carries on from the bytes already there. Nothing in this app ever
 * deletes a `.part` or a `.ytdl`, so the half file outlives the process, and the task that comes
 * back from the saved queue is handed the same output path it had before.
 *
 * That chain is the whole reason a killed download resumes rather than starting again. It used to be
 * a comment in DownloadService; here it is a value a test can read.
 */
public final class Resume {
    private Resume() { }

    /** The output template the engine is given, which is also where a `.part` will appear. */
    public static String outputTemplate(File dir, String base) {
        return new File(dir, base + ".%(ext)s").getAbsolutePath();
    }

    /** The half file for a destination base, whatever extension the engine was going to write. */
    public static File partFor(File dir, String base) {
        return new File(dir, base + ".part");
    }

    /**
     * Whether this task continues bytes that are already on disk rather than starting from zero.
     *
     * A task only counts as continuing when its own `.part` is there and holds something: an empty
     * part file is a download that failed before its first byte, and calling that a resume would be
     * the same kind of claim this project keeps having to take back.
     */
    public static boolean continuesPartial(File dir, String base) {
        if (dir == null || base == null || base.length() == 0) return false;
        File part = partFor(dir, base);
        return part.isFile() && part.length() > 0;
    }

    /** For a person reading a log line: what the next attempt will do with what is on disk. */
    public static String describe(File dir, String base) {
        if (!continuesPartial(dir, base)) return "no partial file, this attempt starts from the beginning";
        long bytes = partFor(dir, base).length();
        return String.format(Locale.ROOT, "continuing from %d bytes already in %s", bytes, partFor(dir, base).getName());
    }
}
