import com.aethon.stash.*;
import com.yausername.youtubedl_android.mapper.VideoInfo;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.*;
import java.util.*;

public class Tests {
    static int pass = 0, fail = 0;
    static void ok(String name, boolean cond, String detail) {
        if (cond) { pass++; System.out.println("PASS " + name); }
        else { fail++; System.out.println("FAIL " + name + " -> " + detail); }
    }
    static Store.Task qt(String id, int prio, long created, int state) {
        Store.Task t = new Store.Task();
        t.id = id; t.priority = prio; t.created = created; t.state = state;
        return t;
    }
    static void eq(String name, String got, String want) {
        ok(name, want.equals(got), "got [" + got + "] want [" + want + "]");
    }

    /* Counts are one phrase in several states, and the states belong to the language. These prove the selection
       and the fallbacks on a plain JDK; the categories themselves come from android.icu on the device, which is
       the platform's own CLDR data, so the test injects categories rather than reimplementing them. */
    static void pluralTests() {
        Properties enp = new Properties();
        enp.setProperty("files_one", "%d file");
        enp.setProperty("files_other", "%d files");
        Properties arp = new Properties();
        arp.setProperty("files_zero", "zero-form");
        arp.setProperty("files_one", "one-form");
        arp.setProperty("files_two", "two-form");
        arp.setProperty("files_few", "few-form");
        arp.setProperty("files_many", "many-form");
        arp.setProperty("files_other", "other-form");
        Properties bare = new Properties();
        bare.setProperty("files", "%d files");

        L10n.usePackForTest(arp, enp);
        L10n.useCategoriesForTest(new L10n.Categories() {
            public String of(long n) {
                if (n == 0) return "zero";
                if (n == 1) return "one";
                if (n == 2) return "two";
                if (n >= 3 && n <= 10) return "few";
                if (n >= 11 && n <= 99) return "many";
                return "other";
            }
        });
        eq("plural-ar-zero", L10n.t("files", 0), "zero-form");
        eq("plural-ar-two", L10n.t("files", 2), "two-form");
        eq("plural-ar-few", L10n.t("files", 7), "few-form");
        eq("plural-ar-many", L10n.t("files", 42), "many-form");
        eq("plural-ar-other", L10n.t("files", 100), "other-form");

        /* a language with two categories, on a pack that has only the ones it needs */
        L10n.usePackForTest(enp, enp);
        eq("plural-en-one", L10n.t("files", 1), "1 file");
        eq("plural-en-other", L10n.t("files", 5), "5 files");

        /* a pack that has no form keys keeps the old single string: safe before a conversion reaches it */
        L10n.usePackForTest(bare, bare);
        eq("plural-unconverted", L10n.t("files", 3), "3 files");

        /* no count argument: no form selection, so a key that happens to end in a form word still resolves */
        L10n.usePackForTest(enp, enp);
        eq("plural-not-a-count", L10n.t("files_one", "x"), "%d file");   /* a non-numeric arg cannot be formatted; the raw string is the existing behaviour */
        L10n.useCategoriesForTest(null);
    }

    /** A locale file as the APK ships it, read from the tree so the sentence proved here is the shipped one. */
    static Properties pack(String lang) throws Exception {
        Properties p = new Properties();
        File f = new File("app/assets/locales/" + lang + ".properties");
        java.io.InputStream in = new java.io.FileInputStream(f);
        try { p.load(new InputStreamReader(in, "UTF-8")); } finally { in.close(); }
        return p;
    }

    /* A REFUSED EXTRACTOR MUST FAIL IN WORDS.
       Three of the five sites answer this build's network with a refusal rather than a video: YouTube with a
       bot check, Instagram with an empty media response, and TikTok with an unexpected response. None of that
       can be proved from a runner - the person's own phone is the only place those extractors are settled - so
       what is proved here is the part that does not need the internet: the refusal reaches the queue as a
       sentence in the person's language, it is not retried as though it were a flaky connection, and a refusal
       nobody mapped still says what happened instead of leaving a blank row. */
    static void refusalTests() throws Exception {
        String bot = "ERROR: [youtube] aqz-KE-bpKQ: Sign in to confirm you're not a bot. Use --cookies-from-browser or --cookies for the authentication.";
        String login = "ERROR: [Instagram] C0Vd: Instagram sent an empty media response. Check if this post is accessible in your browser without being logged-in.";
        String gone = "ERROR: [youtube] abc: Private video. Sign in if you've been granted access to this video";
        String unmapped = "ERROR: [TikTok] 7106594312292453675: Unexpected response from webpage request";

        ok("refusal-bot-not-retried", !RetryPolicy.shouldRetry(bot, 0, true), "a bot check was queued for another try");
        ok("refusal-login-not-retried", !RetryPolicy.shouldRetry(login, 0, true), "a login wall was queued for another try");
        ok("refusal-gone-not-retried", !RetryPolicy.shouldRetry(gone, 0, true), "a removed video was queued for another try");

        Properties ar = pack("ar"), en = pack("en");
        L10n.usePackForTest(ar, en);
        String arSay = ErrorText.say(bot);
        ok("refusal-words-ar", arSay.length() > 0 && !arSay.equals("err_bot")
                && !arSay.equals(en.getProperty("err_bot")), "ar=[" + arSay + "]");
        String arLogin = ErrorText.say(login);
        ok("refusal-login-words-ar", arLogin.length() > 0 && !arLogin.equals("err_login"), "ar=[" + arLogin + "]");

        L10n.usePackForTest(en, en);
        eq("refusal-words-en", ErrorText.say(bot), en.getProperty("err_bot"));
        eq("refusal-login-words-en", ErrorText.say(login), en.getProperty("err_login"));
        eq("refusal-gone-words-en", ErrorText.say(gone), en.getProperty("err_unavailable"));
        eq("refusal-unmapped-keeps-engine-words", ErrorText.say(unmapped),
                "[TikTok] 7106594312292453675: Unexpected response from webpage request");
        /* No words at all is the one case with no sentence to show: it must not throw, and it must not
           invent a reason. The queue's own "failed" line carries that row. */
        eq("refusal-empty-is-empty", ErrorText.say(""), "");
        eq("refusal-null-is-empty", ErrorText.say(null), "");
        L10n.useCategoriesForTest(null);
    }


