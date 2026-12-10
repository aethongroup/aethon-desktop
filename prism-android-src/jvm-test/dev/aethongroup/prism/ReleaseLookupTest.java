package dev.aethongroup.prism;

/**
 * The half of PRISM's update check that can be proved without a phone: which tags are ours, and what
 * the walk says when it found nothing to install. One case per fact, because the whole point is that
 * four different facts stopped being one silent return.
 *
 * Run with: javac -d out ReleaseLookup.java ReleaseLookupTest.java && java -cp out dev.aethongroup.prism.ReleaseLookupTest
 */
public final class ReleaseLookupTest {

    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) {
        namesOurTags();
        explainsTheFourFacts();

        System.out.println();
        System.out.println("passed " + passed + ", failed " + failed);
        if (failed > 0) System.exit(1);
    }

    private static void namesOurTags() {
        check("tag: ours", ReleaseLookup.namesThisProduct("prism-android-v1.0.5", "prism-android-v"), "ours");
        check("tag: another product's", !ReleaseLookup.namesThisProduct("nur-android-v1.0.5", "prism-android-v"), "nur");
        check("tag: the bare prefix is not a build", !ReleaseLookup.namesThisProduct("prism-android-v", "prism-android-v"), "bare prefix");
        check("tag: null", !ReleaseLookup.namesThisProduct(null, "prism-android-v"), "null tag");
        check("tag: null prefix", !ReleaseLookup.namesThisProduct("prism-android-v1.0.5", null), "null prefix");
        check("tag: empty prefix", !ReleaseLookup.namesThisProduct("prism-android-v1.0.5", ""), "empty prefix");
    }

    private static void explainsTheFourFacts() {
        String none = ReleaseLookup.explain(120, 0, 2, true, "prism-android-v");
        check("fact: the list answered and carries no entry of ours",
                none.contains("answered with 120 release(s)") && none.contains("carries no prism-android-v entry"),
                none);

        String ranOut = ReleaseLookup.explain(800, 0, 8, false, "prism-android-v");
        check("fact: the walk ran out of pages without reaching the end",
                ranOut.contains("read for 8 page(s)") && ranOut.contains("not established"), ranOut);

        String noApk = ReleaseLookup.explain(120, 2, 2, true, "prism-android-v");
        check("fact: ours, and none carries an APK this app can install",
                noApk.contains("carries 2 prism-android-v entries") && noApk.contains("none carries an APK"), noApk);

        String one = ReleaseLookup.explain(120, 1, 2, true, "prism-android-v");
        check("fact: the singular reads as one entry", one.contains("carries 1 prism-android-v entry "), one);

        // The sentence must not say "no update" for the two facts that are not a clean answer.
        check("no false all-clear: an unfinished walk never reads as up to date",
                !ranOut.toLowerCase().contains("up to date") && !none.toLowerCase().contains("up to date"),
                ranOut + " | " + none);
    }

    private static void check(String name, boolean ok, String detail) {
        if (ok) {
            passed++;
            System.out.println("PASS " + name);
        } else {
            failed++;
            System.out.println("FAIL " + name + " -> " + detail);
        }
    }
}
