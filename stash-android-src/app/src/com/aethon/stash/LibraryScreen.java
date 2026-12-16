package com.aethon.stash;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.util.List;

public class LibraryScreen {
    private final MainActivity a;
    private int sort = Library.BY_DATE;

    public LibraryScreen(MainActivity a) { this.a = a; }

    public static String mime(File f) {
        if (Library.isVideo(f)) return "video/*";
        if (Library.isAudio(f)) return "audio/*";
        if (Library.isImage(f)) return "image/*";
        return "*/*";
    }

    public View build() {
        ScrollView sv = new ScrollView(a);
        LinearLayout c = UI.col(a);
        int p = UI.dp(16);
        c.setPadding(p, UI.dp(10), p, UI.dp(16));
        sv.addView(c);

        c.addView(UI.text(a, L10n.t("lib.title"), 24, Theme.text(), true));
        File root = Library.root(a);
        c.addView(UI.spacer(a, 4));
        TextView path = UI.text(a, root.getAbsolutePath(), 11, Theme.dim(), false);
        path.setMaxLines(2);
        c.addView(path);
        c.addView(UI.spacer(a, 12));

        List<File> files = Library.files(root, sort, false);
        long total = 0;
        for (int i = 0; i < files.size(); i++) if (files.get(i).isFile()) total += files.get(i).length();
        c.addView(UI.text(a, L10n.t("lib.count", files.size(), Fmt.bytes(total)), 12, Theme.dim(), false));
        c.addView(UI.spacer(a, 12));

        LinearLayout chips = UI.row(a);
        String[] keys = {"lib.sort_date", "lib.sort_name", "lib.sort_size", "lib.sort_type"};
        for (int i = 0; i < keys.length; i++) {
            final int idx = i;
            TextView chip = UI.chip(a, L10n.t(keys[i]), sort == i);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.setMarginEnd(UI.dp(8));
            chip.setLayoutParams(lp);
            chip.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { sort = idx; a.show(2); }
            });
            chips.addView(chip);
        }
        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(a);
        hs.setHorizontalScrollBarEnabled(false);
        hs.addView(chips);
        c.addView(hs);
        c.addView(UI.spacer(a, 12));

        if (files.size() == 0) {
            c.addView(UI.emptyState(a, R.drawable.ic_folder, L10n.t("empty.lib.title"),
                    L10n.t("empty.lib.line"), L10n.t("home.paste"), Library.displayPath(a), new Runnable() {
                        public void run() { a.pasteAndGoHome(); }
                    }));
            return sv;
        }
        for (int i = 0; i < files.size() && i < 400; i++) {
            final File f = files.get(i);
            LinearLayout row = UI.row(a);
            row.setBackground(Theme.glass(16, 0.8f));
            row.setPadding(UI.dp(12), UI.dp(11), UI.dp(12), UI.dp(11));
            LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rp.bottomMargin = UI.dp(8);
            row.setLayoutParams(rp);
            int ic = f.isDirectory() ? R.drawable.ic_folder : (Library.isVideo(f) ? R.drawable.ic_video : (Library.isAudio(f) ? R.drawable.ic_music : R.drawable.ic_folder));
            row.addView(UI.icon(a, ic, Theme.accent(), 20));
            row.addView(UI.hspacer(a, 10));
            LinearLayout col = UI.col(a);
            TextView nm = UI.text(a, f.getName(), 13, Theme.text(), false);
            nm.setMaxLines(2);
            col.addView(nm);
            String meta = f.isDirectory() ? L10n.t("lib.folder") : (Fmt.bytes(f.length()) + " · " + Fmt.date(f.lastModified()));
            col.addView(UI.text(a, meta, 11, Theme.dim(), false));
            row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            row.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { open(f); }
            });
            row.setOnLongClickListener(new View.OnLongClickListener() {
                public boolean onLongClick(View v) { actions(f); return true; }
            });
            c.addView(row);
        }
        return sv;
    }

    private void open(File f) {
        if (f.isDirectory()) return;
        if (Library.isVideo(f) || Library.isAudio(f)) { MainActivity.startPlayer(a, f); return; }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            Uri u = FileProviderLite.uriFor(f);
            i.setDataAndType(u, mime(f));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            a.startActivity(i);
        } catch (Exception e) { a.toast(L10n.t("err_generic")); }
    }

    private void actions(final File f) {
        String[] items = {L10n.t("lib.open"), L10n.t("lib.share"), L10n.t("lib.rename"), L10n.t("lib.delete")};
        new AlertDialog.Builder(a)
                .setTitle(f.getName())
                .setItems(items, new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int which) {
                        if (which == 0) open(f);
                        else if (which == 1) share(f);
                        else if (which == 2) rename(f);
                        else confirmDelete(f);
                    }
                }).show();
    }

    private void share(File f) {
        try {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType(mime(f));
            i.putExtra(Intent.EXTRA_STREAM, FileProviderLite.uriFor(f));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            a.startActivity(Intent.createChooser(i, L10n.t("lib.share")));
        } catch (Exception e) { a.toast(L10n.t("err_generic")); }
    }

    private void rename(final File f) {
        final EditText in = new EditText(a);
        in.setText(f.getName());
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
                        if (f.renameTo(dst)) a.show(2);
                        else a.toast(L10n.t("err_generic"));
                    }
                })
                .setNegativeButton(L10n.t("sheet.cancel"), null)
                .show();
    }

    private void confirmDelete(final File f) {
        new AlertDialog.Builder(a)
                .setMessage(L10n.t("lib.delete") + " " + f.getName() + "?")
                .setPositiveButton(L10n.t("lib.delete"), new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int w) {
                        // The button says Delete over one item and one file is what goes. A folder is
                        // refused and says so: "Deleted" over a folder that is still there is the app
                        // claiming something it did not do.
                        if (Library.delete(f)) {
                            a.toast(L10n.t("toast_deleted"));
                            a.show(2);
                        } else {
                            a.toast(L10n.t("err_generic"));
                        }
                    }
                })
                .setNegativeButton(L10n.t("sheet.cancel"), null)
                .show();
    }
}