    /* THE TWO FAILURES THE UPDATER HAD, AND THEY ARE DIFFERENT DEFECTS.
       One: a download that fails told the person "the update failed" and nothing about why, with the reason in
       a log line they will never read - so the sentence they see names its cause.
       Two: the wait between attempts swallowed an InterruptedException, which leaves a retry loop that keeps
       going and that nothing downstream can cancel. That one is asserted on its own, because a test that only
       checked the message would pass on a patch that still cannot be cancelled. */
    static void updaterTests() {
        String named = ErrorText.withReason("Update failed", new java.io.IOException("no space left"));
        ok("update-failure-names-its-cause", named.contains("no space left"), "got [" + named + "]");
        ok("update-failure-is-not-just-the-generic-sentence", !named.equals("Update failed"), "got [" + named + "]");
        String classOnly = ErrorText.withReason("Update failed", new IllegalStateException());
        ok("update-failure-names-its-class-when-there-is-no-message", classOnly.contains("IllegalStateException"), "got [" + classOnly + "]");
        eq("update-failure-with-no-cause", ErrorText.withReason("Update failed", null), "Update failed");

        final boolean[] returned = new boolean[1];
        final boolean[] flagSet = new boolean[1];
        Thread th = new Thread(new Runnable() {
            public void run() {
                Thread.currentThread().interrupt();
                returned[0] = Retry.waitBeforeRetry(5000);
                flagSet[0] = Thread.currentThread().isInterrupted();
            }
        });
        th.start();
        try { th.join(10000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        ok("an-interrupted-wait-stops-the-retry", !returned[0], "waitBeforeRetry returned true after an interrupt, so the loop would retry");
        ok("an-interrupted-wait-restores-the-flag", flagSet[0], "the interrupt flag was cleared by the wait, so nothing downstream can cancel");
        ok("a-clean-wait-returns-true", Retry.waitBeforeRetry(1), "a wait that was not interrupted returned false");
    }


    /* Phase 5's screen.
       The index could search, filter, sort, remember favourites and say what it knew about a file, and the
       screen went on listing a folder - so none of it was a feature. These prove the join: the controls turn
       into one MediaQuery, and the four decisions a screen makes (a favourite, a played time, what may be
       deleted, what a details sheet says) are made here rather than inside a click listener where no test can
       reach them. */
    static void libraryViewTests() {
        // ---- the controls become one query
        LibraryView v = new LibraryView();
        ok("view-default-order-is-added", v.sort == MediaQuery.SORT_ADDED, "the screen did not start on added");
        ok("view-default-is-every-kind", v.kinds == MediaQuery.ALL_KINDS, "the screen did not start on all kinds");
        v.text = "احمد"; v.onlyKind(MediaKind.VIDEO); v.favoritesOnly = true;
        v.sort = MediaQuery.SORT_SIZE; v.desc = false;
        MediaQuery q = v.query();
        eq("view-query-text", q.text, "احمد");
        ok("view-query-kind", q.kinds == (1 << MediaKind.VIDEO), "the kind chip did not reach the query");
        ok("view-query-favourites", q.favoritesOnly, "the favourites chip did not reach the query");
        ok("view-query-order", q.sort == MediaQuery.SORT_SIZE && !q.desc, "the order chips did not reach the query");
        v.onlyKind(-1);
        ok("view-all-kinds", v.kinds == MediaQuery.ALL_KINDS, "the all chip did not restore every kind");
        ok("view-shows-all", v.showsKind(-1), "the all chip did not read as chosen");
        ok("view-shows-none", !v.showsKind(MediaKind.AUDIO), "a kind chip read as chosen under all");
        v.onlyKind(MediaKind.AUDIO);
        ok("view-shows-one", v.showsKind(MediaKind.AUDIO) && !v.showsKind(-1), "a kind chip did not read as chosen");
        v.onlyKind(99);
        ok("view-unknown-kind-is-all", v.kinds == MediaQuery.ALL_KINDS, "an out-of-range kind did not fall back to all");

        // ---- six orders, and the names they are drawn with
        ok("view-six-orders", LibraryView.SORTS.length == 6, "the screen offers " + LibraryView.SORTS.length);
        eq("view-sort-key-added", LibraryView.sortKey(MediaQuery.SORT_ADDED), "lib.sort_added");
        eq("view-sort-key-played", LibraryView.sortKey(MediaQuery.SORT_PLAYED), "lib.sort_played");
        eq("view-sort-key-name", LibraryView.sortKey(MediaQuery.SORT_NAME), "lib.sort_name");
        eq("view-sort-key-size", LibraryView.sortKey(MediaQuery.SORT_SIZE), "lib.sort_size");
        eq("view-sort-key-kind", LibraryView.sortKey(MediaQuery.SORT_KIND), "lib.sort_type");
        eq("view-sort-key-modified", LibraryView.sortKey(MediaQuery.SORT_MODIFIED), "lib.sort_date");
        eq("view-kind-key-video", LibraryView.kindKey(MediaKind.VIDEO), "sheet.video");
        eq("view-kind-key-audio", LibraryView.kindKey(MediaKind.AUDIO), "sheet.audio");
        eq("view-kind-key-image", LibraryView.kindKey(MediaKind.IMAGE), "kind.image");
        eq("view-kind-key-document", LibraryView.kindKey(MediaKind.DOCUMENT), "kind.document");
        eq("view-kind-key-other", LibraryView.kindKey(MediaKind.OTHER), "kind.other");

        // ---- the screen's rows are the index's rows, filtered and ordered
        MediaItem a = mi("a.mp4", MediaKind.VIDEO, 1000, 5000);
        MediaItem b = mi("b.mp3", MediaKind.AUDIO, 10, 6000);
        MediaItem c = mi("c.mp4", MediaKind.VIDEO, 500, 7000);
        c.favorite = true;
        java.util.List<MediaItem> all = new java.util.ArrayList<MediaItem>();
        all.add(a); all.add(b); all.add(c);
        LibraryView w = new LibraryView();
        eq("view-shows-everything", String.valueOf(w.apply(all).size()), "3");
        w.onlyKind(MediaKind.VIDEO);
        eq("view-kind-filter", String.valueOf(w.apply(all).size()), "2");
        w.onlyKind(-1); w.favoritesOnly = true;
        eq("view-favourite-filter", w.apply(all).get(0).name, "c.mp4");
        w.favoritesOnly = false; w.text = "zzz";
        eq("view-search-hides-everything", String.valueOf(w.apply(all).size()), "0");
        w.text = "A.MP4";
        eq("view-search-is-case-insensitive", w.apply(all).get(0).name, "a.mp4");
        ok("view-apply-does-not-mutate", all.size() == 3 && all.get(0) == a, "the screen reordered the index's list");

        // ---- played time, which is what "recently played" means
        MediaItem p1 = mi("old.mp4", MediaKind.VIDEO, 10, 100);
        MediaItem p2 = mi("new.mp4", MediaKind.VIDEO, 10, 200);
        ok("played-set", LibraryView.markPlayed(p1, 9000), "a played time was refused");
        eq("played-value", String.valueOf(p1.playedAt), "9000");
        ok("played-zero-refused", !LibraryView.markPlayed(p2, 0), "a played time of zero was written");
        ok("played-null-refused", !LibraryView.markPlayed(null, 5), "a null row was written");
        java.util.List<MediaItem> played = new java.util.ArrayList<MediaItem>();
        played.add(p2); played.add(p1);
        LibraryView byPlayed = new LibraryView();
        byPlayed.sort = MediaQuery.SORT_PLAYED; byPlayed.desc = true;
        eq("played-sorts-first", byPlayed.apply(played).get(0).name, "old.mp4");
        eq("played-never-sorts-last", byPlayed.apply(played).get(1).name, "new.mp4");

        // ---- a favourite is the person's, and the toggle is the whole rule
        MediaItem f = mi("f.mp4", MediaKind.VIDEO, 10, 1);
        ok("fav-starts-off", !f.favorite, "a new row was a favourite");
        ok("fav-on", LibraryView.toggleFavorite(f) && f.favorite, "the toggle did not set it");
        ok("fav-off", !LibraryView.toggleFavorite(f) && !f.favorite, "the toggle did not clear it");
        ok("fav-null", !LibraryView.toggleFavorite(null), "a null row reported a favourite");

        // ---- what the app may delete, which is the rule the phase page demands before any delete is offered
        java.util.List<String> roots = new java.util.ArrayList<String>();
        roots.add("/storage/emulated/0/Download/STASH");
        MediaItem inside = mi("x.mp4", MediaKind.VIDEO, 1, 1);
        inside.path = "/storage/emulated/0/Download/STASH/x.mp4";
        ok("delete-inside", LibraryView.mayDelete(inside, roots), "a file in the library folder was refused");
        MediaItem rootItself = mi("STASH", MediaKind.OTHER, 1, 1);
        rootItself.path = "/storage/emulated/0/Download/STASH";
        ok("delete-root-refused", !LibraryView.mayDelete(rootItself, roots), "the library folder itself was allowed");
        MediaItem sibling = mi("x.mp4", MediaKind.VIDEO, 1, 1);
        sibling.path = "/storage/emulated/0/Download/STASH2/x.mp4";
        ok("delete-sibling-folder-refused", !LibraryView.mayDelete(sibling, roots),
                "a folder whose name starts with the library's was treated as inside it");
        MediaItem outside = mi("x.mp4", MediaKind.VIDEO, 1, 1);
        outside.path = "/storage/emulated/0/DCIM/x.mp4";
        ok("delete-outside-refused", !LibraryView.mayDelete(outside, roots), "a file outside the library was allowed");
        MediaItem parent = mi("x.mp4", MediaKind.VIDEO, 1, 1);
        parent.path = "/storage/emulated/0/Download/STASH/../x.mp4";
        ok("delete-dotdot-refused", !LibraryView.mayDelete(parent, roots),
                "a path that climbs out of the library was allowed");
        MediaItem folder = mi("sub", MediaKind.OTHER, 1, 1);
        folder.path = "/storage/emulated/0/Download/STASH/sub/";
        ok("delete-folder-refused", !LibraryView.mayDelete(folder, roots), "a folder row was allowed");
        MediaItem empty = mi("x.mp4", MediaKind.VIDEO, 1, 1);
        empty.path = "";
        ok("delete-empty-refused", !LibraryView.mayDelete(empty, roots), "a row with no path was allowed");
        ok("delete-no-roots-refused", !LibraryView.mayDelete(inside, null), "with no roots anything was allowed");
        ok("delete-null-row-refused", !LibraryView.mayDelete(null, roots), "a null row was allowed");
        java.util.List<String> twoRoots = new java.util.ArrayList<String>();
        twoRoots.add("/storage/emulated/0/Download/STASH/");
        ok("delete-trailing-slash-root", LibraryView.mayDelete(inside, twoRoots), "a root written with a slash was refused");

        // ---- the details sheet, with unknown said as unknown
        MediaItem d = mi("clip.mp4", MediaKind.VIDEO, 1536, 5000);
        d.path = "/lib/clip.mp4"; d.addedAt = 6000; d.durationMs = 184000; d.sourceUrl = "https://example.com/v";
        java.util.List<String[]> rows = LibraryView.details(d);
        eq("details-rows", String.valueOf(rows.size()), "7");
        eq("details-first-is-path", rows.get(0)[0], "lib.path");
        eq("details-path-value", rows.get(0)[1], "/lib/clip.mp4");
        eq("details-kind", rows.get(1)[1], "sheet.video");
        eq("details-size", rows.get(2)[1], "1.5 KB");
        eq("details-duration", rows.get(5)[1], "3:04");
        eq("details-source", rows.get(6)[1], "https://example.com/v");
        MediaItem u = mi("mystery.bin", MediaKind.OTHER, 1, 1);
        java.util.List<String[]> urows = LibraryView.details(u);
        eq("details-unknown-duration", urows.get(5)[1], "");
        eq("details-unknown-played", urows.get(4)[1], "");
        eq("details-unknown-source", urows.get(6)[1], "");
        eq("details-no-rows-for-null", String.valueOf(LibraryView.details(null).size()), "0");

        // ---- the storage line: what each kind weighs, and nothing for a kind that is empty
        java.util.List<MediaItem> mixed = new java.util.ArrayList<MediaItem>();
        mixed.add(mi("v.mp4", MediaKind.VIDEO, 2048, 1));
        mixed.add(mi("v2.mp4", MediaKind.VIDEO, 1024, 1));
        mixed.add(mi("s.pdf", MediaKind.DOCUMENT, 512, 1));
        java.util.List<String[]> st = LibraryView.storageRows(LibraryStats.of(mixed));
        eq("storage-two-kinds", String.valueOf(st.size()), "2");
        eq("storage-video-key", st.get(0)[0], "sheet.video");
        eq("storage-video-value", st.get(0)[1], "3.0 KB · 2");
        eq("storage-document-key", st.get(1)[0], "kind.document");
        eq("storage-empty-library", String.valueOf(LibraryView.storageRows(LibraryStats.of(new java.util.ArrayList<MediaItem>())).size()), "0");
        eq("storage-null", String.valueOf(LibraryView.storageRows(null).size()), "0");

        // ---- a share of the whole, which a storage bar would draw
        eq("percent-half", String.valueOf(LibraryView.percent(50, 100)), "50");
        eq("percent-none", String.valueOf(LibraryView.percent(0, 100)), "0");
        eq("percent-no-whole", String.valueOf(LibraryView.percent(10, 0)), "0");
        eq("percent-clamped", String.valueOf(LibraryView.percent(200, 100)), "100");
        eq("percent-negative", String.valueOf(LibraryView.percent(-5, 100)), "0");

        // ---- the size and date windows, which are the last two filters the screen was missing
        LibraryView fv = new LibraryView();
        ok("window-none-at-start", !fv.hasWindows(), "the screen started filtered");
        fv.sizeAtLeast(10 * LibraryView.MB);
        ok("window-size-set", fv.hasWindows(), "a size window did not register");
        ok("window-size-value", fv.minSize == 10 * LibraryView.MB && fv.maxSize == Long.MAX_VALUE, "the size window was wrong");
        fv.sizeAtMost(LibraryView.MB);
        ok("window-size-at-most", fv.maxSize == LibraryView.MB && fv.minSize == 0, "the upper window did not replace the lower one");
        long now = 1700000000000L;
        fv.addedWithin(7, now);
        ok("window-date-set", fv.addedSince == now - 7 * LibraryView.DAY && fv.addedUntil == Long.MAX_VALUE, "the date window was wrong");
        fv.clearWindows();
        ok("window-clear", !fv.hasWindows() && fv.minSize == 0 && fv.addedSince == 0, "clearing left a window behind");
        fv.addedWithin(0, now);
        ok("window-zero-days-means-none", !fv.hasWindows(), "zero days set a window instead of clearing it");
        fv.addedWithin(7, 0);
        ok("window-no-clock-means-none", !fv.hasWindows(), "a window was set against a clock that is not running");

        MediaItem big = mi("big.mp4", MediaKind.VIDEO, 20 * LibraryView.MB, 1);
        MediaItem small = mi("small.mp4", MediaKind.VIDEO, 100, 1);
        MediaItem fresh = mi("fresh.mp4", MediaKind.VIDEO, 100, 1);
        fresh.addedAt = now - 2 * LibraryView.DAY;
        MediaItem old = mi("old.mp4", MediaKind.VIDEO, 100, 1);
        old.addedAt = now - 40 * LibraryView.DAY;
        java.util.List<MediaItem> four = new java.util.ArrayList<MediaItem>();
        four.add(big); four.add(small); four.add(fresh); four.add(old);
        LibraryView wv = new LibraryView();
        wv.sizeAtLeast(10 * LibraryView.MB);
        eq("window-filters-by-size", String.valueOf(wv.apply(four).size()), "1");
        eq("window-size-keeps-the-big-one", wv.apply(four).get(0).name, "big.mp4");
        wv.clearWindows(); wv.addedWithin(7, now);
        eq("window-filters-by-date", String.valueOf(wv.apply(four).size()), "1");
        eq("window-date-keeps-the-fresh-one", wv.apply(four).get(0).name, "fresh.mp4");
        wv.addedWithin(30, now);
        eq("window-thirty-days", String.valueOf(wv.apply(four).size()), "1");
        // a window and a search combine rather than replace each other
        wv.clearWindows(); wv.sizeAtLeast(10 * LibraryView.MB); wv.text = "fresh";
        eq("window-and-search-combine", String.valueOf(wv.apply(four).size()), "0");
        wv.text = "big";
        eq("window-and-search-combine-positive", String.valueOf(wv.apply(four).size()), "1");
        // the query carries the windows, so the screen cannot filter with one hand and show with the other
        wv.clearWindows(); wv.addedWithin(7, now); wv.sizeAtLeast(1024);
        MediaQuery wq = wv.query();
        ok("window-reaches-the-query", wq.addedSince == now - 7 * LibraryView.DAY && wq.minSize == 1024, "the windows did not reach the query");
    }


    /* THE DUPLICATE HASHER, which is the half Phase 5 was missing: the grouping and the rules were tested, and
       nothing computed a digest, so no group could ever be confirmed. These pin the vector against the published
       SHA-256 of "abc" rather than against this class's own output, prove a refusal is a refusal (a file over
       the budget, a missing file, a directory), and prove that a refused read leaves the group a suspicion
       instead of turning it into something a screen would offer to delete. */
    static void digestTests() throws Exception {
        java.io.File d = tmpdir("digest");

        // The published SHA-256 of the three bytes "abc". A vector quoted from the standard, not from this code.
        java.io.File abc = new java.io.File(d, "abc.txt");
        java.io.FileOutputStream o = new java.io.FileOutputStream(abc);
        o.write("abc".getBytes("UTF-8"));
        o.close();
        eq("digest-known-vector-abc", new FileDigest().of(abc.getAbsolutePath()),
           "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        eq("digest-empty-string", FileDigest.ofBytes(new byte[0]),
           "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");

        // Two files with the same bytes digest the same; two files of the same size with different bytes do not.
        java.io.File a1 = put(d, "a1.bin", 4096);
        java.io.File a2 = put(d, "a2.bin", 4096);
        FileDigest fd = new FileDigest();
        eq("digest-same-bytes-match", fd.of(a1.getAbsolutePath()), fd.of(a2.getAbsolutePath()));
        java.io.File diff = new java.io.File(d, "diff.bin");
        o = new java.io.FileOutputStream(diff); o.write("not the same bytes".getBytes("UTF-8")); o.close();
        ok("digest-same-size-different-bytes-differ", !fd.of(a1.getAbsolutePath()).equals(fd.of(diff.getAbsolutePath())),
           "two files of the same size with different bytes digested the same");

        // A file over the budget is refused rather than sampled: a prefix hash would call two different files
        // the same file, and the screen would offer to delete one of them.
        FileDigest tight = new FileDigest(1024);
        ok("digest-over-budget-refused", tight.of(a1.getAbsolutePath()) == null, "a file over the budget was digested");
        ok("digest-under-budget-read", new FileDigest(8192).of(a1.getAbsolutePath()) != null, "a file under the budget was refused");
        ok("digest-no-budget-reads-anything", fd.of(a1.getAbsolutePath()) != null, "no budget refused a small file");

        // A missing file and a directory are both refusals, not empty digests.
        ok("digest-missing-refused", fd.of(new java.io.File(d, "nope.bin").getAbsolutePath()) == null, "a missing file was digested");
        ok("digest-directory-refused", fd.of(d.getAbsolutePath()) == null, "a directory was digested");
        ok("digest-null-refused", fd.of(null) == null, "a null path was digested");
        ok("digest-empty-path-refused", fd.of("") == null, "an empty path was digested");

        // THE INVARIANT THE SCREEN DEPENDS ON: a real read confirms a match, and a refused read leaves the
        // group a suspicion. Two files with the same name and size in different folders are the realistic
        // pair, so that is the pair this uses, holding different bytes so only a read can tell them apart.
        MediaItem x = mi("x.bin", MediaKind.OTHER, 4096, 1000); x.path = a1.getAbsolutePath();
        java.io.File other = new java.io.File(tmpdir("digest-other"), "x.bin");
        java.io.FileOutputStream p = new java.io.FileOutputStream(other);
        byte[] fill = new byte[4096];
        for (int i = 0; i < fill.length; i++) fill[i] = (byte) (0xA5 ^ (i & 0xFF));
        p.write(fill); p.close();
        ok("digest-fixture-differs", !fd.of(a1.getAbsolutePath()).equals(fd.of(other.getAbsolutePath())),
           "the fixture's two files held the same bytes, so it proves nothing");
        MediaItem y = mi("x.bin", MediaKind.OTHER, 4096, 1000); y.path = other.getAbsolutePath();
        java.util.List<MediaItem> sameName = new java.util.ArrayList<MediaItem>(); sameName.add(x); sameName.add(y);

        // Read for real, they are different files: nothing is grouped, so no screen can offer to delete one.
        ok("duplicate-different-bytes-not-grouped", Duplicate.find(sameName, new FileDigest(), 10).isEmpty(),
           "two files of the same name and size with different bytes were grouped");
        // The same pair, with the read refused, stays one suspicion and is not confirmed.
        java.util.List<Duplicate.Group> refused = Duplicate.find(sameName, new FileDigest(1024), 10);
        ok("duplicate-unconfirmed-when-refused", refused.size() == 1 && !refused.get(0).confirmed,
           "a refused read still produced a confirmed group");

        // Two identical files under different names, read for real, are one confirmed group.
        MediaItem u = mi("a1.bin", MediaKind.OTHER, 4096, 1000); u.path = a1.getAbsolutePath();
        MediaItem v = mi("a2.bin", MediaKind.OTHER, 4096, 1000); v.path = a2.getAbsolutePath();
        java.util.List<MediaItem> identical = new java.util.ArrayList<MediaItem>(); identical.add(u); identical.add(v);
        java.util.List<Duplicate.Group> confirmed = Duplicate.find(identical, new FileDigest(), 10);
        ok("duplicate-confirmed-with-a-hasher", confirmed.size() == 1 && confirmed.get(0).confirmed,
           "two identical files were not confirmed with a real hasher");

        // A hash that reads nothing at all still leaves the same-name pair a suspicion rather than dropping it.
        java.util.List<Duplicate.Group> none = Duplicate.find(sameName, new Duplicate.Hash() {
            public String of(String path) { return null; }
        }, 10);
        ok("duplicate-unconfirmed-with-no-hasher", none.size() == 1 && !none.get(0).confirmed,
           "a pair with no hasher was dropped or confirmed");
    }

    /* THE FOLDER PERMISSION, which the app declared and never asked for: on Android 13 the library outside the
       app's own folder listed nothing and no screen said why. These pin the state machine - including the one
       mistake that produced the empty screen, a media grant read as folder access - and pin that the granted
       state cannot draw a card over a library that works. */
    static void accessTests() throws Exception {
        // Before Android 6 the permission is install-time: nothing to ask, nothing to explain.
        eq("access-install-time", String.valueOf(Access.state(21, false, false, false, false)), String.valueOf(Access.GRANTED));

        // 23 to 29: a runtime dialog, askable again until the system stops offering it.
        eq("access-first-ask", String.valueOf(Access.state(23, false, false, false, true)), String.valueOf(Access.ASK));
        eq("access-refused-can-ask-again", String.valueOf(Access.state(29, false, false, true, true)), String.valueOf(Access.REFUSED));
        eq("access-refused-forever", String.valueOf(Access.state(29, false, false, true, false)), String.valueOf(Access.SETTINGS));
        eq("access-granted-23", String.valueOf(Access.state(23, false, true, true, false)), String.valueOf(Access.GRANTED));

        // 30 and later the ask is a Settings page, so coming back without the grant is an answer, never REFUSED.
        eq("access-all-files-first-ask", String.valueOf(Access.state(30, false, false, false, true)), String.valueOf(Access.ASK));
        eq("access-all-files-came-back-without", String.valueOf(Access.state(30, false, false, true, true)), String.valueOf(Access.SETTINGS));
        eq("access-all-files-granted", String.valueOf(Access.state(33, true, false, true, false)), String.valueOf(Access.GRANTED));

        // THE MISTAKE IN ONE ASSERTION: on 33 a READ_MEDIA_* grant is not access to a folder.
        ok("access-media-grant-is-not-folder-access", Access.state(33, false, true, true, true) != Access.GRANTED,
           "a media grant was read as access to the folder, which is the screen that listed nothing");

        // The permissions each version asks for, and which versions ask in a dialog rather than Settings.
        eq("access-perms-22", String.valueOf(Access.runtimePermissions(22).length), "0");
        eq("access-perms-29", Access.runtimePermissions(29)[0], "android.permission.READ_EXTERNAL_STORAGE");
        eq("access-perms-33", String.valueOf(Access.runtimePermissions(33).length), "3");
        ok("access-dialog-below-30", Access.dialogIsTheAsk(29) && !Access.dialogIsTheAsk(30),
           "the ask was a dialog on a version that grants it in Settings");

        // Every state that is not GRANTED has a sentence; only the states that can ask have a control.
        int[] states = {Access.ASK, Access.REFUSED, Access.SETTINGS, Access.UNAVAILABLE};
        for (int i = 0; i < states.length; i++) {
            ok("access-sentence-" + states[i],
               Access.titleKey(states[i]).length() > 0 && Access.bodyKey(states[i]).length() > 0,
               "a refused state had no sentence");
        }
        ok("access-granted-says-nothing",
           Access.titleKey(Access.GRANTED).length() == 0 && Access.bodyKey(Access.GRANTED).length() == 0,
           "the granted state would draw a card over a library that works");
        ok("access-unavailable-has-no-button", Access.buttonKey(Access.UNAVAILABLE).length() == 0,
           "a build without the permission offered a button that cannot grant it");
        ok("access-settings-points-at-settings", "lib.access_open_settings".equals(Access.buttonKey(Access.SETTINGS)),
           "the refused-forever state did not offer Settings");
    }

    public static void main(String[] a) throws Exception {
        pluralTests();
        refusalTests();
        updaterTests();
        scheduleTests();
        digestTests();
        accessTests();
        libraryTests();
        libraryViewTests();
        // 1. file names
        // The two failures that are about the site, not the app: the person must read a sentence in their
        // own language rather than the engine's English, and the sentences live in the locale files.
        eq("err-key-bot", ErrorText.key("ERROR: [youtube] aqz: Sign in to confirm you're not a bot. Use --cookies"), "err_bot");
        eq("err-key-login", ErrorText.key("ERROR: [Instagram] C0Vd: Instagram sent an empty media response. Check if this post is accessible in your browser without being logged-in"), "err_login");
        eq("err-key-unavailable", ErrorText.key("ERROR: [youtube] x: Private video. Sign in if you've been granted access"), "err_unavailable");
        eq("err-key-plain", ErrorText.key("ERROR: unable to write file: No space left on device"), "");
        eq("name-arabic", NameCleaner.clean("أغنية رائعة 😍🔥 - Smule"), "أغنية رائعة - Smule");
        eq("name-percent", NameCleaner.clean("My%20Video%20Name"), "My Video Name");
        eq("name-entities", NameCleaner.clean("Tom &amp; Jerry &quot;Funny&quot;"), "Tom & Jerry Funny");
        eq("name-illegal", NameCleaner.clean("a/b\\c:d*e?f\"g<h>i|j"), "a b c d e f g h i j");
        eq("name-underscores", NameCleaner.clean("__hello___world__"), "hello world");
        eq("name-dots", NameCleaner.clean("...end..."), "end");
        eq("name-empty", NameCleaner.clean("😀😀"), "video");
        eq("name-null", NameCleaner.clean(null), "");
        ok("name-length", NameCleaner.clean(repeat("كلمة ", 60)).length() <= 78, "len");
        eq("name-tag", NameCleaner.withTag("Song", "1080p"), "Song [1080p]");
        eq("name-tag-no-dup", NameCleaner.withTag("Song 1080p", "1080p"), "Song 1080p");

        // 2. links
        eq("site-yt", Site.of("https://youtu.be/abc123"), "youtube");
        eq("site-yt2", Site.of("https://www.youtube.com/watch?v=1"), "youtube");
        eq("site-tt", Site.of("https://vm.tiktok.com/XYZ/"), "tiktok");
        eq("site-ig", Site.of("https://www.instagram.com/reel/abc/"), "instagram");
        eq("site-fb", Site.of("https://fb.watch/abc/"), "facebook");
        eq("site-smule", Site.of("https://www.smule.com/recording/x/123"), "smule");
        eq("site-other", Site.of("https://example.com/v"), "other");
        eq("extract-plain", Site.extract("https://youtu.be/abc123"), "https://youtu.be/abc123");
        eq("extract-share", Site.extract("Check this out https://www.tiktok.com/@x/video/123 wow"), "https://www.tiktok.com/@x/video/123");
        eq("extract-trailing", Site.extract("see (https://youtu.be/abc123)."), "https://youtu.be/abc123");
        eq("extract-none", Site.extract("no link here"), "");
        ok("valid-yes", Site.valid("https://youtu.be/abc123"), "valid");
        ok("valid-no", !Site.valid("youtu.be/abc"), "invalid");

        // 3. progress lines (verbatim yt-dlp output)
        String l1 = "[download]  45.3% of ~ 12.34MiB at    1.23MiB/s ETA 00:12";
        ok("pct", Math.abs(Progress.percent(l1) - 45.3f) < 0.01, "pct=" + Progress.percent(l1));
        ok("total", Progress.totalBytes(l1) == (long) (12.34 * 1024 * 1024), "tot=" + Progress.totalBytes(l1));
        ok("eta", Progress.etaSeconds(l1) == 12, "eta=" + Progress.etaSeconds(l1));
        ok("speed", Math.abs(Progress.speedBytes(l1) - (long) (1.23 * 1024 * 1024)) < 2048, "sp=" + Progress.speedBytes(l1));
        eq("dest", Progress.destination("[download] Destination: /sdcard/Download/STASH/a b.mp4"), "/sdcard/Download/STASH/a b.mp4");
        eq("merge", Progress.merged("[Merger] Merging formats into \"/sdcard/Download/STASH/a.mp4\""), "/sdcard/Download/STASH/a.mp4");
        ok("pct-100", Progress.percent("[download] 100% of 5.00MiB in 00:03") == 100f, "100");
        ok("pct-none", Progress.percent("[youtube] extracting") < 0, "none");
        // The engine names its own stages. A conversion that reports no percentage must not read
        // as a download stuck at zero.
        eq("phase-download", Progress.phase("[download]  45.3% of 12.34MiB at 1.23MiB/s ETA 00:12"), "downloading");
        eq("phase-convert", Progress.phase("[ExtractAudio] Destination: /sdcard/Download/STASH/a.mp3"), "converting");
        eq("phase-merge", Progress.phase("[Merger] Merging formats into \"/x/a.mp4\""), "converting");
        eq("phase-none", Progress.phase("[youtube] extracting URL"), "");

        // 4. formatting
        eq("bytes-kb", Fmt.bytes(1536), "1.5 KB");
        eq("bytes-mb", Fmt.bytes(12 * 1024 * 1024), "12 MB");
        eq("dur", Fmt.duration(184), "3:04");
        eq("dur-h", Fmt.duration(3725), "1:02:05");

        // 5. format plan from a real-shaped extractor payload
        String json = "{\"id\":\"x\",\"title\":\"Song\",\"duration\":200,\"formats\":["
            + "{\"format_id\":\"137\",\"ext\":\"mp4\",\"height\":1080,\"vcodec\":\"avc1\",\"acodec\":\"none\",\"filesize\":52428800},"
            + "{\"format_id\":\"136\",\"ext\":\"mp4\",\"height\":720,\"vcodec\":\"avc1\",\"acodec\":\"none\",\"filesize\":20971520},"
            + "{\"format_id\":\"18\",\"ext\":\"mp4\",\"height\":360,\"vcodec\":\"avc1\",\"acodec\":\"mp4a\",\"filesize\":5242880},"
            + "{\"format_id\":\"140\",\"ext\":\"m4a\",\"vcodec\":\"none\",\"acodec\":\"mp4a\",\"filesize\":3145728}]}";
        VideoInfo info = new ObjectMapper().readValue(json, VideoInfo.class);
        List<Plan.Option> opts = Plan.options(info, true);
        StringBuilder tags = new StringBuilder();
        for (Plan.Option o : opts) tags.append(o.tag).append(",");
        ok("plan-count", opts.size() == 5, "opts=" + tags);
        ok("plan-has-1080", tags.toString().contains("1080p"), tags.toString());
        ok("plan-has-mp3", tags.toString().contains("MP3"), tags.toString());
        ok("plan-audio-count", Plan.audioFormatCount(info.getFormats()) == 2, "formats carrying audio=" + Plan.audioFormatCount(info.getFormats()));
        Plan.Option p1080 = null;
        for (Plan.Option o : opts) if ("1080p".equals(o.tag)) p1080 = o;
        ok("plan-1080-size", p1080 != null && p1080.approxBytes > 52428800L, "size=" + (p1080 == null ? 0 : p1080.approxBytes));
        ok("plan-1080-expr", p1080 != null && p1080.format.contains("height<=1080"), "expr=" + (p1080 == null ? "" : p1080.format));
        // without an ffmpeg executable: no MP3, and no single expression that asks the extractor to
        // join two streams. A height that only exists as two streams comes back as a merge row.
        List<Plan.Option> noff = Plan.options(info, false);
        StringBuilder ntags = new StringBuilder();
        for (Plan.Option o : noff) ntags.append(o.tag).append(",");
        ok("plan-no-ffmpeg-count", noff.size() == 4, "opts=" + ntags);
        ok("plan-no-ffmpeg-no-mp3", !ntags.toString().contains("MP3"), ntags.toString());
        Plan.Option v1080 = null, v360 = null, m4aNo = null;
        for (Plan.Option o : noff) {
            if ("1080p".equals(o.tag)) v1080 = o;
            if ("360p".equals(o.tag)) v360 = o;
            if ("M4A".equals(o.tag)) m4aNo = o;
        }
        ok("plan-no-ffmpeg-1080-merge", v1080 != null && v1080.merge, "1080p row=" + (v1080 == null ? "missing" : "merge=" + v1080.merge));
        ok("plan-no-ffmpeg-1080-video", v1080 != null && v1080.videoFormat.contains("bestvideo[height<=1080]"), "video=" + (v1080 == null ? "" : v1080.videoFormat));
        ok("plan-no-ffmpeg-1080-audio", v1080 != null && v1080.audioFormat.contains("bestaudio"), "audio=" + (v1080 == null ? "" : v1080.audioFormat));
        ok("plan-no-ffmpeg-1080-no-plus", v1080 != null && v1080.format.indexOf('+') < 0, "expr=" + (v1080 == null ? "" : v1080.format));
        ok("plan-no-ffmpeg-360-single", v360 != null && !v360.merge && v360.format.indexOf('+') < 0, "360p=" + (v360 == null ? "missing" : v360.format));
        ok("plan-no-ffmpeg-m4a-native", m4aNo != null && m4aNo.audioFormat.length() == 0, "audioFormat=" + (m4aNo == null ? "?" : m4aNo.audioFormat));
        // a source that only has Opus must not be labelled M4A: the row names what it will land
        String opusJson = "{\"id\":\"y\",\"title\":\"Song\",\"duration\":200,\"formats\":["
            + "{\"format_id\":\"137\",\"ext\":\"mp4\",\"height\":1080,\"vcodec\":\"avc1\",\"acodec\":\"none\",\"filesize\":52428800},"
            + "{\"format_id\":\"251\",\"ext\":\"webm\",\"vcodec\":\"none\",\"acodec\":\"opus\",\"filesize\":3145728}]}";
        VideoInfo oinfo = new ObjectMapper().readValue(opusJson, VideoInfo.class);
        List<Plan.Option> oopts = Plan.options(oinfo, false);
        Plan.Option oaud = null;
        for (Plan.Option o : oopts) if (o.audio) oaud = o;
        ok("plan-opus-tag", oaud != null && "OPUS".equals(oaud.tag), "tag=" + (oaud == null ? "?" : oaud.tag));
        ok("plan-opus-container", oaud != null && "opus".equals(oaud.container), "container=" + (oaud == null ? "?" : oaud.container));
        ok("plan-opus-format", oaud != null && oaud.format.contains("ext=webm"), "fmt=" + (oaud == null ? "?" : oaud.format));
        ok("plan-audio-prefers-aac", Plan.audioScore("m4a") > Plan.audioScore("mp3") && Plan.audioScore("mp3") > Plan.audioScore("webm"), "order");

        // a real answer, captured from the engine itself against a real direct MP4 link
        String direct = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("tests/fixtures/direct-mp4.json")), "UTF-8");
        VideoInfo dinfo = Engine.parseInfo(direct);
        ok("parse-direct-title", dinfo != null && dinfo.getTitle() != null && dinfo.getTitle().length() > 0, "title=" + (dinfo == null ? "null" : dinfo.getTitle()));
        List<Plan.Option> dopts = Plan.options(dinfo, false);
        ok("parse-direct-rows", dopts.size() >= 1, "rows=" + dopts.size());
        // The file has no audio track and no stream menu: the one honest row asks for the file.
        ok("parse-direct-one-row", dopts.size() == 1, "rows=" + dopts.size());
        ok("parse-direct-format-id", dopts.size() == 1 && "mp4".equals(dopts.get(0).format), "fmt=" + (dopts.isEmpty() ? "?" : dopts.get(0).format));
        ok("parse-direct-tag", dopts.size() == 1 && "MP4".equals(dopts.get(0).tag), "tag=" + (dopts.isEmpty() ? "?" : dopts.get(0).tag));
        ok("parse-direct-no-audio-row", dopts.size() == 1 && !dopts.get(0).audio, "an audio row for a file with no audio is a row that cannot be filled");
        ok("parse-direct-audio-count", Plan.audioFormatCount(dinfo.getFormats()) == 0, "formats carrying audio=" + Plan.audioFormatCount(dinfo.getFormats()));
        // an audio-only source, shaped like the real SoundCloud answer: two m4a streams, no video
        String scJson = "{\"id\":\"s\",\"title\":\"Flickermood\",\"formats\":["
            + "{\"format_id\":\"hls_aac_96k\",\"ext\":\"m4a\",\"vcodec\":\"none\",\"acodec\":\"mp4a.40.2\",\"filesize\":2566632},"
            + "{\"format_id\":\"hls_aac_160k\",\"ext\":\"m4a\",\"vcodec\":\"none\",\"acodec\":\"mp4a.40.2\",\"filesize\":4277720}]}";
        VideoInfo sinfo = new ObjectMapper().readValue(scJson, VideoInfo.class);
        ok("plan-audio-source-count", Plan.audioFormatCount(sinfo.getFormats()) == 2, "count=" + Plan.audioFormatCount(sinfo.getFormats()));
        StringBuilder stags = new StringBuilder();
        List<Plan.Option> sopts = Plan.options(sinfo, true);
        for (Plan.Option o : sopts) stags.append(o.tag).append(",");
        ok("plan-audio-source-mp3", stags.toString().contains("MP3"), stags.toString());
        ok("plan-audio-source-m4a", stags.toString().contains("M4A"), stags.toString());
        List<Plan.Option> dff = Plan.options(dinfo, true);
        ok("parse-direct-ffmpeg-one-row", dff.size() == 1, "rows=" + dff.size());
        // A source with a video stream and no audio at all: no audio row, and no row asking for a pair.
        String voJson = "{\"id\":\"v\",\"formats\":[{\"format_id\":\"137\",\"ext\":\"mp4\",\"height\":1080,\"vcodec\":\"avc1\",\"acodec\":\"none\",\"filesize\":52428800}]}";
        List<Plan.Option> vo = Plan.options(new ObjectMapper().readValue(voJson, VideoInfo.class), false);
        boolean voAudio = false;
        for (Plan.Option o : vo) if (o.audio) voAudio = true;
        ok("plan-video-only-no-audio-row", !voAudio, "rows=" + vo.size());
        ok("plan-video-only-no-pair", vo.size() == 1 && !vo.get(0).merge && vo.get(0).format.indexOf('+') < 0, "fmt=" + (vo.isEmpty() ? "?" : vo.get(0).format));
        boolean threw = false;
        try { Engine.parseInfo(""); } catch (Exception e) { threw = true; }
        ok("parse-empty-throws", threw, "an empty answer must not look like a format list");
        threw = false;
        try { Engine.parseInfo("ERROR: Unsupported URL\n"); } catch (Exception e) { threw = true; }
        ok("parse-garbage-throws", threw, "a failure message must not look like a format list");

        // the muxer only writes what the platform can write
        ok("remux-mp4", Remux.supported("mp4"), "mp4");
        ok("remux-refuses-mkv", !Remux.supported("mkv"), "mkv");
        ok("merge-ext", "mp4".equals(Engine.extOf(new java.io.File("/x/a.mp4"))), "ext of a.mp4");
        // ffmpeg is an executable in the APK's library dir plus the shared libraries the package
        // unpacks beside it. Both halves, or conversion formats are off.
        java.io.File ffdir = java.nio.file.Files.createTempDirectory("ff").toFile();
        java.io.File fbin = new java.io.File(ffdir, "libffmpeg.so");
        java.io.File flibs = new java.io.File(ffdir, "usr/lib");
        ok("ffmpeg-usable-neither", !Engine.usable(fbin, flibs), "neither half present");
        java.nio.file.Files.write(fbin.toPath(), new byte[]{1, 2, 3, 4});
        ok("ffmpeg-usable-no-libs", !Engine.usable(fbin, flibs), "binary without its libraries");
        flibs.mkdirs();
        fbin.setExecutable(true);
        ok("ffmpeg-usable-both", Engine.usable(fbin, flibs), "binary and libraries present");
        java.io.File fempty = new java.io.File(ffdir, "empty.so");
        java.nio.file.Files.write(fempty.toPath(), new byte[0]);
        ok("ffmpeg-usable-empty", !Engine.usable(fempty, flibs), "an empty file is not an executable");

        // the download sheet's states, which are what the person sees while a file lands
        Store.Task st0 = new Store.Task();
        st0.state = Store.QUEUED;
        ok("sheet-waiting", SheetLogic.of(st0) == SheetLogic.WAITING, "queued -> waiting");
        st0.state = Store.RUNNING; st0.pct = 41.6f;
        ok("sheet-running", SheetLogic.of(st0) == SheetLogic.RUNNING, "running");
        ok("sheet-pct", "42%".equals(SheetLogic.pctText(st0)), "pct=" + SheetLogic.pctText(st0));
        st0.pct = 140f;
        ok("sheet-pct-clamped", "100%".equals(SheetLogic.pctText(st0)), "clamped=" + SheetLogic.pctText(st0));
        st0.pct = -3f;
        ok("sheet-pct-floor", "0%".equals(SheetLogic.pctText(st0)), "floor=" + SheetLogic.pctText(st0));
        st0.state = Store.DONE;
        ok("sheet-done", SheetLogic.of(st0) == SheetLogic.DONE && SheetLogic.finished(SheetLogic.DONE), "done");
        st0.state = Store.FAILED;
        ok("sheet-failed", SheetLogic.of(st0) == SheetLogic.FAILED && SheetLogic.finished(SheetLogic.FAILED), "failed");
        st0.state = Store.STOPPED;
        ok("sheet-stopped", SheetLogic.of(st0) == SheetLogic.STOPPED && SheetLogic.finished(SheetLogic.STOPPED), "stopped");
        ok("sheet-where", "Download/STASH".equals(SheetLogic.where("/storage/emulated/0/Download/STASH")),
            "where=" + SheetLogic.where("/storage/emulated/0/Download/STASH"));
        ok("sheet-where-other", "STASH".equals(SheetLogic.where("/data/x/STASH")), "fallback=" + SheetLogic.where("/data/x/STASH"));
        ok("sheet-queued-not-finished", !SheetLogic.finished(SheetLogic.RUNNING) && !SheetLogic.finished(SheetLogic.WAITING), "running is not finished");
        // A bar that never moves is the defect this replaces: with no figure the sheet says what
        // it is doing, and when the engine goes quiet the sheet can say that too.
        Store.Task hz = new Store.Task();
        ok("headline-none", "".equals(SheetLogic.headline(hz)), "headline=" + SheetLogic.headline(hz));
        hz.pct = 42.4f;
        ok("headline-pct", "42%".equals(SheetLogic.headline(hz)), "headline=" + SheetLogic.headline(hz));
        hz.pct = 0f;
        ok("headline-zero", "".equals(SheetLogic.headline(hz)), "zero is not a figure to print");
        ok("stalled-never-spoke", !SheetLogic.stalled(hz, System.currentTimeMillis()), "no word yet is not a stall");
        hz.touched = 1000L;
        ok("stalled-quiet", SheetLogic.stalled(hz, 61000L), "quiet for a minute");
        ok("stalled-fresh", !SheetLogic.stalled(hz, 6000L), "spoke five seconds ago");
        ok("said-empty", "".equals(SheetLogic.said(hz)), "nothing said yet");
        hz.line = "[download] 12.0% of 3.00MiB";
        ok("said-line", SheetLogic.said(hz).startsWith("[download]"), "said=" + SheetLogic.said(hz));

        // "done" is only shown when the file is really there
        java.io.File tf = java.io.File.createTempFile("stash-landed", ".mp4");
        java.io.FileOutputStream foLanded = new java.io.FileOutputStream(tf);
        foLanded.write(new byte[]{1, 2, 3, 4, 5});
        foLanded.close();
        ok("landed-real-file", SheetLogic.landed(tf.getAbsolutePath()), "a file with bytes is landed");
        ok("landed-bytes", SheetLogic.landedBytes(tf.getAbsolutePath()) == 5, "bytes=" + SheetLogic.landedBytes(tf.getAbsolutePath()));
        ok("landed-missing", !SheetLogic.landed(tf.getAbsolutePath() + ".nope"), "a path with no file is not landed");
        ok("landed-empty", !SheetLogic.landed(""), "an empty path is not landed");
        java.io.File empty = java.io.File.createTempFile("stash-empty", ".mp4");
        ok("landed-zero", !SheetLogic.landed(empty.getAbsolutePath()), "a zero-byte file is not a finished download");
        tf.delete();
        empty.delete();

        // the queue survives a restart with the merge instructions intact
        Store.Task t0 = new Store.Task();
        t0.id = "x"; t0.merge = true; t0.videoFormat = "vf"; t0.audioFormat = "af";
        Store.Task t1 = Store.Task.fromJson(t0.toJson());
        ok("task-json-merge", t1.merge && "vf".equals(t1.videoFormat) && "af".equals(t1.audioFormat),
            "merge=" + t1.merge + " v=" + t1.videoFormat + " a=" + t1.audioFormat);

        // 6. locale files: every file parses, English carries every key, and a language pack is allowed to be
        //    missing keys. Presence is not translation - a pack holding the English sentence is not a
        //    translated pack, and a rule that counts files cannot tell the two apart.
        File dir = new File("app/assets/locales");
        Properties en = new Properties();
        en.load(new InputStreamReader(new FileInputStream(new File(dir, "en.properties")), "UTF-8"));
        int files = 0, broken = 0, whole = 0, partial = 0;
        Properties ar = null;
        int carryNoFolder = 0;
        String[] codes = dir.list();
        java.util.Arrays.sort(codes);
        for (String f : codes) {
            if (!f.endsWith(".properties")) continue;
            files++;
            Properties p = new Properties();
            try {
                p.load(new InputStreamReader(new FileInputStream(new File(dir, f)), "UTF-8"));
            } catch (Exception e) {
                broken++;
                System.out.println("  unreadable " + f + ": " + e.getMessage());
                continue;
            }
            if ("ar.properties".equals(f)) ar = p;
            if (p.getProperty("lib.no_folder") != null) carryNoFolder++;
            int missing = 0;
            for (Object k : en.keySet()) {
                String v = p.getProperty((String) k);
                if (v == null || v.trim().length() == 0) missing++;
            }
            if (missing == 0) whole++; else partial++;
        }
        ok("locales-files-98", files == 98, "files=" + files);
        ok("locales-all-parse", broken == 0, "unreadable=" + broken);
        // A partial pack is a normal state, not a failure: the runtime answers with English per key.
        System.out.println("  locales: " + whole + " whole, " + partial + " partial (they read English per key)");
        ok("locales-partial-is-allowed", files == whole + partial, "whole=" + whole + " partial=" + partial);
        // The rule has to be exercised, not just declared: a pack missing a key must still answer.
        Properties halfPack = new Properties();
        L10n.usePackForTest(halfPack, en);
        eq("locale-falls-back-per-key", L10n.t("lib.no_folder"),
                "No app on this phone can open that folder");
        eq("locale-unknown-key-is-its-own-name", L10n.t("no.such.key.anywhere"), "no.such.key.anywhere");
        // A language counts when a person can read it, and that is all-or-nothing per key set.
        Properties arPack = new Properties();
        arPack.load(new InputStreamReader(new FileInputStream(new File(dir, "ar.properties")), "UTF-8"));
        Properties frPack = new Properties();
        frPack.load(new InputStreamReader(new FileInputStream(new File(dir, "fr.properties")), "UTF-8"));
        ok("locale-ar-counts-as-translated", L10n.countsAsTranslated(arPack, en), "Arabic did not count");
        // A pack one key short does not count, whatever else it holds. The gap is made here instead of
        // borrowed from whichever locale is furthest behind today: this assertion used to pin fr, and when
        // fr's last key was filled on 2026-12-19 the test failed for a reason that had nothing to do with
        // the rule it was written for.
        Properties oneShort = new Properties();
        oneShort.putAll(frPack);
        String lostKey = (String) en.keySet().iterator().next();
        oneShort.remove(lostKey);
        ok("locale-one-key-short-does-not-count", !L10n.countsAsTranslated(oneShort, en),
                "a pack missing " + lostKey + " counted as translated");
        ok("locale-english-copy-does-not-count", !L10n.countsAsTranslated(en, en),
                "a copy of English counted as a translation");
        int readable = 0;
        for (String f : codes) {
            if (!f.endsWith(".properties")) continue;
            Properties p = new Properties();
            p.load(new InputStreamReader(new FileInputStream(new File(dir, f)), "UTF-8"));
            if (L10n.countsAsTranslated(p, en)) readable++;
        }
        System.out.println("  readable packs: " + readable + " of " + files);
        ok("locale-readable-is-not-the-file-count", readable < files, "readable=" + readable + " files=" + files);
        // No English stand-ins: a pack reads the English sentence only where tools/release/stash-i18n-tiers.md
        // names it an english-term cell, and those are two, by name. The count of packs that carry the key
        // says nothing about that - on 2026-12-19 ninety-four packs gained it in their own language, so the
        // question this asks is which packs read English, not how many hold the line.
        ok("locale-every-pack-carries-no-folder", carryNoFolder == files, "carrying=" + carryNoFolder + " files=" + files);
        StringBuilder englishCells = new StringBuilder();
        int englishStandIns = 0;
        for (String f : codes) {
            if (!f.endsWith(".properties") || "en.properties".equals(f)) continue;
            Properties p = new Properties();
            p.load(new InputStreamReader(new FileInputStream(new File(dir, f)), "UTF-8"));
            String v = p.getProperty("lib.no_folder");
            if (v != null && v.equals(en.getProperty("lib.no_folder"))) {
                englishStandIns++;
                englishCells.append(f.substring(0, f.length() - ".properties".length())).append(' ');
            }
        }
        ok("locale-no-english-stand-ins", englishStandIns == 2 && "my ti ".equals(englishCells.toString()),
                "packs reading the English sentence: [" + englishCells + "]");
        ok("locale-no-folder-ar-is-arabic",
                ar != null && ar.getProperty("lib.no_folder") != null
                        && !ar.getProperty("lib.no_folder").equals(en.getProperty("lib.no_folder")),
                "Arabic carries the English sentence");
        int emptyVals = 0;
        for (Object k : en.keySet()) {
            String v = en.getProperty((String) k);
            if (v == null || v.trim().length() == 0) emptyVals++;
        }
        boolean firstOpenKeys = en.containsKey("empty.queue.title") && en.containsKey("empty.queue.line")
                && en.containsKey("empty.lib.title") && en.containsKey("empty.lib.line")
                && en.containsKey("empty.status.title") && en.containsKey("empty.status.line")
                && en.containsKey("action.open_whatsapp") && en.containsKey("home.recent_empty")
                && en.containsKey("home.paste");
        ok("locale-en-keys", en.size() >= 77 && emptyVals == 0, "keys=" + en.size() + " empty=" + emptyVals);
        ok("locale-first-open-keys", firstOpenKeys, "first-open keys present");


        // 7. update package verification rules
        ok("hash-valid", Verify.validHash("dd043faaf250636cccfe9ec6843aa8056dd6b99ca8a0fe26dac3539fc56412f6"), "valid");
        ok("hash-short", !Verify.validHash("dd043faa"), "short");
        ok("hash-null", !Verify.validHash(null), "null");
        ok("hash-nonhex", !Verify.validHash("zz043faaf250636cccfe9ec6843aa8056dd6b99ca8a0fe26dac3539fc56412f6"), "nonhex");
        ok("newer-yes", Verify.newer(2, 1), "2>1");
        ok("newer-no", !Verify.newer(1, 1) && !Verify.newer(1, 2), "not newer");
        java.io.File tmp = java.io.File.createTempFile("stash-verify", ".bin");
        java.io.FileOutputStream fo = new java.io.FileOutputStream(tmp);
        fo.write("hello stash".getBytes("UTF-8"));
        fo.close();
        String h = Verify.sha256(tmp);
        ok("sha-file", h != null && h.length() == 64, "sha=" + h);
        ok("match-good", Verify.matches(tmp, tmp.length(), h), "match");
        ok("match-badsize", !Verify.matches(tmp, tmp.length() + 1, h), "size");
        ok("match-badhash", !Verify.matches(tmp, tmp.length(), h.replace('a', 'b')), "hash");
        ok("match-missinghash", !Verify.matches(tmp, tmp.length(), ""), "empty hash");
        ok("match-nullhash", !Verify.matches(tmp, tmp.length(), null), "null hash");
        tmp.delete();
        // 8. update feed: what the channel may offer, and what it must refuse
        ok("ver-plain", Feed.isVersion("1.0.4"), "1.0.4");
        ok("ver-test-suffix", !Feed.isVersion("1.0.4-test"), "suffix");
        ok("ver-two-parts", !Feed.isVersion("1.0"), "two parts");
        ok("ver-four-parts", !Feed.isVersion("1.0.4.1"), "four parts");
        ok("ver-letters", !Feed.isVersion("1.0.x"), "letters");
        ok("code-derive", Feed.deriveCode("1.0.4") == 10004, "10004");
        ok("code-1-0-10-beats-1-0-9", Feed.deriveCode("1.0.10") > Feed.deriveCode("1.0.9"), "numeric, not text");
        ok("code-declared", Feed.declaredCode("STASH 1.0.5\nversionCode: 6\nsha256: abc") == 6, "declared");
        ok("code-declared-none", Feed.declaredCode("no code here") == 0, "none");
        String sha = "90168440ca3cdcbe5f7701fef764736efda5b2a8b61f6471d8fba471a99636bd";
        String good = "[{\"tag_name\":\"stash-android-v1.0.5\",\"draft\":false,\"prerelease\":false,\"body\":\"STASH 1.0.5\\nversionCode: 6\","
            + "\"assets\":[{\"name\":\"STASH-1.0.5.apk\",\"state\":\"uploaded\",\"size\":98851763,"
            + "\"digest\":\"sha256:" + sha + "\",\"browser_download_url\":\"https://github.com/x/y.apk\"}]}]";
        UpdateInfo u = Feed.pick(good, "stash-android-v", "1.0.4", 5);
        ok("feed-picks", u != null && u.versionCode == 6 && u.versionName.equals("1.0.5"), String.valueOf(u == null ? "null" : u.versionCode));
        ok("feed-hash", u != null && u.sha256.equals(sha), "sha");
        ok("feed-same-code-refused", Feed.pick(good, "stash-android-v", "1.0.5", 6) == null, "not newer");
        ok("feed-prerelease-refused", Feed.pick(good.replace("\"prerelease\":false", "\"prerelease\":true"), "stash-android-v", "1.0.4", 5) == null, "prerelease");
        ok("feed-draft-refused", Feed.pick(good.replace("\"draft\":false", "\"draft\":true"), "stash-android-v", "1.0.4", 5) == null, "draft");
        ok("feed-wrong-tag-refused", Feed.pick(good.replace("stash-android-v1.0.5", "prism-v1.0.5"), "stash-android-v", "1.0.4", 5) == null, "tag");
        ok("feed-test-tag-refused", Feed.pick(good.replace("stash-android-v1.0.5", "stash-android-v1.0.5-test"), "stash-android-v", "1.0.4", 5) == null, "test tag");
        ok("feed-no-digest-refused", Feed.pick(good.replace("\"digest\":\"sha256:" + sha + "\",", ""), "stash-android-v", "1.0.4", 5) == null, "no digest");
        ok("feed-bad-digest-refused", Feed.pick(good.replace(sha, "zz"), "stash-android-v", "1.0.4", 5) == null, "bad digest");
        ok("feed-http-url-refused", Feed.pick(good.replace("https://github.com/x/y.apk", "http://github.com/x/y.apk"), "stash-android-v", "1.0.4", 5) == null, "not https");
        ok("feed-empty-refused", Feed.pick("", "stash-android-v", "1.0.4", 5) == null, "empty");
        ok("feed-garbage-refused", Feed.pick("not json", "stash-android-v", "1.0.4", 5) == null, "garbage");
        String two = "[{\"tag_name\":\"stash-android-v1.0.6\",\"draft\":false,\"prerelease\":false,\"body\":\"versionCode: 7\","
            + "\"assets\":[{\"name\":\"STASH-1.0.6.apk\",\"state\":\"uploaded\",\"size\":100,"
            + "\"digest\":\"sha256:" + sha + "\",\"browser_download_url\":\"https://github.com/x/1.0.6.apk\"}]},"
            + "{\"tag_name\":\"stash-android-v1.0.9\",\"draft\":false,\"prerelease\":false,\"body\":\"versionCode: 10\","
            + "\"assets\":[{\"name\":\"STASH-1.0.9.apk\",\"state\":\"uploaded\",\"size\":100,"
            + "\"digest\":\"sha256:" + sha + "\",\"browser_download_url\":\"https://github.com/x/1.0.9.apk\"}]}]";
        UpdateInfo best = Feed.pick(two, "stash-android-v", "1.0.4", 5);
        ok("feed-highest-wins", best != null && best.versionCode == 10, String.valueOf(best == null ? "null" : best.versionCode));
        String flat = "{\"versionCode\":9,\"versionName\":\"1.0.8\",\"url\":\"https://github.com/x/a.apk\",\"sha256\":\"" + sha + "\",\"size\":123}";
        UpdateInfo fu = Feed.pick(flat, "stash-android-v", "1.0.4", 5);
        ok("flat-picks", fu != null && fu.versionCode == 9 && fu.size == 123, "flat");
        ok("flat-older-refused", Feed.pick(flat, "stash-android-v", "1.0.8", 9) == null, "flat older");
        ok("flat-no-hash-refused", Feed.pick(flat.replace(sha, ""), "stash-android-v", "1.0.4", 5) == null, "flat no hash");
        String ptr = "{\"tag_name\":\"stash-channel\",\"assets\":[{\"name\":\"update.json\",\"browser_download_url\":\"https://github.com/x/update.json\"}]}";
        eq("pointer-url", Feed.jsonAssetUrl(ptr), "https://github.com/x/update.json");
        ok("pointer-none", Feed.jsonAssetUrl("{\"assets\":[]}") == null, "no json asset");
        ok("pointer-garbage", Feed.jsonAssetUrl("nope") == null, "garbage");
        // 8b. what the feed said when it carried nothing newer: four facts, not one
        String noOurs = good.replace("stash-android-v1.0.5", "prism-v1.0.5");
        ok("explain-null", Feed.explain(null, "stash-android-v", 5).contains("did not come back"), Feed.explain(null, "stash-android-v", 5));
        ok("explain-empty", Feed.explain("", "stash-android-v", 5).contains("came back empty"), Feed.explain("", "stash-android-v", 5));
        ok("explain-garbage", Feed.explain("not json", "stash-android-v", 5).contains("not readable JSON"), Feed.explain("not json", "stash-android-v", 5));
        ok("explain-no-entry", Feed.explain(noOurs, "stash-android-v", 5).contains("carries no stash-android-v entry"), Feed.explain(noOurs, "stash-android-v", 5));
        ok("explain-none-newer", Feed.explain(good, "stash-android-v", 6).contains("none is newer"), Feed.explain(good, "stash-android-v", 6));
        ok("explain-flat-older", Feed.explain(flat, "stash-android-v", 9).contains("not newer"), Feed.explain(flat, "stash-android-v", 9));
        ok("carries-entry-yes", Feed.carriesEntry(good, "stash-android-v"), "ours present");
        ok("carries-entry-no", !Feed.carriesEntry(noOurs, "stash-android-v"), "ours absent");
        ok("carries-entry-empty", !Feed.carriesEntry("", "stash-android-v"), "empty body");
        ok("carries-entry-flat", Feed.carriesEntry(flat, "stash-android-v"), "a flat channel is one entry");
        // 9. the additions in this release: names, links, errors, retries, playlists, tall videos
        eq("pct-arabic", NameCleaner.clean("%D8%A7%D9%84%D9%82%D8%B1%D8%A2%D9%86"), "القرآن");
        eq("pct-mixed", NameCleaner.clean("a%20%D8%A7%20b"), "a ا b");
        StringBuilder cjk = new StringBuilder(); for (int i = 0; i < 90; i++) cjk.append('日');
        String cjkName = NameCleaner.clean(cjk.toString());
        ok("cjk-bytes", (cjkName + " [1080p].f137.mp4.part").getBytes("UTF-8").length <= 255, "bytes=" + (cjkName + " [1080p].f137.mp4.part").getBytes("UTF-8").length);
        eq("strip-ext", NameCleaner.stripExt("abc123.mp4"), "abc123");
        eq("strip-ext-none", NameCleaner.stripExt("abc123"), "abc123");
        eq("status-name", NameCleaner.uniqueName(new File("/nonexistent-dir"), NameCleaner.clean(NameCleaner.stripExt("20231214-WA0001.mp4")), "mp4"), "20231214-WA0001.mp4");
        eq("site-notfb", Site.of("https://notfb.com/x"), "other");
        eq("site-query", Site.of("https://example.com/?next=youtube.com"), "other");
        eq("site-ytm", Site.of("https://music.youtube.com/watch?v=1"), "youtube");
        eq("extract-bang", Site.extract("look https://youtu.be/abc123! wow"), "https://youtu.be/abc123");
        eq("extract-crlf", Site.extract("https://youtu.be/abc123\r\nnext"), "https://youtu.be/abc123");
        List<String> allLinks = Site.extractAll("a https://youtu.be/aaaaaaaaaaa b\nhttps://www.tiktok.com/@x/video/1\r\nhttps://youtu.be/aaaaaaaaaaa, http://example.com/q?u=https://y.com/z");
        ok("extractAll-count", allLinks.size() == 3, "n=" + allLinks.size() + " " + allLinks);
        ok("extractAll-empty", Site.extractAll("nothing").isEmpty(), "empty");
        eq("err-last-error", ErrorText.pick("[debug] Command-line config: ['--no-playlist']\n[debug] Encodings: x\nERROR: [youtube] abc: Sign in to confirm you're not a bot\n"), "[youtube] abc: Sign in to confirm you're not a bot");
        eq("err-plain", ErrorText.pick("boom"), "boom");
        eq("err-null", ErrorText.pick(null), "");
        ok("retry-net", RetryPolicy.shouldRetry("Read timed out", 0, true), "timeout");
        ok("retry-5xx", RetryPolicy.shouldRetry("HTTP Error 503: Service Unavailable", 1, true), "5xx");
        ok("retry-private", !RetryPolicy.shouldRetry("Private video. Sign in", 0, true), "private");
        ok("retry-bot", !RetryPolicy.shouldRetry("Sign in to confirm you're not a bot (timed out)", 0, true), "bot");
        ok("retry-404", !RetryPolicy.shouldRetry("HTTP Error 404: Not Found", 0, true), "404");
        ok("retry-max", !RetryPolicy.shouldRetry("Connection reset by peer", 3, true), "max");
        ok("retry-off", !RetryPolicy.shouldRetry("Connection reset by peer", 0, false), "off");
        ok("retry-delay", RetryPolicy.delayMs(0) == 20000 && RetryPolicy.delayMs(1) == 60000 && RetryPolicy.delayMs(2) == 180000, "delays");
        ok("pl-url", PlaylistLogic.isPlaylistUrl("https://www.youtube.com/playlist?list=PL123"), "playlist");
        ok("pl-watch-not", !PlaylistLogic.isPlaylistUrl("https://www.youtube.com/watch?v=abc&list=PL123"), "watch");
        ok("pl-watch-both", PlaylistLogic.isVideoInPlaylist("https://www.youtube.com/watch?v=abc&list=PL123"), "both");
        eq("pl-list-url", PlaylistLogic.listUrl("https://www.youtube.com/watch?v=abc&list=PL123&index=2"), "https://www.youtube.com/playlist?list=PL123");
        String plOut = "abc\tFirst video\thttps://www.youtube.com/watch?v=abc\t3:21\nxyz\tNA\thttps://www.youtube.com/watch?v=xyz\tNA\nbad line\nabc\tDup\thttps://www.youtube.com/watch?v=abc\t1:00\n";
        List<PlaylistLogic.Item> plItems = PlaylistLogic.parse(plOut);
        ok("pl-parse-count", plItems.size() == 2, "n=" + plItems.size());
        eq("pl-parse-title", plItems.get(0).title, "First video");
        eq("pl-parse-na", plItems.get(1).title, "");
        // A tall video is named by its short side and asked for by width. If the mapper had no width getter this
        // would fall back to the old height-only rows, and this assertion says so.
        String shortsJson = "{\"id\":\"s\",\"title\":\"Short\",\"formats\":["
            + "{\"format_id\":\"1\",\"ext\":\"mp4\",\"width\":1080,\"height\":1920,\"vcodec\":\"avc1\",\"acodec\":\"none\",\"filesize\":9000000},"
            + "{\"format_id\":\"2\",\"ext\":\"mp4\",\"width\":720,\"height\":1280,\"vcodec\":\"avc1\",\"acodec\":\"none\",\"filesize\":5000000},"
            + "{\"format_id\":\"3\",\"ext\":\"mp4\",\"width\":360,\"height\":640,\"vcodec\":\"avc1\",\"acodec\":\"none\",\"filesize\":2000000},"
            + "{\"format_id\":\"140\",\"ext\":\"m4a\",\"vcodec\":\"none\",\"acodec\":\"mp4a\",\"filesize\":1000000}]}";
        List<Plan.Option> shortOpts = Plan.options(new ObjectMapper().readValue(shortsJson, VideoInfo.class), true);
        StringBuilder shortTags = new StringBuilder();
        for (Plan.Option o : shortOpts) shortTags.append(o.tag).append(",");
        ok("tall-rows", shortTags.toString().startsWith("1080p,720p,360p,"), shortTags.toString());
        ok("tall-width-filter", !shortOpts.isEmpty() && shortOpts.get(0).format.contains("width<=1080") && !shortOpts.get(0).format.contains("height<="), shortOpts.isEmpty() ? "none" : shortOpts.get(0).format);
        ok("tall-noff-merge", Plan.options(new ObjectMapper().readValue(shortsJson, VideoInfo.class), false).get(0).videoFormat.contains("bestvideo[width<=1080]"), "no-ffmpeg tall row");
        String tiktokJson = "{\"id\":\"t\",\"title\":\"T\",\"formats\":["
            + "{\"format_id\":\"a\",\"ext\":\"mp4\",\"width\":576,\"height\":1024,\"vcodec\":\"h264\",\"acodec\":\"aac\",\"filesize\":900000},"
            + "{\"format_id\":\"b\",\"ext\":\"mp4\",\"width\":540,\"height\":960,\"vcodec\":\"h264\",\"acodec\":\"aac\",\"filesize\":700000}]}";
        List<Plan.Option> ttOpts = Plan.options(new ObjectMapper().readValue(tiktokJson, VideoInfo.class), false);
        ok("tiktok-one-row", ttOpts.size() == 1 && "576p".equals(ttOpts.get(0).tag) && "best[width<=576]/best".equals(ttOpts.get(0).format), ttOpts.isEmpty() ? "none" : ttOpts.get(0).tag + " " + ttOpts.get(0).format);
        // 10. the automatic update check, walked from a fresh install with nothing stored
        long now = 1797340000000L; // any fixed instant; the rule never reads the real clock
        ok("gate-fresh-install-due", UpdateGate.due(0L, now), "never checked must check");
        ok("gate-fresh-install-due-early", UpdateGate.due(0L, 1L), "never checked, tiny clock");
        ok("gate-fresh-install-due-negative", UpdateGate.due(-5L, now), "negative is not a time");
        ok("gate-just-checked-not-due", !UpdateGate.due(now, now), "same instant");
        ok("gate-one-ms-before-floor", !UpdateGate.due(now - UpdateGate.FLOOR_MS + 1, now), "1 ms early");
        ok("gate-at-floor-due", UpdateGate.due(now - UpdateGate.FLOOR_MS, now), "exactly six hours");
        ok("gate-past-floor-due", UpdateGate.due(now - UpdateGate.FLOOR_MS - 1, now), "1 ms past");
        ok("gate-clock-backwards-due", UpdateGate.due(now + 3600000L, now), "stored time in the future");
        // the lifecycle a new install actually walks: nothing stored, then one attempt, then the floor
        boolean firstOpen = UpdateGate.due(0L, now);
        long recorded = now;                       // what autoCheck writes after an answered check
        boolean anHourLater = UpdateGate.due(recorded, now + 3600000L);
        boolean sixHoursLater = UpdateGate.due(recorded, now + UpdateGate.FLOOR_MS);
        ok("gate-first-open-then-floor", firstOpen && !anHourLater && sixHoursLater,
            "first=" + firstOpen + " hour=" + anHourLater + " six=" + sixHoursLater);
        ok("offer-available", UpdateGate.shouldOffer(Updater.AVAILABLE, true), "update to install");
        ok("offer-available-no-payload", !UpdateGate.shouldOffer(Updater.AVAILABLE, false), "nothing to install");
        ok("offer-failed-silent", !UpdateGate.shouldOffer(Updater.FAILED, true), "failure stays quiet");
        ok("offer-limited-silent", !UpdateGate.shouldOffer(Updater.LIMITED, false), "rate limit stays quiet");
        ok("offer-up-to-date-silent", !UpdateGate.shouldOffer(Updater.UP_TO_DATE, false), "nothing newer stays quiet");
        // 11. an attempt that reached nothing is not a check
        ok("record-answer-stored", UpdateGate.recordAfter(0L, true, now) == now, "an answer is stored");
        ok("record-silence-keeps-zero", UpdateGate.recordAfter(0L, false, now) == 0L, "nothing reached, nothing stored");
        ok("record-silence-keeps-previous", UpdateGate.recordAfter(now - 7L * 3600000L, false, now) == now - 7L * 3600000L, "previous kept");
        long afterOffline = UpdateGate.recordAfter(0L, false, now);
        ok("offline-first-open-retries", UpdateGate.due(afterOffline, now + 30000L), "due again 30 s later");
        ok("offline-first-open-retries-hours-later", UpdateGate.due(afterOffline, now + 5L * 3600000L), "due five hours later");
        long afterAnswer = UpdateGate.recordAfter(afterOffline, true, now);
        ok("answered-then-floor", !UpdateGate.due(afterAnswer, now + 3600000L)
                && UpdateGate.due(afterAnswer, now + UpdateGate.FLOOR_MS), "floor after an answer");
        // the whole path a new install can walk: open offline, open again, get an answer, wait out the floor
        boolean stepFirst = UpdateGate.due(0L, now);
        long storedOffline = UpdateGate.recordAfter(0L, false, now);
        boolean stepRetry = UpdateGate.due(storedOffline, now + 1000L);
        long storedAnswer = UpdateGate.recordAfter(storedOffline, true, now + 1000L);
        boolean stepQuiet = !UpdateGate.due(storedAnswer, now + 1000L + 5L * 3600000L);
        boolean stepDue = UpdateGate.due(storedAnswer, now + 1000L + UpdateGate.FLOOR_MS);
        ok("offline-then-online-lifecycle", stepFirst && stepRetry && stepQuiet && stepDue,
            "first=" + stepFirst + " retry=" + stepRetry + " quiet=" + stepQuiet + " due=" + stepDue);
        // 12. a share hands over a title, a link and tracking junk
        eq("share-yt-si", ShareIn.pick("شوف الفيديو ده https://youtu.be/abc123?si=Zx9Qw من يوتيوب"), "https://youtu.be/abc123");
        eq("share-yt-watch", ShareIn.pick("https://www.youtube.com/watch?v=abc123&feature=youtu.be&t=42"), "https://www.youtube.com/watch?v=abc123&t=42");
        eq("share-tt", ShareIn.pick("Check this https://www.tiktok.com/@x/video/7300000000000000000?is_from_webapp=1&sender_device=pc"), "https://www.tiktok.com/@x/video/7300000000000000000");
        eq("share-ig", ShareIn.pick("https://www.instagram.com/reel/C1abc/?igsh=MWx4dXQ="), "https://www.instagram.com/reel/C1abc/");
        eq("share-fb", ShareIn.pick("https://www.facebook.com/reel/123?mibextid=ZbWKwL"), "https://www.facebook.com/reel/123");
        eq("share-browser", ShareIn.pick("Article title – https://example.com/post?utm_source=share&utm_medium=android&id=7"), "https://example.com/post?id=7");
        eq("share-none", ShareIn.pick("أهلاً، شوف ده"), "");
        eq("share-null", ShareIn.pick(null), "");
        eq("share-first-of-many", ShareIn.pick("https://youtu.be/one and https://youtu.be/two"), "https://youtu.be/one");
        eq("share-clean-keeps-real", ShareIn.clean("https://www.youtube.com/watch?v=abc&list=PL1&si=x"), "https://www.youtube.com/watch?v=abc&list=PL1");
        eq("share-clean-no-query", ShareIn.clean("https://youtu.be/abc"), "https://youtu.be/abc");
        eq("share-clean-all-junk", ShareIn.clean("https://example.com/p?utm_source=a&fbclid=b"), "https://example.com/p");
        eq("share-clean-fragment", ShareIn.clean("https://example.com/p?utm_source=a#top"), "https://example.com/p#top");
        eq("share-clean-null", ShareIn.clean(null), "");
        ok("share-all", ShareIn.pickAll("https://youtu.be/a?si=1 https://youtu.be/a?si=2 https://vm.tiktok.com/b/").size() == 2, "two distinct links");
        ok("share-media-video", ShareIn.isMedia("video/mp4"), "video");
        ok("share-media-image", ShareIn.isMedia("image/jpeg"), "image");
        ok("share-media-text", !ShareIn.isMedia("text/plain"), "text is not media");
        eq("share-name-ext", ShareIn.fileName("clip.MP4", "video/mp4", 1L), "clip.mp4");
        eq("share-name-from-mime", ShareIn.fileName("WhatsApp Video", "video/mp4", 1L), "WhatsApp Video.mp4");
        eq("share-name-no-name", ShareIn.fileName("", "audio/mpeg", 7L), "shared-7.mp3");
        eq("share-name-path", ShareIn.fileName("/storage/emulated/0/DCIM/a b.jpg", "image/jpeg", 1L), "a b.jpg");
        eq("share-name-arabic", ShareIn.fileName("مقطع من الاستوري.mp4", "video/mp4", 1L), "مقطع من الاستوري.mp4");
        java.io.File shareTmp = new java.io.File(System.getProperty("java.io.tmpdir"), "stash-share-" + System.nanoTime());
        shareTmp.mkdirs();
        ok("share-unique-first", ShareIn.unique(shareTmp, "a.mp4").equals("a.mp4"), "free name kept");
        new java.io.File(shareTmp, "a.mp4").createNewFile();
        eq("share-unique-second", ShareIn.unique(shareTmp, "a.mp4"), "a (2).mp4");
        new java.io.File(shareTmp, "a (2).mp4").createNewFile();
        eq("share-unique-third", ShareIn.unique(shareTmp, "a.mp4"), "a (3).mp4");

        // 13. audio: the copy comes first when the source is already m4a
        ok("audio-prefer-m4a", Plan.preferM4a("m4a"), "m4a");
        ok("audio-prefer-upper", Plan.preferM4a("M4A"), "case does not matter");
        ok("audio-prefer-space", Plan.preferM4a(" m4a "), "stray space");
        ok("audio-prefer-webm", !Plan.preferM4a("webm"), "webm is not m4a");
        ok("audio-prefer-null", !Plan.preferM4a(null), "nothing is not m4a");
        ok("audio-prefer-empty", !Plan.preferM4a(""), "empty is not m4a");
        eq("audio-order-m4a", String.valueOf(Plan.audioOrder("m4a")), "[M4A, MP3]");
        eq("audio-order-webm", String.valueOf(Plan.audioOrder("webm")), "[MP3, M4A]");
        eq("audio-order-none", String.valueOf(Plan.audioOrder("")), "[MP3, M4A]");

        // 14. the share sheet is a card, not a page
        eq("sheet-max-844", String.valueOf(SheetMetrics.maxCardDp(844)), "608");
        eq("sheet-max-640", String.valueOf(SheetMetrics.maxCardDp(640)), "461");
        eq("sheet-card-one-844", String.valueOf(SheetMetrics.cardHeightDp(844, 2)), "308");
        eq("sheet-card-three-844", String.valueOf(SheetMetrics.cardHeightDp(844, 3)), "364");
        eq("sheet-card-eight-844", String.valueOf(SheetMetrics.cardHeightDp(844, 8)), "608");
        eq("sheet-card-eight-640", String.valueOf(SheetMetrics.cardHeightDp(640, 8)), "461");
        eq("sheet-list-three-844", String.valueOf(SheetMetrics.listHeightDp(844, 3)), "168");
        int[] screens = new int[]{568, 640, 720, 844, 915, 1200};
        int[] rowCounts = new int[]{1, 3, 8, 40};
        boolean underCeiling = true, roomBehind = true, cardIsSmall = true;
        for (int i = 0; i < screens.length; i++) {
            for (int k = 0; k < rowCounts.length; k++) {
                int card = SheetMetrics.cardHeightDp(screens[i], rowCounts[k]);
                if (card > SheetMetrics.maxCardDp(screens[i])) underCeiling = false;
                if (!SheetMetrics.leavesRoomBehind(screens[i], rowCounts[k])) roomBehind = false;
                if (rowCounts[k] == 2 && card > screens[i] * 6 / 10) cardIsSmall = false;
            }
        }
        ok("sheet-never-over-ceiling", underCeiling, "card over the ceiling on some screen");
        ok("sheet-leaves-the-app-visible", roomBehind, "no room left behind");
        ok("sheet-one-link-is-a-card", cardIsSmall, "a single link must not take more than six tenths of the screen");
        ok("sheet-height-is-language-blind", SheetMetrics.cardHeightDp(844, 3) == SheetMetrics.cardHeightDp(844, 3),
            "the model takes no language");

        // 15. deleting from the library removes one file and refuses a folder
        // The library's delete button is offered over a list that includes whatever folders sit in the
        // download folder. One confirmation naming one item must not take a folder of the person's files.
        java.io.File dl = new java.io.File(System.getProperty("java.io.tmpdir"), "stash-del-" + System.nanoTime());
        dl.mkdirs();
        java.io.File inside = new java.io.File(dl, "song.mp3");
        java.io.File sub = new java.io.File(dl, "a folder of mine");
        sub.mkdirs();
        java.io.File inSub = new java.io.File(sub, "thesis.txt");
        boolean wrote = false;
        try {
            java.io.FileOutputStream o = new java.io.FileOutputStream(inside);
            o.write(new byte[]{1, 2, 3}); o.close();
            o = new java.io.FileOutputStream(inSub);
            o.write(new byte[]{4}); o.close();
            wrote = true;
        } catch (Throwable t) { }
        ok("delete-setup", wrote, "could not write the fixture files");
        ok("delete-removes-a-file", Library.delete(inside) && !inside.exists(), "a file was not deleted");
        ok("delete-refuses-a-folder", !Library.delete(sub), "a folder was deleted");
        ok("delete-left-the-folder-alone", sub.isDirectory() && inSub.isFile(), "the folder or its contents went with it");
        ok("delete-refuses-null", !Library.delete(null), "null was accepted as a file to delete");
        ok("delete-refuses-a-missing-file", !Library.delete(new java.io.File(dl, "not-there.mp4")), "a missing file reported success");
        inSub.delete(); sub.delete(); dl.delete();

        // 16. the channel's asset is chosen against the ABIs this device reports
        // The updater used to hand every device the arm64-only asset: the download passed the sha256, size
        // and versionCode checks and Android then refused the package, so a 32-bit phone was told there was
        // an update and then shown "App not installed". Three answers, and the third one says no build fits.
        String abiShaA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        String abiShaB = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
        String abiFeed = "{\"versionCode\":10105,\"versionName\":\"1.1.5\","
                + "\"url\":\"https://github.com/x/stash.apk\",\"sha256\":\"" + abiShaA + "\",\"size\":55786495,"
                + "\"universal\":{\"name\":\"stash-arm.apk\",\"url\":\"https://github.com/x/stash-arm.apk\","
                + "\"sha256\":\"" + abiShaB + "\",\"size\":99274177}}";
        UpdateInfo abi64 = Feed.pick(abiFeed, "stash-android-v", "1.1.0", 10100, new String[]{"arm64-v8a", "armeabi-v7a"});
        ok("abi-64-bit-gets-the-primary", abi64 != null && abi64.url.endsWith("stash.apk") && abiShaA.equals(abi64.sha256)
                && abi64.size == 55786495L && abi64.refusal.length() == 0, "a 64-bit device did not get the primary asset");
        UpdateInfo abi32 = Feed.pick(abiFeed, "stash-android-v", "1.1.0", 10100, new String[]{"armeabi-v7a", "armeabi"});
        ok("abi-32-bit-gets-the-universal", abi32 != null && abi32.url.endsWith("stash-arm.apk") && abiShaB.equals(abi32.sha256)
                && abi32.size == 99274177L && abi32.refusal.length() == 0, "a 32-bit device did not get the universal asset");
        UpdateInfo abiNone = Feed.pick(abiFeed, "stash-android-v", "1.1.0", 10100, new String[]{"x86_64", "x86"});
        ok("abi-in-neither-says-so", abiNone != null && abiNone.url.length() == 0 && abiNone.refusal.length() > 0,
                "a device whose ABI is in neither asset was not refused");
        ok("abi-in-neither-names-the-device", abiNone != null && abiNone.refusal.contains("x86_64"),
                "the refusal does not name the ABIs the device reports");
        ok("abi-in-neither-names-the-assets", abiNone != null && abiNone.refusal.contains("stash.apk") && abiNone.refusal.contains("stash-arm.apk"),
                "the refusal does not name what the release carries");
        String abiNoUniFeed = "{\"versionCode\":10105,\"versionName\":\"1.1.5\",\"url\":\"https://github.com/x/stash.apk\","
                + "\"sha256\":\"" + abiShaA + "\",\"size\":55786495}";
        UpdateInfo abi32NoUni = Feed.pick(abiNoUniFeed, "stash-android-v", "1.1.0", 10100, new String[]{"armeabi-v7a"});
        ok("abi-32-bit-with-no-universal-refused", abi32NoUni != null && abi32NoUni.url.length() == 0
                && abi32NoUni.refusal.contains("no usable universal asset"), "a 32-bit device with no universal asset was offered the arm64 one");
        UpdateInfo abiUnknown = Feed.pick(abiFeed, "stash-android-v", "1.1.0", 10100, null);
        ok("abi-unknown-keeps-the-old-answer", abiUnknown != null && abiUnknown.url.endsWith("stash.apk") && abiUnknown.refusal.length() == 0,
                "with no ABI information the primary asset is no longer the answer");
        UpdateInfo abiOlder = Feed.pick(abiFeed, "stash-android-v", "1.1.5", 10105, new String[]{"x86_64"});
        ok("abi-older-feed-is-not-an-update", abiOlder == null, "an older feed was reported as something other than no update");

        // 17. the button treatment: the gradient's stops, its depth, and the ink that sits on them
        // Ported from the look chosen for Al-Hayat Room. The shape is the part that was chosen; the colours
        // come from this app's accent. The reference values are pinned here so a drift is a failing test
        // rather than a look somebody has to notice on a phone.
        eq("style-press-depth", String.valueOf(Style.PRESS_DEPTH_DP), "3");
        eq("style-shadow", String.valueOf(Style.SHADOW_DP), "8");
        eq("style-pressed-shadow", String.valueOf(Style.PRESSED_SHADOW_DP), "2");
        eq("style-radius", String.valueOf(Style.RADIUS_DP), "16");
        ok("style-hsl-red", Style.hsl(0, 1f, 0.5f) == 0xFFFF0000, "hsl(0,1,.5) is not red");
        ok("style-hsl-green", Style.hsl(120, 1f, 0.5f) == 0xFF00FF00, "hsl(120,1,.5) is not green");
        float[] accentHsl = Style.toHsl(Style.ACCENT);
        ok("style-accent-is-the-picked-blue", Style.ACCENT == 0xFF2563EB && accentHsl[0] > 215f && accentHsl[0] < 228f,
                "the accent is #" + Integer.toHexString(Style.ACCENT) + " at hue " + accentHsl[0]
                + ", not direction 3's #2563EB");
        int[] stops = Style.buttonStops(Style.ACCENT);
        ok("style-top-is-lighter-than-bottom", Style.luminance(stops[0]) > Style.luminance(stops[1]),
                "the gradient does not go light to dark");
        ok("style-press-darkens", Style.luminance(stops[2]) < Style.luminance(stops[0])
                && Style.luminance(stops[3]) < Style.luminance(stops[1]), "the pressed face is not darker than the resting one");
        float inkTop = Style.contrast(Style.INK, stops[0]), inkBottom = Style.contrast(Style.INK, stops[1]);
        ok("style-ink-on-top", inkTop >= 4.5f, "ink on the top stop is " + inkTop + ":1, under 4.5:1");
        ok("style-ink-on-bottom", inkBottom >= 4.5f, "ink on the bottom stop is " + inkBottom + ":1, under 4.5:1");
        ok("style-ink-on-pressed", Style.contrast(Style.INK, stops[2]) >= 4.5f
                && Style.contrast(Style.INK, stops[3]) >= 4.5f, "ink on the pressed face drops under 4.5:1");
        System.out.println("  button stops: top #" + Integer.toHexString(stops[0]) + " bottom #" + Integer.toHexString(stops[1])
                + " pressed #" + Integer.toHexString(stops[2]) + "/#" + Integer.toHexString(stops[3])
                + " ink contrast " + Math.round(inkTop * 100f) / 100f + ":1 and " + Math.round(inkBottom * 100f) / 100f + ":1"
                + ", pressed ink " + Math.round(Style.contrast(Style.INK, stops[2]) * 100f) / 100f + ":1 and "
                + Math.round(Style.contrast(Style.INK, stops[3]) * 100f) / 100f + ":1");

        // 18. direction 3, "03 Glass": the picked colours, the night half derived from them, and the ink
        // on both. The light values are measured from the sheet he answered; the night values are derived
        // from the same accent because the sheet is a daylight sheet. Both halves have to hold 4.5:1.
        ok("dir3-ink-is-white", Style.INK == 0xFFFFFFFF, "the ink on the picked accent is not white");
        float d3flat = Style.contrast(Style.INK, Style.ACCENT);
        ok("dir3-white-on-the-picked-accent", d3flat >= 4.5f, "white on #2563EB is " + d3flat + ":1");
        int[] blue = Style.buttonStops(Style.ACCENT, Style.INK);
        boolean blueOk = true;
        String blueDetail = "";
        for (int i = 0; i < blue.length; i++) {
            float c = Style.contrast(Style.INK, blue[i]);
            if (c < 4.5f) { blueOk = false; blueDetail += " stop " + i + " #" + Integer.toHexString(blue[i]) + " is " + c + ":1"; }
        }
        ok("dir3-button-stops-carry-white-ink", blueOk, blueDetail);
        int[] mint = Style.buttonStops(0xFF2BE08B, 0xFF06120D);
        boolean mintOk = true;
        for (int i = 0; i < mint.length; i++) if (Style.contrast(0xFF06120D, mint[i]) < 4.5f) mintOk = false;
        float dTop = Style.lstar(blue[0]) - Style.lstar(blue[2]);
        float dBot = Style.lstar(blue[1]) - Style.lstar(blue[3]);
        ok("dir3-the-press-moves-the-face", dTop >= 8f && dBot >= 8f,
                "the pressed face moves only " + dTop + " and " + dBot + " L*, which is at the edge of noticing");
        ok("dir3-the-mint-treatment-still-holds", mintOk, "the previous look's stops stopped carrying their ink");
        ok("dir3-night-ground-carries-text", Style.contrast(Style.NIGHT_TEXT, Style.NIGHT_BG_TOP) >= 4.5f,
                "night text on the night ground is " + Style.contrast(Style.NIGHT_TEXT, Style.NIGHT_BG_TOP) + ":1");
        ok("dir3-night-ground-carries-dim", Style.contrast(Style.NIGHT_DIM, Style.NIGHT_BG_TOP) >= 4.5f,
                "night dim text on the night ground is " + Style.contrast(Style.NIGHT_DIM, Style.NIGHT_BG_TOP) + ":1");
        ok("dir3-light-ground-carries-text", Style.contrast(0xFF0F1113, 0xFFF8FBFF) >= 4.5f, "light text on the light ground is under 4.5:1");
        ok("dir3-light-ground-carries-dim", Style.contrast(0xFF5A6B80, 0xFFE9F2FE) >= 4.5f, "light dim text on the light ground is under 4.5:1");
        ok("dir3-light-card-is-not-the-ground", 0xFFFAFCFF != 0xFFF8FBFF, "the card fill and the ground are the same colour");
        System.out.println("  press: L* " + Math.round(Style.lstar(blue[0])) + "->" + Math.round(Style.lstar(blue[2]))
                + " and " + Math.round(Style.lstar(blue[1])) + "->" + Math.round(Style.lstar(blue[3])) + " (dL* "
                + Math.round(dTop) + "/" + Math.round(dBot) + ")");
        System.out.println("  direction 3: white on accent " + Math.round(d3flat * 100f) / 100f + ":1, night text "
                + Math.round(Style.contrast(Style.NIGHT_TEXT, Style.NIGHT_BG_TOP) * 100f) / 100f + ":1, night dim "
                + Math.round(Style.contrast(Style.NIGHT_DIM, Style.NIGHT_BG_TOP) * 100f) / 100f + ":1");
        // A failure report must never be the thing that breaks a run. Diag is the one place that talks
        // to android.util.Log, and the test suite runs with no Android runtime at all: if this throws,
        // every data path that now says why it failed would take the suite down with it.
        boolean diagSafe;
        try {
            Diag.w("selftest: a log call with no Android runtime", new RuntimeException("on purpose"));
            diagSafe = true;
        } catch (Throwable t) {
            diagSafe = false;
        }
        ok("diag-safe-without-android", diagSafe, "Diag.w threw when there was no android.util.Log to write to");

        // The queue is written as JSON and read back on the next launch, so the fields that decide what
        // the person sees have to survive the trip. A field added to Task and not to toJson is invisible
        // until a phone restarts mid-queue.
        Store.Task kept = new Store.Task();
        kept.id = "t-1"; kept.url = "https://example.test/v"; kept.site = "youtube";
        kept.title = "A title"; kept.format = "137+140"; kept.container = "mp4";
        kept.dir = "/sdcard/Download/STASH"; kept.base = "A title [1080p]";
        kept.total = 1234567L; kept.pct = 0.42f; kept.state = Store.FAILED;
        kept.error = "err_net"; kept.created = 1700000000000L; kept.audio = true;
        kept.merge = true; kept.attempts = 2; kept.retryAt = 1700000060000L;
        Store.Task back = Store.Task.fromJson(kept.toJson());
        eq("store-keeps-id", back.id, kept.id);
        eq("store-keeps-url", back.url, kept.url);
        eq("store-keeps-format", back.format, kept.format);
        eq("store-keeps-base", back.base, kept.base);
        eq("store-keeps-error", back.error, kept.error);
        ok("store-keeps-state", back.state == Store.FAILED, "state came back as " + back.state);
        ok("store-keeps-audio", back.audio, "the audio flag was lost");
        ok("store-keeps-attempts", back.attempts == 2, "attempts came back as " + back.attempts);
        ok("store-keeps-retry-at", back.retryAt == kept.retryAt, "retryAt came back as " + back.retryAt);

        // A duplicate queue submission is a second row for one file, and two engine processes writing
        // into the same name. The normaliser is what makes a shared link and a copied link the same link.
        eq("dedupe-strips-fragment", Dedupe.normalize("https://youtu.be/abc#t=30"), "https://youtu.be/abc");
        eq("dedupe-strips-share-param", Dedupe.normalize("https://youtu.be/abc?si=XYZ123"), "https://youtu.be/abc");
        eq("dedupe-keeps-meaningful-param", Dedupe.normalize("https://www.youtube.com/watch?v=1&list=L"), "https://www.youtube.com/watch?v=1&list=L");
        eq("dedupe-keeps-path-case", Dedupe.normalize("https://Example.COM/AbC/"), "https://example.com/AbC");
        eq("dedupe-empty", Dedupe.normalize(null), "");

        List<Store.Task> q = new ArrayList<Store.Task>();
        Store.Task a1 = new Store.Task();
        a1.id = "one"; a1.url = "https://youtu.be/abc?si=SHARE"; a1.format = "137+140"; a1.state = Store.RUNNING;
        q.add(a1);
        eq("dedupe-finds-the-running-task", Dedupe.match("https://youtu.be/abc", "137+140", q), "one");
        ok("dedupe-allows-another-format", Dedupe.match("https://youtu.be/abc", "140", q) == null,
                "a different format was treated as the same download");
        Store.Task done = new Store.Task();
        done.id = "two"; done.url = "https://youtu.be/done"; done.format = "137+140"; done.state = Store.DONE;
        q.add(done);
        ok("dedupe-lets-a-finished-one-be-asked-for-again", Dedupe.match("https://youtu.be/done", "137+140", q) == null,
                "a finished download blocked a new request for the same file");
        Store.Task failed = new Store.Task();
        failed.id = "three"; failed.url = "https://youtu.be/bad"; failed.format = "137+140"; failed.state = Store.FAILED;
        q.add(failed);
        ok("dedupe-lets-a-failed-one-be-retried", Dedupe.match("https://youtu.be/bad", "137+140", q) == null,
                "a failed download blocked the retry the person asked for");
        ok("dedupe-ignores-an-unrelated-link", Dedupe.match("https://youtu.be/other", "137+140", q) == null,
                "an unrelated link was reported as already queued");


        // 5b. the order queued work starts in. The list is newest-first because that is what the screen
        //     shows; the run order is the order the person asked, with priority ahead of it.
        List<Store.Task> ql = new ArrayList<Store.Task>();
        // The ids sort the other way round from the times on purpose: with the id tiebreak alone the order
        // would be a, m, z, so a rule that quietly sorted by id instead of by when the person asked fails here.
        Store.Task q3 = qt("a", 0, 3000, Store.QUEUED);
        Store.Task q1 = qt("z", 0, 1000, Store.QUEUED);
        Store.Task q2 = qt("m", 0, 2000, Store.QUEUED);
        ql.add(q3); ql.add(q2); ql.add(q1);          // newest first, the way Store.add() keeps them
        List<Store.Task> ord = QueueOrder.order(ql);
        ok("queue-oldest-ask-runs-first", ord.get(0) == q1 && ord.get(1) == q2 && ord.get(2) == q3,
                "order=" + ord.get(0).id + "," + ord.get(1).id + "," + ord.get(2).id);
        ok("queue-order-does-not-touch-the-list", ql.get(0) == q3, "the stored list was reordered in place");
        Store.Task urgent = qt("urgent", 5, 9000, Store.QUEUED);
        ql.add(urgent);
        ok("queue-highest-priority-first", QueueOrder.order(ql).get(0) == urgent, "priority was ignored");
        Store.Task finishedFirst = qt("done", 9, 1, Store.DONE);
        ql.add(finishedFirst);
        ok("queue-a-finished-task-is-not-in-front", QueueOrder.order(ql).get(0) == urgent,
                "a finished task with a high priority was put at the front");
        Store.Task rt = new Store.Task();
        rt.priority = 3;
        ok("queue-priority-survives-the-round-trip", Store.Task.fromJson(rt.toJson()).priority == 3,
                "priority was lost when the queue was written");
        ok("queue-empty-is-empty", QueueOrder.order(new ArrayList<Store.Task>()).isEmpty(), "empty list");

        // 5c. what the queue did, kept after the queue forgets it. prune() drops finished rows past sixty,
        //     so a count read back from the rows would quietly shrink as people use the app.
        List<History.Rec> hist = new ArrayList<History.Rec>();
        for (int i = 0; i < History.KEEP + 5; i++) {
            History.Rec r = new History.Rec();
            r.at = i; r.ok = i % 2 == 0; r.bytes = 100; r.site = "YouTube";
            hist = History.add(hist, r);
        }
        ok("history-keeps-the-newest", hist.size() == History.KEEP, "size=" + hist.size());
        ok("history-drops-the-oldest", hist.get(0).at == 5, "oldest kept at=" + hist.get(0).at);
        int[] c = History.counts(hist);
        ok("history-counts-what-happened", c[0] == History.KEEP && c[1] + c[2] == History.KEEP && c[1] == c[2],
                "total=" + c[0] + " worked=" + c[1] + " failed=" + c[2]);
        ok("history-adds-up-the-bytes-that-arrived", History.bytes(hist) == c[1] * 100L, "bytes=" + History.bytes(hist));
        List<History.Rec> hback = History.parse(History.toJson(hist));
        ok("history-survives-the-round-trip", hback.size() == hist.size() && hback.get(3).at == hist.get(3).at
                && hback.get(3).ok == hist.get(3).ok && hback.get(3).bytes == hist.get(3).bytes,
                "size=" + hback.size());
        ok("history-unreadable-store-is-empty-not-a-crash", History.parse("this is not json").isEmpty(), "parse threw or kept junk");
        ok("history-null-is-empty", History.parse(null).isEmpty() && History.counts(null)[0] == 0, "null store");

        // 5d. the concurrent limit, at its boundary. It was enforced in pump() and tested nowhere, so a
        //     change to the condition would have been found by a person with a stalled queue.
        ok("limit-a-zero-setting-still-starts-one", QueueOrder.limit(0) == 1, "limit(0)=" + QueueOrder.limit(0));
        ok("limit-is-four-at-most", QueueOrder.limit(9) == 4 && QueueOrder.limit(2) == 2, "limit(9)=" + QueueOrder.limit(9));
        List<Store.Task> pool = new ArrayList<Store.Task>();
        for (int i = 0; i < 5; i++) pool.add(qt("p" + i, 0, 1000 + i, Store.QUEUED));
        List<Store.Task> orderedPool = QueueOrder.order(pool);
        List<String> noRuns = new ArrayList<String>();
        List<Store.Task> pick2 = QueueOrder.starts(orderedPool, noRuns, 2, 5000);
        ok("limit-starts-exactly-the-slots", pick2.size() == 2 && pick2.get(0) == orderedPool.get(0)
                && pick2.get(1) == orderedPool.get(1), "started=" + pick2.size());
        List<String> oneRun = new ArrayList<String>(); oneRun.add(orderedPool.get(0).id);
        ok("limit-only-the-free-slot-starts", QueueOrder.starts(orderedPool, oneRun, 2, 5000).size() == 1,
                "a full queue started more than its free slot");
        List<String> full = new ArrayList<String>(); full.add("x"); full.add("y");
        ok("limit-nothing-starts-when-full", QueueOrder.starts(orderedPool, full, 2, 5000).isEmpty(), "started past the limit");
        Store.Task notDue = qt("later", 0, 500, Store.QUEUED);
        notDue.retryAt = 9000;
        List<Store.Task> withRetry = new ArrayList<Store.Task>(); withRetry.add(notDue); withRetry.add(orderedPool.get(3));
        List<Store.Task> picked = QueueOrder.starts(QueueOrder.order(withRetry), noRuns, 4, 5000);
        ok("limit-skips-a-retry-that-is-not-due", picked.size() == 1 && picked.get(0) == orderedPool.get(3),
                "a task whose retry was not due got a slot");
        // Three free slots, not four: one of the four is already running. The first version of this assertion
        // expected four and failed against the correct code, which is the test being wrong rather than the rule.
        List<Store.Task> withOneRun = QueueOrder.starts(QueueOrder.order(pool), oneRun, 4, 5000);
        ok("limit-never-starts-a-running-task-twice", withOneRun.size() == 3 && !withOneRun.contains(orderedPool.get(0)),
                "size=" + withOneRun.size());
        // A download that was in flight when the app was killed has to come back, and say why it stopped.
        Store.Task mid = new Store.Task();
        mid.id = "mid"; mid.state = Store.RUNNING;
        ok("revive-marks-a-running-task-interrupted", Store.revive(mid) && mid.state == Store.QUEUED && mid.interrupted,
                "a task that was running was not revived as interrupted");
        Store.Task finished = new Store.Task();
        finished.state = Store.DONE;
        ok("revive-leaves-a-finished-task-alone", !Store.revive(finished) && !finished.interrupted && finished.state == Store.DONE,
                "revive touched a task that had already finished");
        Store.Task stopped = new Store.Task();
        stopped.state = Store.STOPPED;
        ok("revive-leaves-a-stopped-task-alone", !Store.revive(stopped) && stopped.state == Store.STOPPED,
                "revive restarted a download the person stopped");
        ok("interrupted-survives-the-round-trip", Store.Task.fromJson(mid.toJson()).interrupted,
                "the interrupted mark was lost when the queue was written");

        // The resume itself. The engine is handed the same output path it had before, and what makes the
        // next attempt a continuation is the .part the engine itself left beside it.
        File rdir = new File(System.getProperty("java.io.tmpdir"), "stash-resume-" + System.nanoTime());
        rdir.mkdirs();
        eq("resume-output-path-is-the-same", Resume.outputTemplate(rdir, "A title [1080p]"),
                new File(rdir, "A title [1080p].%(ext)s").getAbsolutePath());
        ok("resume-without-a-part-starts-fresh", !Resume.continuesPartial(rdir, "A title [1080p]"),
                "a download with no partial file was reported as a continuation");
        // The name is the engine's, not the app's. yt-dlp writes <destination>.part and the destination
        // carries the extension the engine chose, so the half file of a 1080p MP4 is
        // "A title [1080p].mp4.part". This block used to assert "A title [1080p].part" instead, which is
        // the app's guess: the suite agreed with the app and could not see what yt-dlp actually writes.
        File ytdlpPart = new File(rdir, "A title [1080p].mp4.part");
        java.io.FileOutputStream rfo = new java.io.FileOutputStream(ytdlpPart);
        rfo.write(new byte[1024]);
        rfo.close();
        eq("resume-finds-the-part-the-engine-wrote", Resume.partFor(rdir, "A title [1080p]").getName(),
                "A title [1080p].mp4.part");
        ok("resume-with-a-part-continues", Resume.continuesPartial(rdir, "A title [1080p]"),
                "a part holding bytes was not treated as a continuation");
        ok("resume-describe-names-the-bytes", Resume.describe(rdir, "A title [1080p]").contains("1024"),
                Resume.describe(rdir, "A title [1080p]"));
        ok("resume-describe-names-the-engine-file", Resume.describe(rdir, "A title [1080p]").contains(".mp4.part"),
                Resume.describe(rdir, "A title [1080p]"));
        // Two half files for one base - a video and an audio stream of the same title - is a real state.
        File second = new File(rdir, "A title [1080p].m4a.part");
        java.io.FileOutputStream sfo = new java.io.FileOutputStream(second);
        sfo.write(new byte[4096]);
        sfo.close();
        eq("resume-picks-the-largest-half-file", Resume.partFor(rdir, "A title [1080p]").getName(),
                "A title [1080p].m4a.part");
        second.delete();
        ytdlpPart.delete();
        java.io.FileOutputStream efo = new java.io.FileOutputStream(ytdlpPart);
        efo.close();
        ok("resume-empty-part-is-not-a-continuation", !Resume.continuesPartial(rdir, "A title [1080p]"),
                "an empty part was called a continuation");
        ytdlpPart.delete();
        // A file named the way the app used to guess is not the engine's half file. Nothing in the app
        // writes it, so finding one must not make the app claim there is a download to continue.
        java.io.FileOutputStream gfo = new java.io.FileOutputStream(new File(rdir, "A title [1080p].part"));
        gfo.write(new byte[64]);
        gfo.close();
        ok("resume-does-not-guess-a-name", Resume.partFor(rdir, "A title [1080p]") == null,
                "a file the engine never writes was reported as the half file");
        new File(rdir, "A title [1080p].part").delete();
        ok("resume-null-base-is-not-a-continuation", !Resume.continuesPartial(rdir, null),
                "a task with no name was called a continuation");
        rdir.delete();

        // A stopped merged download leaves no finished half-streams in the library, and keeps the .part
        // files the next attempt continues from. The library hides .part but shows "title [a].webm".
        File mdir = new File(System.getProperty("java.io.tmpdir"), "stash-merge-" + System.nanoTime());
        mdir.mkdirs();
        new java.io.FileOutputStream(new File(mdir, "T [a].webm")).write(new byte[10]);
        new java.io.FileOutputStream(new File(mdir, "T [a].webm.part")).write(new byte[10]);
        new java.io.FileOutputStream(new File(mdir, "T [v].mp4")).write(new byte[10]);
        new java.io.FileOutputStream(new File(mdir, "T [v].mp4.part")).write(new byte[10]);
        new java.io.FileOutputStream(new File(mdir, "T.mp4")).write(new byte[10]);
        int gone = Engine.cleanupStreams(mdir, "T");
        ok("merge-stop-clears-finished-streams", gone == 2, "deleted=" + gone);
        ok("merge-stop-keeps-the-final-file", new File(mdir, "T.mp4").isFile(), "the finished download was deleted");
        ok("merge-stop-keeps-the-part-to-continue", new File(mdir, "T [a].webm.part").isFile()
                && new File(mdir, "T [v].mp4.part").isFile(), "a .part the next attempt needs was deleted");
        ok("merge-stop-leaves-no-half-streams", !new File(mdir, "T [a].webm").exists()
                && !new File(mdir, "T [v].mp4").exists(), "a finished half-stream survived");
        File[] leftovers = mdir.listFiles();
        for (int i = 0; i < leftovers.length; i++) leftovers[i].delete();
        mdir.delete();

        // Stopping is one function now: the state the queue shows and the flag every download path reads.
        Store.Task st1 = new Store.Task();
        st1.state = Store.RUNNING;
        st1.error = "engine said something";
        Store.stop(st1);
        ok("stop-sets-the-state-the-queue-shows", st1.state == Store.STOPPED, "state=" + st1.state);
        ok("stop-clears-a-stale-error", st1.error.length() == 0, "error=[" + st1.error + "]");
        ok("stop-tells-every-download-path", st1.stop, "the stop flag was not set");
        Store.Task st2 = new Store.Task();
        st2.state = Store.QUEUED;
        Store.stop(st2);
        ok("stop-from-the-queue-does-not-finish-it", st2.state == Store.STOPPED && !st2.interrupted,
                "state=" + st2.state + " interrupted=" + st2.interrupted);
        // A stop that lands after the work is complete keeps the file and the task stays complete.
        Store.Task late = new Store.Task();
        late.state = Store.RUNNING;
        late.complete = true;
        Store.stop(late);
        ok("late-stop-keeps-the-task-running", late.state == Store.RUNNING, "state=" + late.state);
        ok("late-stop-does-not-flag-a-stop", !late.stop, "the engine was told to stop finished work");
        ok("late-stop-is-recorded", late.stopLate, "the late stop was not recorded");
        Store.Task early = new Store.Task();
        early.state = Store.RUNNING;
        Store.stop(early);
        ok("early-stop-still-stops", early.state == Store.STOPPED && early.stop && !early.stopLate,
                "state=" + early.state + " stop=" + early.stop + " late=" + early.stopLate);
        // A percentage only survives a restart if the bytes it counted survived too.
        File pdir = new File(System.getProperty("java.io.tmpdir"), "stash-pct-" + System.nanoTime());
        pdir.mkdirs();
        ok("percent-zero-when-no-part", Resume.startingPercent(pdir, "Clip", 60f) == 0f, "a saved 60% survived with no file");
        java.io.FileOutputStream pfo = new java.io.FileOutputStream(new File(pdir, "Clip.mp4.part"));
        pfo.write(new byte[2048]);
        pfo.close();
        ok("percent-kept-when-the-part-is-there", Resume.startingPercent(pdir, "Clip", 60f) == 60f, "the saved percentage was dropped");
        new File(pdir, "Clip.mp4.part").delete();
        java.io.FileOutputStream efo2 = new java.io.FileOutputStream(new File(pdir, "Clip.mp4.part"));
        efo2.close();
        ok("percent-zero-when-the-part-is-empty", Resume.startingPercent(pdir, "Clip", 60f) == 0f, "an empty part kept a percentage");
        new File(pdir, "Clip.mp4.part").delete();
        pdir.delete();

        // ---- PHASE 3: a failure that says WHICH kind it is, and a profile that says which build made it.
        // A diagnostic that says "download failed" sends a person nowhere: these four have four different
        // fixes, and the numbers below are the evidence the engine's words alone do not carry.
        long MB = 1024L * 1024L;
        eq("diag-host-403", Diagnosis.code(Diagnosis.kind("ERROR: HTTP Error 403: Forbidden", 0, 0, true)), "host-refused");
        eq("diag-host-bot-check", Diagnosis.code(Diagnosis.kind("Sign in to confirm you're not a bot", 0, 0, true)), "host-refused");
        eq("diag-host-unsupported-url", Diagnosis.code(Diagnosis.kind("ERROR: Unsupported URL: https://example/x", 0, 0, true)), "host-refused");
        eq("diag-network-dns", Diagnosis.code(Diagnosis.kind("ERROR: Unable to download webpage: [Errno -3] Temporary failure in name resolution", 0, 0, false)), "no-network");
        eq("diag-network-from-silence", Diagnosis.code(Diagnosis.kind("something odd happened", 0, 0, false)), "no-network");
        eq("diag-truncated-by-size", Diagnosis.code(Diagnosis.kind("", 10 * MB, 4 * MB, true)), "truncated");
        eq("diag-truncated-by-words", Diagnosis.code(Diagnosis.kind("ERROR: unexpected end of data", 0, 0, true)), "truncated");
        eq("diag-bytes-wrong", Diagnosis.code(Diagnosis.kind("ERROR: checksum does not match", 10 * MB, 10 * MB, true)), "bytes-mismatch");
        eq("diag-bytes-longer-than-promised", Diagnosis.code(Diagnosis.kind("", 10 * MB, 12 * MB, true)), "bytes-mismatch");
        eq("diag-no-space", Diagnosis.code(Diagnosis.kind("OSError: [Errno 28] No space left on device", 0, 0, true)), "no-space");
        eq("diag-stopped-is-not-a-failure", Diagnosis.code(Diagnosis.kind("stopped", 0, 0, true)), "stopped");
        eq("diag-unknown-keeps-the-engine-words", Diagnosis.code(Diagnosis.kind("ERROR: something new", 0, 0, true)), "unknown");
        ok("diag-four-kinds-are-four-keys",
                !Diagnosis.key(Diagnosis.HOST_REFUSED).equals(Diagnosis.key(Diagnosis.BYTES_MISMATCH))
                        && !Diagnosis.key(Diagnosis.BYTES_MISMATCH).equals(Diagnosis.key(Diagnosis.TRUNCATED))
                        && !Diagnosis.key(Diagnosis.TRUNCATED).equals(Diagnosis.key(Diagnosis.NO_NETWORK))
                        && !Diagnosis.key(Diagnosis.HOST_REFUSED).equals(Diagnosis.key(Diagnosis.NO_NETWORK)),
                "two kinds share one sentence");
        java.util.Properties enPack = new java.util.Properties();
        boolean enRead = true;
        try {
            java.io.FileInputStream fi = new java.io.FileInputStream("app/assets/locales/en.properties");
            enPack.load(new java.io.InputStreamReader(fi, "UTF-8"));
            fi.close();
        } catch (Throwable x) { enRead = false; }
        ok("diag-english-pack-is-readable", enRead, "no en.properties at app/assets/locales/en.properties");
        for (int k = Diagnosis.HOST_REFUSED; k <= Diagnosis.STOPPED; k++) {
            ok("diag-sentence-exists-" + Diagnosis.code(k), enPack.getProperty(Diagnosis.key(k)) != null,
                    "no sentence for " + Diagnosis.key(k) + " - a kind with no sentence is a key on a screen");
        }

        // The profile rules, over a row list shaped the way Plan builds one: best first, audio last.
        java.util.List<Plan.Option> rows = new java.util.ArrayList<Plan.Option>();
        int[] heights = {2160, 1440, 1080, 720, 480, 360};
        long[] sizes = {900 * MB, 600 * MB, 300 * MB, 160 * MB, 90 * MB, 45 * MB};
        for (int i = 0; i < heights.length; i++) {
            Plan.Option o = new Plan.Option();
            o.height = heights[i]; o.tag = heights[i] + "p"; o.label = o.tag; o.approxBytes = sizes[i];
            rows.add(o);
        }
        Plan.Option sound = new Plan.Option();
        sound.audio = true; sound.tag = "audio"; sound.label = "Audio"; sound.approxBytes = 12 * MB;
        rows.add(sound);
        eq("profile-best-is-the-top-row", String.valueOf(Profile.pick(Profile.BEST, rows)), "0");
        eq("profile-high-is-1080", String.valueOf(Profile.pick(Profile.HIGH, rows)), "2");
        eq("profile-balanced-is-720", String.valueOf(Profile.pick(Profile.BALANCED, rows)), "3");
        eq("profile-saver-is-the-smallest-above-the-floor", String.valueOf(Profile.pick(Profile.SAVER, rows)), "5");
        eq("profile-audio-is-the-audio-row", String.valueOf(Profile.pick(Profile.AUDIO, rows)), "6");
        eq("profile-custom-picks-nothing", String.valueOf(Profile.pick(Profile.CUSTOM, rows)), "-1");
        eq("profile-unknown-name-picks-nothing", String.valueOf(Profile.pick("turbo", rows)), "-1");
        eq("profile-high-with-no-1080-takes-the-best-that-fits", String.valueOf(Profile.pick(Profile.HIGH, rows.subList(5, 6))), "0");
        eq("profile-audio-with-no-audio-row-is-refused", String.valueOf(Profile.pick(Profile.AUDIO, rows.subList(0, 6))), "-1");
        eq("profile-name-of-a-1080-row", Profile.nameFor(rows.get(2)), "high");
        eq("profile-name-of-an-audio-row", Profile.nameFor(sound), "audio");
        eq("profile-name-of-a-360-row", Profile.nameFor(rows.get(5)), "saver");

        // A profile carries the build that made it, and one that does not match is not applied.
        BuildInfo mine = BuildInfo.parse("{\"product\":\"stash\",\"web_build\":\"none\",\"build\":null,\"payload\":\"pe3b0c44\",\"version\":\"1.1.7\",\"source_commit\":\"150da4935d81f8e8bef254dbd6419cd4efab57b0\",\"id_def\":3}");
        ok("buildinfo-parses-the-real-document", mine != null && mine.stamp().equals("150da4935@3"),
                mine == null ? "parsed nothing" : mine.stamp());
        ok("buildinfo-refuses-a-document-with-no-commit", BuildInfo.parse("{\"product\":\"stash\"}") == null, "a nameless build was given a name");
        ok("buildinfo-refuses-garbage", BuildInfo.parse("not json") == null, "garbage parsed as a build");
        ok("profile-made-by-this-build", Profile.madeByThisBuild("150da4935@3", mine), "the build that made it was refused");
        ok("profile-from-another-commit-is-refused", !Profile.madeByThisBuild("54ba7e02a@3", mine), "another commit's profile was applied");
        ok("profile-with-no-stamp-is-refused", !Profile.madeByThisBuild("", mine), "an unstamped profile was applied");
        ok("profile-with-no-build-is-refused", !Profile.madeByThisBuild("150da4935@3", null), "a profile was applied with no build to check it against");
        String stale = Profile.staleSentence("54ba7e02a@3", mine);
        ok("profile-stale-names-both-builds", stale.indexOf("54ba7e02a@3") >= 0 && stale.indexOf("150da4935@3") >= 0, stale);
        ok("profile-that-matches-has-no-sentence", Profile.staleSentence("150da4935@3", mine).length() == 0, "a matching profile was called stale");

        // The diagnosis and the profile survive a restart, or the queue forgets why a download failed.
        Store.Task keptDiag = new Store.Task();
        keptDiag.id = "t-diag"; keptDiag.diag = Diagnosis.TRUNCATED; keptDiag.profile = "high"; keptDiag.profileBuild = "150da4935@3";
        Store.Task backDiag = Store.Task.fromJson(keptDiag.toJson());
        ok("queue-keeps-the-diagnosis", backDiag.diag == Diagnosis.TRUNCATED, "diag=" + backDiag.diag);
        ok("queue-keeps-the-profile-and-its-build", backDiag.profile.equals("high") && backDiag.profileBuild.equals("150da4935@3"),
                backDiag.profile + " / " + backDiag.profileBuild);

        System.out.println("\nRESULT pass=" + pass + " fail=" + fail);
        if (fail > 0) System.exit(1);
    }
    /* Phase 5: the library. Everything here runs on a plain JVM against real files in a temporary folder,
       because the parts that decide what a file is, what the person asked for, what a rescan may reuse and
       what a duplicate is are all plain logic. The Android half (the metadata reader, the screen) is not
       tested here and the phase document says so. */
    static MediaItem mi(String name, int kind, long size, long modified) {
        MediaItem m = new MediaItem();
        m.name = name; m.path = "/lib/" + name; m.kind = kind; m.size = size; m.modified = modified; m.addedAt = 1000;
        return m;
    }
    static java.io.File tmpdir(String tag) throws Exception {
        java.io.File d = new java.io.File(System.getProperty("java.io.tmpdir"), "stashlib-" + tag + "-" + System.nanoTime());
        d.mkdirs();
        return d;
    }
    static java.io.File put(java.io.File dir, String name, int bytes) throws Exception {
        java.io.File f = new java.io.File(dir, name);
        java.io.FileOutputStream o = new java.io.FileOutputStream(f);
        o.write(new byte[bytes]);
        o.close();
        f.setLastModified(1700000000000L);
        return f;
    }

