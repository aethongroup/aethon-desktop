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

    /**
     * Every half file the engine left for a base, largest first.
     *
     * yt-dlp names its half file after the destination it was going to write, extension included: a
     * download of "A title.mp4" leaves "A title.mp4.part", not "A title.part". The app cannot know that
     * extension in advance, because the engine picks it, so the only honest way to find the half file is
     * to look for one rather than to guess a name and then report that nothing is there.
     */
    public static File[] partsFor(File dir, String base) {
        if (dir == null || base == null || base.length() == 0) return new File[0];
        File[] all = dir.listFiles();
        if (all == null) return new File[0];
        java.util.ArrayList<File> found = new java.util.ArrayList<File>();
        String prefix = base + ".";
        for (int i = 0; i < all.length; i++) {
            File f = all[i];
            if (!f.isFile()) continue;
            String n = f.getName();
            if (!n.startsWith(prefix)) continue;
            if (!n.endsWith(".part")) continue;
            // <base>.*.part needs something between the dot and ".part": the extension the engine chose.
            // Without this, a file called "<base>.part" - which the engine never writes - would match.
            if (n.length() <= prefix.length() + ".part".length()) continue;
            found.add(f);
        }
        File[] out = found.toArray(new File[0]);
        java.util.Arrays.sort(out, new java.util.Comparator<File>() {
            public int compare(File a, File b) {
                if (b.length() < a.length()) return -1;
                if (b.length() > a.length()) return 1;
                return a.getName().compareTo(b.getName());
            }
        });
        return out;
    }

    /** The largest half file for a base, or null when the engine left none. */
    public static File partFor(File dir, String base) {
        File[] ps = partsFor(dir, base);
        return ps.length == 0 ? null : ps[0];
    }

    /**
     * Whether this task continues bytes that are already on disk rather than starting from zero.
     *
     * A task only counts as continuing when the engine's own half file is there and holds something: an
     * empty part file is a download that failed before its first byte, and calling that a resume would be
     * the same kind of claim this project keeps having to take back.
     */
    public static boolean continuesPartial(File dir, String base) {
        File part = partFor(dir, base);
        return part != null && part.length() > 0;
    }

    /**
     * The percentage a task starts at: the one it was saved with, but only if the bytes it describes are
     * still there.
     *
     * A percentage survives a restart because the queue is saved, but the file it was counting is not saved
     * with it - somebody can clear the download folder, or a cleaner can take the part - and the queue would
     * then show 60% over a download that is starting at zero. A number describing bytes that are gone is a
     * lie the person has no way to check.
     */
    public static float startingPercent(File dir, String base, float kept) {
        if (kept <= 0f) return 0f;
        return continuesPartial(dir, base) ? kept : 0f;
    }

    /** For a person reading a log line: what the next attempt will do with what is on disk. */
    public static String describe(File dir, String base) {
        File part = partFor(dir, base);
        if (part == null || part.length() == 0) return "no partial file, this attempt starts from the beginning";
        return String.format(Locale.ROOT, "continuing from %d bytes already in %s", part.length(), part.getName());
    }
}
