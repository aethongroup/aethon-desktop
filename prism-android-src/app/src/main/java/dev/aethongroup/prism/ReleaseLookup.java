package dev.aethongroup.prism;

/**
 * What a look at the release list found, said in words, and which tags are ours.
 *
 * newestRelease() answered null for every one of these facts: the list came back empty, the walk ran
 * out of pages, the list answered and carries no PRISM entry at all, or it carries ours and none has an
 * APK this app can install. The caller turned all of them into a silent return, so "you are up to date"
 * and "this check established nothing" were the same event - and an absent entry is the one nobody
 * checks. This file is the pure half of that distinction, so it can be proved without a phone: it takes
 * numbers and strings and returns a sentence, with no Android or JSON on its imports.
 */
final class ReleaseLookup {

    private ReleaseLookup() {
    }

    /** True when this tag names a build of this product: the prefix, and something after it. */
    static boolean namesThisProduct(String tag, String prefix) {
        if (tag == null || prefix == null || prefix.length() == 0) return false;
        return tag.startsWith(prefix) && tag.length() > prefix.length();
    }

    /**
     * The sentence for a walk that found nothing to install.
     *
     * @param seen       releases the walk actually read
     * @param ours       releases whose tag names this product
     * @param pagesRead  pages the walk asked for
     * @param reachedEnd true when the walk saw the end of the list, so "carries none" is a fact about
     *                   the whole list rather than about the first few pages of it
     */
    static String explain(int seen, int ours, int pagesRead, boolean reachedEnd, String prefix) {
        if (ours > 0) {
            return "the release list carries " + ours + " " + prefix + " entr" + (ours == 1 ? "y" : "ies")
                    + " and none carries an APK asset this app can install";
        }
        if (reachedEnd) {
            return "the release list answered with " + seen + " release(s) and carries no " + prefix
                    + " entry";
        }
        return "the release list was read for " + pagesRead + " page(s) (" + seen + " release(s)) without "
                + "reaching its end, and those pages carry no " + prefix + " entry, so whether there is "
                + "a newer build was not established";
    }
}