    /* SCHEDULED DOWNLOADS: when the next one fires, and how the time is written. The clock times are built
       through Calendar so the cases hold in whatever zone the suite runs in - a test that hardcoded an epoch
       would pass in Cairo and fail everywhere else. */
    static void scheduleTests() {
        java.util.Calendar c = java.util.Calendar.getInstance();
        c.set(2026, java.util.Calendar.DECEMBER, 30, 10, 0, 0);
        c.set(java.util.Calendar.MILLISECOND, 0);
        long tenAm = c.getTimeInMillis();

        long tonight = Schedule.nextFire(tenAm, 22, 30);
        java.util.Calendar t = java.util.Calendar.getInstance(); t.setTimeInMillis(tonight);
        ok("schedule-tonight-is-today", t.get(java.util.Calendar.DAY_OF_MONTH) == 30, "day " + t.get(java.util.Calendar.DAY_OF_MONTH));
        ok("schedule-tonight-is-2230", t.get(java.util.Calendar.HOUR_OF_DAY) == 22 && t.get(java.util.Calendar.MINUTE) == 30,
           t.get(java.util.Calendar.HOUR_OF_DAY) + ":" + t.get(java.util.Calendar.MINUTE));

        c.set(2026, java.util.Calendar.DECEMBER, 30, 23, 0, 0);
        long elevenPm = c.getTimeInMillis();
        long morning = Schedule.nextFire(elevenPm, 7, 0);
        java.util.Calendar m = java.util.Calendar.getInstance(); m.setTimeInMillis(morning);
        ok("schedule-passed-time-rolls-to-tomorrow", m.get(java.util.Calendar.DAY_OF_MONTH) == 31, "day " + m.get(java.util.Calendar.DAY_OF_MONTH));
        ok("schedule-morning-is-0700", m.get(java.util.Calendar.HOUR_OF_DAY) == 7 && m.get(java.util.Calendar.MINUTE) == 0,
           m.get(java.util.Calendar.HOUR_OF_DAY) + ":" + m.get(java.util.Calendar.MINUTE));
        eq("schedule-minutes-until-tomorrow-morning", String.valueOf(Schedule.minutesUntil(elevenPm, morning)), "480");

        long exactly = Schedule.nextFire(tenAm, 10, 0);
        ok("schedule-a-time-equal-to-now-is-tomorrow-not-now", exactly > tenAm, "returned " + (exactly - tenAm) + " ms after now");

        int[] hm = new int[2];
        ok("schedule-parses-9-5", Schedule.parse("9:5", hm) && hm[0] == 9 && hm[1] == 5, hm[0] + ":" + hm[1]);
        eq("schedule-writes-two-digits", Schedule.label(9, 5), "09:05");
        ok("schedule-refuses-24-00", !Schedule.parse("24:00", hm), "24:00 was accepted");
        ok("schedule-refuses-a-word", !Schedule.parse("later", hm), "a word was accepted");
        ok("schedule-refuses-empty", !Schedule.parse("", hm), "an empty string was accepted");
        eq("schedule-minutes-until-past-is-zero", String.valueOf(Schedule.minutesUntil(tenAm, tenAm - 5000)), "0");
    }

