package com.aethon.stash;

import java.util.List;

/**
 * A download profile: a name for "the row a person would have picked", and the build it was picked on.
 *
 * The six profiles the product asks for are Best Available, High Quality, Balanced, Data Saver, Audio Only
 * and Custom. Five of them are a rule over the rows the source actually offers - the rows come from the
 * source's own format table, so a profile cannot promise a height the source does not have, and a profile
 * that finds nothing answers -1 rather than inventing a row.
 *
 * WHY A PROFILE CARRIES A BUILD. A saved profile is state the app trusts later: it decides what the next
 * download asks for, and it outlives the version that made it. What "High Quality" resolves to depends on
 * the row list, and the row list is built by this app's own code. A profile saved by one build and applied
 * by another is therefore a claim about a rule that may no longer exist - silently wrong, and invisible,
 * because the download it produces looks fine. So a saved profile records the commit and id_def it was made
 * under (BuildInfo.stamp), and a profile that does not match the running build is not applied: it is
 * reported as stale, with both stamps, so the person sees which build made it and which build is asking.
 *
 * Pure logic over Plan.Option, so every rule here is tested off the phone.
 */
public final class Profile {
    public static final String BEST = "best";
    public static final String HIGH = "high";
    public static final String BALANCED = "balanced";
    public static final String SAVER = "saver";
    public static final String AUDIO = "audio";
    public static final String CUSTOM = "custom";

    /** The profiles a person can pick, in the order the sheet offers them. */
    public static String[] names() {
        return new String[]{BEST, HIGH, BALANCED, SAVER, AUDIO, CUSTOM};
    }

    public static boolean known(String name) {
        if (name == null) return false;
        for (String n : names()) if (n.equals(name)) return true;
        return false;
    }

    /**
     * The row this profile asks for, as an index into the rows the source offers, or -1 when the source has
     * nothing that fits. Rows are ordered best-first by Plan, so "the first row at or below a height" is the
     * best row that fits.
     */
    public static int pick(String name, List<Plan.Option> opts) {
        if (opts == null || opts.size() == 0 || name == null) return -1;
        if (CUSTOM.equals(name) || !known(name)) return -1;
        if (AUDIO.equals(name)) {
            for (int i = 0; i < opts.size(); i++) {
                Plan.Option o = opts.get(i);
                if (o != null && o.audio) return i;
            }
            return -1;
        }
        int target = HIGH.equals(name) ? 1080 : BALANCED.equals(name) ? 720 : 0;
        if (BEST.equals(name)) {
            for (int i = 0; i < opts.size(); i++) if (opts.get(i) != null && !opts.get(i).audio) return i;
            return -1;
        }
        if (SAVER.equals(name)) {
            int smallest = -1;
            long bytes = Long.MAX_VALUE;
            for (int i = 0; i < opts.size(); i++) {
                Plan.Option o = opts.get(i);
                if (o == null || o.audio) continue;
                // A data saver that picks a 144p row nobody asked for is not saving data, it is choosing a
                // worse file than the person would accept; 360p is the floor, and below it the smallest
                // row that exists is still better than nothing.
                long b = o.approxBytes > 0 ? o.approxBytes : Long.MAX_VALUE;
                if (b < bytes) { bytes = b; smallest = i; }
            }
            if (smallest >= 0) {
                for (int i = 0; i < opts.size(); i++) {
                    Plan.Option o = opts.get(i);
                    if (o == null || o.audio) continue;
                    if (o.height > 0 && o.height < 360) continue;
                    if (o.approxBytes > 0 && o.approxBytes < bytes) { bytes = o.approxBytes; smallest = i; }
                }
            }
            return smallest;
        }
        for (int i = 0; i < opts.size(); i++) {
            Plan.Option o = opts.get(i);
            if (o == null || o.audio) continue;
            if (o.height <= target) return i;
        }
        return -1;
    }

    /**
     * Which profile this row answers to, read from the row itself: audio is Audio Only, 2160 and above is
     * Best Available, 1080 and above is High Quality, 720 and above is Balanced, anything shorter is Data
     * Saver, and a direct file with no height at all is Best Available. This is how a choice becomes a
     * record - the app writes down what the person asked for in the vocabulary the sheet offers, and a row
     * that fits none of them is Custom rather than a guess at their intent.
     */
    public static String nameFor(Plan.Option o) {
        if (o == null) return CUSTOM;
        if (o.audio) return AUDIO;
        if (o.height >= 2160) return BEST;
        if (o.height >= 1080) return HIGH;
        if (o.height >= 720) return BALANCED;
        if (o.height > 0) return SAVER;
        return BEST;
    }

    /**
     * Whether a saved profile was made by this build. A profile with no stamp at all is not applied either:
     * "saved by a build that did not record itself" is not the same as "made by this one", and the second
     * is what applying it would claim.
     */
    public static boolean madeByThisBuild(String savedStamp, BuildInfo build) {
        if (build == null) return false;
        if (savedStamp == null || savedStamp.trim().length() == 0) return false;
        return savedStamp.trim().equals(build.stamp());
    }

    /** The sentence for a profile that no longer matches, naming both stamps. "" when it matches. */
    public static String staleSentence(String savedStamp, BuildInfo build) {
        if (madeByThisBuild(savedStamp, build)) return "";
        if (build == null) return L10n.t("profile.unreadable");
        String made = savedStamp == null || savedStamp.trim().length() == 0 ? L10n.t("profile.unstamped") : savedStamp.trim();
        return L10n.t("profile.stale", made, build.stamp());
    }
}
