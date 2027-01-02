package com.aethon.stash;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * The library, reading the index instead of the folder.
 *
 * Until this patch the screen listed one directory with File.listFiles() and sorted it four ways, so a
 * favourite could not be set, a name could not be searched in the letters people type, and nothing the index
 * knew - duration, kind, where a file came from, when it was opened - ever reached a person. The controls on
 * this screen now go through {@link LibraryView}, which turns them into a {@link MediaQuery}, and the rows are
 * {@link MediaItem}s out of {@link LibraryIndex}, so what the tests prove is what the screen does.
 *
 * Three decisions worth naming:
 * - The rows are repainted, not rebuilt, when the search text or a chip changes, so the keyboard stays up and
 *   the cursor stays where the person left it.
 * - Every write goes back through the index: a favourite, a played time, a rename and a delete all end in a
 *   rescan or a save, because a screen that is right until the app restarts is a screen that lies.
 * - Delete asks {@link LibraryView#mayDelete} first. The phase page says nothing the library did not index may
 *   be removed through it, and this is where that is enforced rather than promised.
 */
public class LibraryScreen {
    private final MainActivity a;
    private final LibraryView view = new LibraryView();

    /** The index's rows, refreshed when the screen is built and after anything that changes them. */
    private List<MediaItem> items = new ArrayList<MediaItem>();
    private LinearLayout rowsHost;
    private LinearLayout kindChips;
    private LinearLayout sortChips;
    private TextView countLine;
    private TextView storageLine;
    private TextView largestLine;

    public LibraryScreen(MainActivity a) { this.a = a; }

    public static String mime(File f) {
        if (Library.isVideo(f)) return "video/*";
        if (Library.isAudio(f)) return "audio/*";
        if (Library.isImage(f)) return "image/*";
        return "*/*";
    }

    /** The folders the library reads. Deleting is allowed only inside one of them. */
    private List<String> roots() {
        List<String> out = new ArrayList<String>();
        File r = Library.root(a);
        if (r != null) out.add(r.getAbsolutePath());
        return out;
    }

    private void reload() {
        try { items = LibraryIndex.refresh(a, new MediaProbe()); }
        catch (Throwable t) {
            Diag.w("the library index could not be refreshed; the screen shows what it had", t);
            items = LibraryIndex.load(a);
        }
    }

    private void saveIndex() {
        try { LibraryIndex.save(a, items); }
        catch (Throwable t) { Diag.w("the library record could not be saved", t); }
    }

    public View build() {
        reload();
        ScrollView sv = new ScrollView(a);
        LinearLayout c = UI.col(a);
        int p = UI.dp(16);
        c.setPadding(p, UI.dp(10), p, UI.dp(16));
        sv.addView(c);

        c.addView(UI.text(a, L10n.t("lib.title"), 24, Theme.text(), true));
        c.addView(UI.spacer(a, 8));

        // THE REASON THE LIBRARY CAN BE EMPTY. A folder this app may not read produces the same screen as a
        // folder with nothing in it, so the difference is said here, with the one control that can change it.
        int access = Access.GRANTED;
        try { access = AccessGate.state(a); }
        catch (Throwable t) { Diag.w("the folder access state could not be read for the library screen", t); }
        if (access != Access.GRANTED) {
            View card = AccessGate.card(a, access);
            if (card != null) { c.addView(card); c.addView(UI.spacer(a, 12)); }
        }

        // What the library holds, and what it weighs by kind. Both are the index's own numbers, so an empty
        // line here means an empty library rather than a screen that has not looked yet.
        countLine = UI.text(a, "", 12, Theme.dim(), false);
        c.addView(countLine);
        storageLine = UI.text(a, "", 11, Theme.dim(), false);
        c.addView(storageLine);
        largestLine = UI.text(a, "", 11, Theme.dim(), false);
        c.addView(largestLine);
        if (Access.showsOwnFolderNote(access)) {
            // Which folder this actually is, so an empty list is not read as "my downloads are gone".
            TextView own = UI.text(a, L10n.t("lib.access_own_folder"), 11, Theme.dim(), false);
            own.setMaxLines(2);
            c.addView(own);
        }
        if (items.size() > 0) {
            TextView path = UI.text(a, Library.displayPath(a), 12, Theme.accent(), false);
            path.setSingleLine(true);
            path.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
            path.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { openFolder(Library.root(a)); }
            });
            c.addView(path);
        }
        c.addView(UI.spacer(a, 12));

        // Search. The index matches in the letters people type - ta marbuta against ha, the alef forms, names
        // with the vowel marks still in them - so the field can be a plain field.
        EditText search = new EditText(a);
        search.setHint(L10n.t("lib.search"));
        search.setHintTextColor(Theme.dim());
        search.setTextColor(Theme.text());
        search.setTextSize(14);
        search.setBackgroundColor(Color.TRANSPARENT);
        search.setInputType(InputType.TYPE_CLASS_TEXT);
        search.setSingleLine(true);
        search.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int st, int n, int af) { }
            public void onTextChanged(CharSequence s, int st, int b, int ct) { }
            public void afterTextChanged(Editable e) {
                view.text = e == null ? "" : e.toString();
                paintRows();
            }
        });
        c.addView(search);
        c.addView(UI.spacer(a, 10));

        // Kinds, then favourites, then the order. Chips rather than a sheet, because this is the one screen
        // where changing the filter is how a person looks for something.
        kindChips = UI.row(a);
        android.widget.HorizontalScrollView khs = new android.widget.HorizontalScrollView(a);
        khs.setHorizontalScrollBarEnabled(false);
        khs.addView(kindChips);
        c.addView(khs);
        c.addView(UI.spacer(a, 8));

        sortChips = UI.row(a);
        android.widget.HorizontalScrollView shs = new android.widget.HorizontalScrollView(a);
        shs.setHorizontalScrollBarEnabled(false);
        shs.addView(sortChips);
        c.addView(shs);
        c.addView(UI.spacer(a, 12));

        rowsHost = UI.col(a);
        c.addView(rowsHost);

        paintChips();
        paintRows();
        return sv;
    }

    private void paintChips() {
        kindChips.removeAllViews();
        addChip(kindChips, L10n.t("lib.all"), view.showsKind(-1), new Runnable() {
            public void run() { view.onlyKind(-1); paintChips(); paintRows(); }
        });
        for (int k = 0; k < MediaKind.COUNT; k++) {
            final int kind = k;
            addChip(kindChips, L10n.t(LibraryView.kindKey(k)), view.showsKind(k), new Runnable() {
                public void run() { view.onlyKind(kind); paintChips(); paintRows(); }
            });
        }
        addChip(kindChips, L10n.t("lib.fav"), view.favoritesOnly, new Runnable() {
            public void run() { view.favoritesOnly = !view.favoritesOnly; paintChips(); paintRows(); }
        });
        // The two windows the phase page still called missing. They live behind one chip rather than beside
        // the kinds, because a row of nine chips is a row nobody reads.
        addChip(kindChips, view.hasWindows() ? L10n.t("lib.filters_on") : L10n.t("lib.filters"), view.hasWindows(),
                new Runnable() { public void run() { filters(); } });

        sortChips.removeAllViews();
        for (int i = 0; i < LibraryView.SORTS.length; i++) {
            final int sort = LibraryView.SORTS[i];
            addChip(sortChips, L10n.t(LibraryView.sortKey(sort)), view.sort == sort, new Runnable() {
                public void run() {
                    // Tapping the order already chosen turns it round; tapping another one starts it the way
                    // people read that column - names A to Z, sizes and times largest and newest first.
                    if (view.sort == sort) view.desc = !view.desc;
                    else { view.sort = sort; view.desc = sort != MediaQuery.SORT_NAME; }
                    paintChips(); paintRows();
                }
            });
        }
        addChip(sortChips, view.desc ? "\u2193" : "\u2191", false, new Runnable() {
            public void run() { view.desc = !view.desc; paintChips(); paintRows(); }
        });
    }

    /**
     * The size and date windows, one choice at a time.
     *
     * Presets rather than two sliders: a person looking for "the big ones" or "what came in this week" is
     * choosing between those two questions, and a slider asks them to say a number the app then has to
     * explain. Each item sets one dimension and clears the other, so the list never ends up filtered by a
     * size the person set three taps ago and forgot.
     */
    private void filters() {
        final long now = System.currentTimeMillis();
        String[] items = {
                L10n.t("lib.filters_clear"),
                L10n.t("lib.size_over10"), L10n.t("lib.size_over100"), L10n.t("lib.size_under1"),
                L10n.t("lib.date_today"), L10n.t("lib.date_7"), L10n.t("lib.date_30")
        };
        new AlertDialog.Builder(a)
                .setTitle(L10n.t("lib.filters"))
                .setItems(items, new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int which) {
                        if (which == 0) view.clearWindows();
                        else if (which == 1) view.sizeAtLeast(10 * LibraryView.MB);
                        else if (which == 2) view.sizeAtLeast(100 * LibraryView.MB);
                        else if (which == 3) view.sizeAtMost(LibraryView.MB);
                        else if (which == 4) view.addedWithin(1, now);
                        else if (which == 5) view.addedWithin(7, now);
                        else if (which == 6) view.addedWithin(30, now);
                        paintChips();
                        paintRows();
                    }
                })
                .setNegativeButton(L10n.t("sheet.cancel"), null)
                .show();
    }

    private void addChip(LinearLayout host, String label, boolean on, final Runnable action) {
        TextView chip = UI.chip(a, label, on);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMarginEnd(UI.dp(8));
        chip.setLayoutParams(lp);
        chip.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { action.run(); }
        });
        host.addView(chip);
    }

    /** Repaints the list and the count line. The chrome around them stays where it is. */
    private void paintRows() {
        if (rowsHost == null) return;
        rowsHost.removeAllViews();
        List<MediaItem> shown = view.apply(items);
        LibraryStats stats = LibraryStats.of(items);
        if (items.size() > 0) {
            countLine.setText(L10n.t("lib.count", shown.size(), Fmt.bytes(statsOf(shown))));
        } else {
            countLine.setText("");
        }
        StringBuilder byKind = new StringBuilder();
        List<String[]> rows = LibraryView.storageRows(stats);
        for (int i = 0; i < rows.size(); i++) {
            if (byKind.length() > 0) byKind.append("  ·  ");
            byKind.append(L10n.t(rows.get(i)[0])).append(' ').append(rows.get(i)[1]);
        }
        storageLine.setText(byKind.toString());
        storageLine.setVisibility(byKind.length() > 0 ? View.VISIBLE : View.GONE);
        largestLine.setText(largestText(items));
        largestLine.setVisibility(largestLine.getText().length() > 0 ? View.VISIBLE : View.GONE);

        if (items.size() == 0) {
            rowsHost.addView(UI.emptyState(a, R.drawable.ic_folder, L10n.t("empty.lib.title"),
                    L10n.t("empty.lib.line"), L10n.t("home.paste"), Library.displayPath(a), new Runnable() {
                        public void run() { a.pasteAndGoHome(); }
                    }));
            return;
        }
        if (shown.size() == 0) {
            rowsHost.addView(UI.text(a, L10n.t("lib.nomatch"), 13, Theme.dim(), false));
            return;
        }
        for (int i = 0; i < shown.size() && i < 400; i++) rowsHost.addView(row(shown.get(i)));
    }

    /**
     * The biggest files, which is the half of storage analysis a person acts on. Only when there are at least
     * two: with one file in the library, "the largest file" is the file, and a line saying so is noise.
     */
    private String largestText(List<MediaItem> all) {
        if (all == null || all.size() < 2) return "";
        List<MediaItem> top = LibraryStats.largest(all, 3);
        StringBuilder b = new StringBuilder(L10n.t("lib.largest"));
        for (int i = 0; i < top.size(); i++) {
            b.append(i == 0 ? " " : ", ");
            b.append(top.get(i).name).append(" (").append(Fmt.bytes(top.get(i).size)).append(')');
        }
        return b.toString();
    }

    private static long statsOf(List<MediaItem> list) {
        long n = 0;
        for (int i = 0; i < list.size(); i++) if (list.get(i) != null) n += Math.max(0, list.get(i).size);
        return n;
    }

    private View row(final MediaItem it) {
        LinearLayout row = UI.row(a);
        row.setBackground(Theme.glass(16, 0.8f));
        row.setPadding(UI.dp(12), UI.dp(11), UI.dp(12), UI.dp(11));
        LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rp.bottomMargin = UI.dp(8);
        row.setLayoutParams(rp);

        int ic = it.kind == MediaKind.VIDEO ? R.drawable.ic_video
                : it.kind == MediaKind.AUDIO ? R.drawable.ic_music : R.drawable.ic_folder;
        row.addView(UI.icon(a, ic, Theme.accent(), 20));
        row.addView(UI.hspacer(a, 10));

        LinearLayout col = UI.col(a);
        TextView nm = UI.text(a, it.name, 13, Theme.text(), false);
        nm.setMaxLines(2);
        col.addView(nm);
        // Size, then the one fact that is worth the line: how long it plays when the index knows, the kind
        // when it does not, and the date it arrived after that.
        String meta = Fmt.bytes(it.size);
        if (it.durationMs > 0) meta += " · " + Fmt.duration((int) (it.durationMs / 1000));
        else meta += " · " + L10n.t(LibraryView.kindKey(it.kind));
        if (it.addedAt > 0) meta += " · " + Fmt.date(it.addedAt);
        col.addView(UI.text(a, meta, 11, Theme.dim(), false));
        row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        if (it.favorite) {
            ImageView star = UI.icon(a, R.drawable.ic_star, Theme.accent(), 16);
            row.addView(star);
        }
        row.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { open(it); }
        });
        row.setOnLongClickListener(new View.OnLongClickListener() {
            public boolean onLongClick(View v) { actions(it); return true; }
        });
        return row;
    }

    private File fileOf(MediaItem it) { return new File(it.path); }

    /**
     * Opens the folder the library lives in.
     *
     * A folder is not a file, so there is no one intent that every phone answers. Under a public location
     * the system documents provider can address it directly; anywhere else - the app's own files directory,
     * which is where the default root points - nothing can browse it, so the click falls back to showing the
     * path, which is still the answer to the question the person asked.
     */
    private void openFolder(File dir) {
        if (dir == null) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            String abs = dir.getAbsolutePath();
            String pub = android.os.Environment.getExternalStorageDirectory().getAbsolutePath();
            if (abs.startsWith(pub + "/") && !abs.contains("/Android/")) {
                String rel = abs.substring(pub.length() + 1);
                Uri u = android.provider.DocumentsContract.buildDocumentUri(
                        "com.android.externalstorage.documents", "primary:" + rel);
                i.setDataAndType(u, "vnd.android.document/directory");
            } else {
                i.setDataAndType(FileProviderLite.uriFor(dir), "resource/folder");
            }
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            a.startActivity(i);
        } catch (Exception e) {
            new AlertDialog.Builder(a)
                    .setMessage(L10n.t("lib.no_folder"))
                    .setPositiveButton(a.getString(android.R.string.ok), null)
                    .show();
        }
    }

    private void open(MediaItem it) {
        File f = fileOf(it);
        if (!f.exists() || f.isDirectory()) { a.show(2); return; }
        // Opening is what "recently played" means, so it is recorded before the player takes over, and the
        // record is written now: a crash in the player must not lose the fact that the person opened this.
        if (LibraryView.markPlayed(it, System.currentTimeMillis())) saveIndex();
        if (it.kind == MediaKind.VIDEO || it.kind == MediaKind.AUDIO) { MainActivity.startPlayer(a, f); return; }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            Uri u = FileProviderLite.uriFor(f);
            i.setDataAndType(u, mime(f));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            a.startActivity(i);
        } catch (Exception e) { a.toast(L10n.t("err_generic")); }
    }

    private void actions(final MediaItem it) {
        String[] items = {
                L10n.t("lib.open"), L10n.t("lib.share"),
                it.favorite ? L10n.t("lib.fav_off") : L10n.t("lib.fav_mark"),
                L10n.t("lib.details"), L10n.t("lib.rename"), L10n.t("lib.delete")
        };
        new AlertDialog.Builder(a)
                .setTitle(it.name)
                .setItems(items, new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int which) {
                        if (which == 0) open(it);
                        else if (which == 1) share(it);
                        else if (which == 2) {
                            LibraryView.toggleFavorite(it);
                            saveIndex();
                            paintRows();
                        } else if (which == 3) details(it);
                        else if (which == 4) rename(it);
                        else confirmDelete(it);
                    }
                }).show();
    }

    /** The details sheet: what the index knows about this row, with unknown said as unknown. */
    private void details(MediaItem it) {
        List<String[]> rows = LibraryView.details(it);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < rows.size(); i++) {
            String key = rows.get(i)[0];
            String value = rows.get(i)[1];
            if (value == null || value.length() == 0) value = L10n.t("lib.unknown");
            if (b.length() > 0) b.append('\n');
            b.append(L10n.t(key)).append(": ").append(value);
        }
        new AlertDialog.Builder(a)
                .setTitle(it.name)
                .setMessage(b.toString())
                .setPositiveButton(a.getString(android.R.string.ok), null)
                .show();
    }

    private void share(MediaItem it) {
        File f = fileOf(it);
        try {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType(mime(f));
            i.putExtra(Intent.EXTRA_STREAM, FileProviderLite.uriFor(f));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            a.startActivity(Intent.createChooser(i, L10n.t("lib.share")));
        } catch (Exception e) { a.toast(L10n.t("err_generic")); }
    }

    private void rename(final MediaItem it) {
        final File f = fileOf(it);
        final EditText in = new EditText(a);
        in.setText(it.name);
        in.setSelectAllOnFocus(true);
        in.setInputType(InputType.TYPE_CLASS_TEXT);
        new AlertDialog.Builder(a)
                .setTitle(L10n.t("lib.rename"))
                .setView(in)
                .setPositiveButton(L10n.t("lib.rename"), new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        String name = NameCleaner.clean(in.getText().toString());
                        String ext = Library.ext(f);
                        if (name.length() == 0) return;
                        String target = name.endsWith("." + ext) ? name : name + (ext.length() > 0 ? "." + ext : "");
                        File dst = new File(f.getParentFile(), target);
                        if (f.renameTo(dst)) { reload(); paintRows(); a.show(2); }
                        else a.toast(L10n.t("err_generic"));
                    }
                })
                .setNegativeButton(L10n.t("sheet.cancel"), null)
                .show();
    }

    private void confirmDelete(final MediaItem it) {
        // The guard comes first, before the question: asking "Delete this?" about a file the app is not
        // allowed to delete would be a dialog that can only end in a refusal.
        if (!LibraryView.mayDelete(it, roots())) {
            new AlertDialog.Builder(a)
                    .setMessage(L10n.t("lib.delete_own"))
                    .setPositiveButton(a.getString(android.R.string.ok), null)
                    .show();
            return;
        }
        new AlertDialog.Builder(a)
                .setMessage(L10n.t("lib.delete") + " " + it.name + "?")
                .setPositiveButton(L10n.t("lib.delete"), new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        // One row, one file. A folder is refused and says so: "Deleted" over a folder that is
                        // still there is the app claiming something it did not do.
                        if (Library.delete(fileOf(it))) {
                            a.toast(L10n.t("toast_deleted"));
                            reload();
                            paintRows();
                        } else {
                            a.toast(L10n.t("err_generic"));
                        }
                    }
                })
                .setNegativeButton(L10n.t("sheet.cancel"), null)
                .show();
    }
}