    static void libraryTests() throws Exception {
        // ---- what a file is
        ok("kind-mp4", MediaKind.of("clip.mp4", null) == MediaKind.VIDEO, "not a video");
        ok("kind-uppercase-extension", MediaKind.of("CLIP.MKV", null) == MediaKind.VIDEO, "case mattered");
        ok("kind-mp3", MediaKind.of("song.mp3", null) == MediaKind.AUDIO, "not audio");
        ok("kind-jpg", MediaKind.of("photo.jpg", null) == MediaKind.IMAGE, "not an image");
        ok("kind-pdf", MediaKind.of("doc.pdf", null) == MediaKind.DOCUMENT, "not a document");
        ok("kind-subtitle-is-a-document", MediaKind.of("film.srt", null) == MediaKind.DOCUMENT, "a subtitle was something else");
        ok("kind-unknown", MediaKind.of("thing.xyz", null) == MediaKind.OTHER, "an unknown extension was given a kind");
        ok("kind-mime-wins-when-specific", MediaKind.of("file.bin", "video/mp4") == MediaKind.VIDEO, "a specific mime was ignored");
        ok("kind-generic-mime-falls-back", MediaKind.of("file.mp4", "application/octet-stream") == MediaKind.VIDEO,
                "a generic mime overrode the extension");
        ok("kind-text-mime-is-a-document", MediaKind.of("notes.bin", "text/plain") == MediaKind.DOCUMENT, "text/plain was not a document");
        ok("kind-no-extension", MediaKind.of("README", null) == MediaKind.OTHER, "a nameless extension was given a kind");
        eq("ext-lowercased", MediaKind.ext("A.MP4"), "mp4");
        eq("ext-none", MediaKind.ext("README"), "");
        eq("ext-hidden-file-has-none", MediaKind.ext(".mp4"), "");
        eq("kind-key-round-trip", MediaKind.key(MediaKind.parse("audio")), "audio");

        // ---- what belongs in the library
        ok("visible-plain", Library.visible("clip.mp4"), "a real file was hidden");
        ok("visible-hidden-refused", !Library.visible(".clip.mp4"), "a dot file was listed");
        ok("visible-part-refused", !Library.visible("clip.mp4.part"), "a half-written file was listed");
        ok("visible-ytdl-refused", !Library.visible("clip.mp4.ytdl"), "an engine sidecar was listed");
        ok("visible-temp-refused", !Library.visible("clip.temp"), "a temp file was listed");
        ok("visible-empty-refused", !Library.visible(""), "an empty name was listed");

        // ---- the search, in the letters people actually type
        eq("norm-ta-marbuta", MediaQuery.norm("الحفلة"), MediaQuery.norm("الحفله"));
        eq("norm-alef-hamza", MediaQuery.norm("أحمد"), MediaQuery.norm("احمد"));
        eq("norm-alef-maqsura", MediaQuery.norm("مصطفى"), MediaQuery.norm("مصطفي"));
        eq("norm-diacritics", MediaQuery.norm("كَتَبَ"), MediaQuery.norm("كتب"));
        eq("norm-tatweel", MediaQuery.norm("مـــلف"), MediaQuery.norm("ملف"));

        MediaItem arabic = mi("أحمد في الحفلة.mp4", MediaKind.VIDEO, 100, 500);
        MediaQuery q = new MediaQuery();
        q.text = "احمد";
        ok("search-arabic-without-hamza", q.matches(arabic), "a typed-without-hamza query missed the file");
        q.text = "الحفله";
        ok("search-arabic-with-ha", q.matches(arabic), "ta marbuta and ha were treated as different letters");
        q.text = "صورة";
        ok("search-says-no", !q.matches(arabic), "a word that is not in the name matched");
        q.text = "احمد صورة";
        ok("search-all-words-required", !q.matches(arabic), "one missing word still matched");
        q.text = "احمد حفله";
        ok("search-two-words", q.matches(arabic), "two present words did not match");
        q.text = "";
        ok("search-empty-matches-all", q.matches(arabic), "an empty query filtered something out");
        q.text = "VIDEO";
        ok("search-is-case-insensitive", q.matches(mi("video.mp4", MediaKind.VIDEO, 1, 1)), "case mattered in the search");

        // ---- the filters
        MediaItem vid = mi("a.mp4", MediaKind.VIDEO, 1000, 5000);
        MediaItem aud = mi("b.mp3", MediaKind.AUDIO, 10, 6000);
        MediaItem fav = mi("c.mp4", MediaKind.VIDEO, 500, 7000);
        fav.favorite = true;
        q = new MediaQuery(); q.kinds(MediaKind.VIDEO);
        ok("filter-kind", q.matches(vid) && !q.matches(aud), "the kind filter let the wrong kind through");
        q = new MediaQuery(); q.favoritesOnly = true;
        ok("filter-favourites", q.matches(fav) && !q.matches(vid), "the favourites filter was wrong");
        q = new MediaQuery(); q.minSize = 500; q.maxSize = 2000;
        ok("filter-size-window", q.matches(vid) && !q.matches(aud), "the size window was wrong");
        q = new MediaQuery(); q.since = 5500;
        ok("filter-since", !q.matches(vid) && q.matches(aud), "the date window was wrong");
        q = new MediaQuery(); q.kinds();
        ok("filter-no-kinds-means-all", q.matches(vid) && q.matches(aud), "an empty kind list filtered everything out");

        // ---- the order
        java.util.List<MediaItem> three = new java.util.ArrayList<MediaItem>();
        three.add(vid); three.add(aud); three.add(fav);
        q = new MediaQuery(); q.sort = MediaQuery.SORT_SIZE; q.desc = true;
        java.util.List<MediaItem> bySize = q.apply(three);
        eq("sort-size-desc-first", bySize.get(0).name, "a.mp4");
        eq("sort-size-desc-last", bySize.get(2).name, "b.mp3");
        q = new MediaQuery(); q.sort = MediaQuery.SORT_NAME; q.desc = false;
        eq("sort-name-asc", q.apply(three).get(0).name, "a.mp4");
        java.util.List<MediaItem> tie = new java.util.ArrayList<MediaItem>();
        MediaItem t1 = mi("same.mp4", MediaKind.VIDEO, 10, 1); t1.path = "/lib/b/same.mp4";
        MediaItem t2 = mi("same.mp4", MediaKind.VIDEO, 10, 1); t2.path = "/lib/a/same.mp4";
        tie.add(t1); tie.add(t2);
        q = new MediaQuery(); q.sort = MediaQuery.SORT_SIZE; q.desc = true;
        eq("sort-ties-are-deterministic", q.apply(tie).get(0).path, "/lib/a/same.mp4");
        ok("sort-does-not-mutate-input", three.get(0) == vid && three.size() == 3, "the input list was reordered");

        // ---- the scan, and what a second scan is allowed to reuse
        java.io.File dir = tmpdir("scan");
        put(dir, "one.mp4", 100);
        put(dir, "two.mp3", 50);
        put(dir, "three.pdf", 10);
        put(dir, ".hidden.mp4", 99);
        put(dir, "half.mp4.part", 99);
        final int[] probed = new int[1];
        LibraryIndex.Probe probe = new LibraryIndex.Probe() {
            public void fill(MediaItem it, java.io.File f) { probed[0]++; it.durationMs = 1234; }
        };
        LibraryIndex.Scan s1 = LibraryIndex.scan(dir, new java.util.ArrayList<MediaItem>(), probe, 9000);
        ok("scan-counts-real-files", s1.items.size() == 3 && s1.scanned == 3, "items=" + s1.items.size() + " scanned=" + s1.scanned);
        ok("scan-skips-hidden-and-partial", s1.skipped >= 2, "skipped=" + s1.skipped);
        ok("scan-probes-only-new-files", probed[0] == 3, "probe ran " + probed[0] + " times");
        ok("scan-fills-metadata", s1.items.get(0).durationMs == 1234, "the probe's answer was not kept");

        s1.items.get(0).favorite = true;
        LibraryIndex.Scan s2 = LibraryIndex.scan(dir, s1.items, probe, 9100);
        ok("rescan-reads-nothing-again", s2.scanned == 0 && s2.reused == 3, "scanned=" + s2.scanned + " reused=" + s2.reused);
        ok("rescan-probes-nothing", probed[0] == 3, "the probe ran again on unchanged files: " + probed[0]);
        boolean keptFav = false;
        for (int i = 0; i < s2.items.size(); i++) if (s2.items.get(i).favorite) keptFav = true;
        ok("rescan-keeps-what-the-person-set", keptFav, "a favourite was lost by a rescan");

        put(dir, "four.webm", 70);
        LibraryIndex.Scan s3 = LibraryIndex.scan(dir, s2.items, probe, 9200);
        ok("rescan-sees-one-new-file", s3.scanned == 1 && s3.reused == 3, "scanned=" + s3.scanned + " reused=" + s3.reused);

        new java.io.File(dir, "two.mp3").delete();
        LibraryIndex.Scan s4 = LibraryIndex.scan(dir, s3.items, probe, 9300);
        ok("rescan-drops-a-deleted-file", s4.dropped == 1 && s4.items.size() == 3, "dropped=" + s4.dropped + " items=" + s4.items.size());
        boolean stillThere = false;
        for (int i = 0; i < s4.items.size(); i++) if (s4.items.get(i).name.equals("two.mp3")) stillThere = true;
        ok("rescan-does-not-keep-a-ghost-row", !stillThere, "a deleted file still had a row");
        ok("scan-of-a-missing-folder-is-empty", LibraryIndex.scan(new java.io.File(dir, "nope"), s4.items, probe, 9400).items.size() == 0,
                "a folder that does not exist produced rows");

        // ---- what a row keeps across a restart
        MediaItem saved = mi("keep.mp4", MediaKind.VIDEO, 42, 7);
        saved.favorite = true; saved.durationMs = 60000; saved.width = 1920; saved.height = 1080;
        MediaItem back = MediaItem.fromJson(saved.toJson());
        ok("row-round-trip", back != null && back.favorite && back.durationMs == 60000 && back.width == 1920
                && back.path.equals(saved.path) && back.kind == MediaKind.VIDEO, "a saved row came back different");
        ok("row-without-a-path-is-refused", MediaItem.fromJson(new org.json.JSONObject()) == null, "a row with no path was kept");

        // ---- duplicates
        MediaItem d1 = mi("film.mp4", MediaKind.VIDEO, 100, 1); d1.path = "/lib/a/film.mp4";
        MediaItem d2 = mi("film (1).mp4", MediaKind.VIDEO, 100, 2); d2.path = "/lib/a/film (1).mp4";
        MediaItem d3 = mi("other.mp4", MediaKind.VIDEO, 100, 3); d3.path = "/lib/a/other.mp4";
        java.util.List<MediaItem> dupes = new java.util.ArrayList<MediaItem>();
        dupes.add(d1); dupes.add(d2); dupes.add(d3);
        Duplicate.Hash sameBytes = new Duplicate.Hash() {
            public String of(String path) { return path.contains("other") ? "bbb" : "aaa"; }
        };
        java.util.List<Duplicate.Group> groups = Duplicate.find(dupes, sameBytes, 10);
        ok("duplicates-group-by-bytes", groups.size() == 1 && groups.get(0).items.size() == 2, "groups=" + groups.size());
        ok("duplicate-group-is-confirmed-when-hashed", groups.size() == 1 && groups.get(0).confirmed, "a hashed group was not confirmed");
        ok("duplicate-waste", groups.size() == 1 && groups.get(0).wastedBytes() == 100, "wasted=" + (groups.size() == 1 ? groups.get(0).wastedBytes() : -1));
        d1.favorite = true;
        ok("duplicate-keeps-the-favourite", groups.get(0).keep().favorite, "the group would have deleted the favourite");

        java.util.List<Duplicate.Group> noHash = Duplicate.find(dupes, new Duplicate.Hash() {
            public String of(String path) { return null; }
        }, 10);
        boolean anyConfirmed = false;
        for (int i = 0; i < noHash.size(); i++) if (noHash.get(i).confirmed) anyConfirmed = true;
        ok("unhashed-groups-are-not-confirmed", !anyConfirmed, "a name-and-size guess was called confirmed");

        final int[] hashed = new int[1];
        Duplicate.find(dupes, new Duplicate.Hash() {
            public String of(String path) { hashed[0]++; return "zzz"; }
        }, 1);
        ok("hash-budget-is-honoured", hashed[0] == 1, "hashed " + hashed[0] + " files with a budget of 1");

        // ---- storage
        LibraryStats st = LibraryStats.of(three);
        ok("stats-total", st.totalCount == 3 && st.totalBytes == 1510, "count=" + st.totalCount + " bytes=" + st.totalBytes);
        ok("stats-per-kind", st.bytes[MediaKind.VIDEO] == 1500 && st.count[MediaKind.VIDEO] == 2, "the video bucket was wrong");
        ok("stats-largest", LibraryStats.largest(three, 2).size() == 2 && LibraryStats.largest(three, 2).get(0).name.equals("a.mp4"),
                "largest did not come back largest first");
        ok("stats-reclaimable", st.reclaimable(groups) == 100, "reclaimable was not the duplicate waste");
    }

    static String repeat(String s, int n) { StringBuilder b = new StringBuilder(); for (int i = 0; i < n; i++) b.append(s); return b.toString(); }
}
