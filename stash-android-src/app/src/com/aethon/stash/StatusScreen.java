package com.aethon.stash;

import android.Manifest;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Environment;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.util.List;

public class StatusScreen {
    private final MainActivity a;

    public StatusScreen(MainActivity a) { this.a = a; }

    static boolean granted(MainActivity a) {
        if (Build.VERSION.SDK_INT >= 30) {
            return Environment.isExternalStorageManager();
        }
        return a.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    public View build() {
        ScrollView sv = new ScrollView(a);
        LinearLayout c = UI.col(a);
        int p = UI.dp(16);
        c.setPadding(p, UI.dp(10), p, UI.dp(16));
        sv.addView(c);
        c.addView(UI.text(a, L10n.t("st.title"), 24, Theme.text(), true));
        c.addView(UI.spacer(a, 12));

        if (!granted(a)) {
            LinearLayout card = UI.card(a);
            card.addView(UI.text(a, L10n.t("st.no_access"), 15, Theme.text(), true));
            card.addView(UI.spacer(a, 6));
            card.addView(UI.text(a, L10n.t("st.no_access_sub"), 12, Theme.dim(), false));
            card.addView(UI.spacer(a, 12));
            TextView b = UI.button(a, L10n.t("st.allow"), true);
            b.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { SettingsScreen.requestAllFiles(a); }
            });
            card.addView(b);
            c.addView(card);
            return sv;
        }

        final List<File> items = StatusScanner.items();
        if (items.size() == 0) {
            c.addView(UI.emptyState(a, R.drawable.ic_status, L10n.t("empty.status.title"),
                    L10n.t("empty.status.line"), L10n.t("action.open_whatsapp"), new Runnable() {
                        public void run() { a.openWhatsApp(); }
                    }));
            return sv;
        }
        LinearLayout head = UI.row(a);
        head.addView(UI.text(a, L10n.t("lib.count", items.size(), Fmt.bytes(0)), 12, Theme.dim(), false),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView all = UI.button(a, L10n.t("st.save_all"), false);
        all.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { saveAll(items); }
        });
        head.addView(all);
        c.addView(head);
        c.addView(UI.spacer(a, 12));

        LinearLayout row = null;
        int per = 3;
        for (int i = 0; i < items.size() && i < 60; i++) {
            if (i % per == 0) {
                row = UI.row(a);
                row.setPadding(0, 0, 0, UI.dp(8));
                c.addView(row);
            }
            final File f = items.get(i);
            FrameLayout tile = new FrameLayout(a);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, UI.dp(120), 1f);
            lp.setMarginEnd(UI.dp(8));
            tile.setLayoutParams(lp);
            tile.setBackground(Theme.glass(16, 0.9f));
            if (Library.isImage(f)) {
                ImageView iv = new ImageView(a);
                iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                iv.setImageBitmap(thumb(f));
                tile.addView(iv, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            } else {
                ImageView iv = UI.icon(a, R.drawable.ic_play, Theme.accent(), 28);
                FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(UI.dp(28), UI.dp(28));
                ilp.gravity = Gravity.CENTER;
                tile.addView(iv, ilp);
            }
            ImageView save = UI.icon(a, R.drawable.ic_download, Theme.onBackdrop(), 16);
            save.setBackground(Theme.solid(Theme.chipScrim(), 12));
            save.setPadding(UI.dp(6), UI.dp(6), UI.dp(6), UI.dp(6));
            FrameLayout.LayoutParams slp = new FrameLayout.LayoutParams(UI.dp(28), UI.dp(28));
            slp.gravity = Gravity.BOTTOM | Gravity.END;
            slp.setMargins(0, 0, UI.dp(6), UI.dp(6));
            tile.addView(save, slp);
            tile.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { save(f); }
            });
            row.addView(tile);
        }
        return sv;
    }

    static Bitmap thumb(File f) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            int scale = 1;
            while (o.outWidth / scale > 400) scale *= 2;
            BitmapFactory.Options o2 = new BitmapFactory.Options();
            o2.inSampleSize = scale;
            return BitmapFactory.decodeFile(f.getAbsolutePath(), o2);
        } catch (Throwable t) { return null; }
    }

    private void save(File f) {
        try {
            StatusScanner.save(a, f);
            a.toast(L10n.t("toast_saved"));
        } catch (Exception e) {
            a.toast(L10n.t("err_generic"));
        }
    }

    private void saveAll(List<File> items) {
        int n = 0;
        for (int i = 0; i < items.size(); i++) {
            try { StatusScanner.save(a, items.get(i)); n++; } catch (Exception e) { Diag.w("a status file could not be saved: " + items.get(i).getName(), e); }
        }
        a.toast(L10n.t("st.saved", n));
    }
}
