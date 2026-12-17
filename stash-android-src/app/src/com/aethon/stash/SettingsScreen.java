package com.aethon.stash;

import android.Manifest;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public class SettingsScreen {
    private final MainActivity a;

    public SettingsScreen(MainActivity a) { this.a = a; }

    public static void requestAllFiles(MainActivity a) {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                i.setData(Uri.parse("package:" + a.getPackageName()));
                a.startActivity(i);
                return;
            } catch (Exception e) { }
            try {
                a.startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
                return;
            } catch (Exception e) { }
        }
        if (Build.VERSION.SDK_INT >= 23) {
            a.requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE}, 11);
        }
    }

    public View build() {
        ScrollView sv = new ScrollView(a);
        LinearLayout c = UI.col(a);
        int p = UI.dp(16);
        c.setPadding(p, UI.dp(10), p, UI.dp(24));
        sv.addView(c);
        c.addView(UI.text(a, L10n.t("set.title"), 24, Theme.text(), true));
        c.addView(UI.spacer(a, 14));

        LinearLayout g1 = UI.card(a);
        g1.addView(row(R.drawable.ic_globe, L10n.t("set.language"), L10n.nativeName(L10n.code()), new View.OnClickListener() {
            public void onClick(View v) { languages(); }
        }));
        g1.addView(divider());
        String theme = Prefs.followSystem(a) ? L10n.t("set.theme_system") : (Prefs.dark(a) ? L10n.t("set.theme_dark") : L10n.t("set.theme_light"));
        g1.addView(row(R.drawable.ic_sliders, L10n.t("set.theme"), theme, new View.OnClickListener() {
            public void onClick(View v) { theme(); }
        }));
        g1.addView(divider());
        g1.addView(row(R.drawable.ic_folder, L10n.t("set.folder"), Library.root(a).getName(), new View.OnClickListener() {
            public void onClick(View v) { requestAllFiles(a); }
        }));
        g1.addView(divider());
        g1.addView(row(R.drawable.ic_download, L10n.t("set.parallel"), String.valueOf(Prefs.parallel(a)), new View.OnClickListener() {
            public void onClick(View v) {
                int n = Prefs.parallel(a) + 1;
                if (n > 4) n = 1;
                Prefs.parallel(a, n);
                a.show(4);
            }
        }));
        c.addView(g1);

        c.addView(UI.spacer(a, 14));
        LinearLayout g3 = UI.card(a);
        g3.addView(toggle(R.drawable.ic_status, L10n.t("set.wifi_only"), Prefs.wifiOnly(a), new Runnable() {
            public void run() { Prefs.wifiOnly(a, !Prefs.wifiOnly(a)); }
        }));
        g3.addView(divider());
        g3.addView(toggle(R.drawable.ic_download, L10n.t("set.auto_retry"), Prefs.autoRetry(a), new Runnable() {
            public void run() { Prefs.autoRetry(a, !Prefs.autoRetry(a)); }
        }));
        g3.addView(divider());
        g3.addView(toggle(R.drawable.ic_sliders, L10n.t("set.embed_meta"), Prefs.embedMeta(a), new Runnable() {
            public void run() { Prefs.embedMeta(a, !Prefs.embedMeta(a)); }
        }));
        g3.addView(divider());
        g3.addView(toggle(R.drawable.ic_video, L10n.t("set.embed_thumb"), Prefs.embedThumb(a), new Runnable() {
            public void run() { Prefs.embedThumb(a, !Prefs.embedThumb(a)); }
        }));
        g3.addView(divider());
        g3.addView(toggle(R.drawable.ic_globe, L10n.t("set.subs"), Prefs.subs(a), new Runnable() {
            public void run() { Prefs.subs(a, !Prefs.subs(a)); }
        }));
        c.addView(g3);

        c.addView(UI.spacer(a, 14));
        LinearLayout g2 = UI.card(a);
        g2.addView(row(R.drawable.ic_status, L10n.t("set.engine"), Engine.ready() ? Engine.version() : L10n.t("home.engine_starting"), new View.OnClickListener() {
            public void onClick(View v) { updateEngine(); }
        }));
        g2.addView(divider());
        g2.addView(row(R.drawable.ic_download, L10n.t("set.check_update"), Updater.currentVersionName(a), new View.OnClickListener() {
            public void onClick(View v) { checkUpdate(); }
        }));
        c.addView(g2);

        c.addView(UI.spacer(a, 14));
        LinearLayout about = UI.card(a);
        about.addView(UI.text(a, "STASH", 15, Theme.text(), true));
        about.addView(UI.text(a, L10n.t("set.about"), 12, Theme.dim(), false));
        about.addView(UI.spacer(a, 6));
        // The number of languages a person can actually read, not the number of files that exist.
        about.addView(UI.text(a, L10n.t("set.languages_count", L10n.translatedCount(a)), 11, Theme.dim(), false));
        c.addView(about);
        return sv;
    }

    private View divider() {
        View v = new View(a);
        v.setBackgroundColor(Theme.rowTint());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1);
        lp.topMargin = UI.dp(10);
        lp.bottomMargin = UI.dp(10);
        v.setLayoutParams(lp);
        return v;
    }

    private View row(int icon, String title, String sub, View.OnClickListener click) {
        LinearLayout r = UI.row(a);
        r.addView(UI.icon(a, icon, Theme.accent(), 18));
        r.addView(UI.hspacer(a, 12));
        LinearLayout col = UI.col(a);
        col.addView(UI.text(a, title, 14, Theme.text(), false));
        if (sub != null && sub.length() > 0) col.addView(UI.text(a, sub, 11, Theme.dim(), false));
        r.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        r.addView(UI.icon(a, R.drawable.ic_back, Theme.dim(), 14));
        r.setOnClickListener(click);
        UI.press(r);
        return r;
    }

    /** A row that flips a setting on tap and says whether it is on. Waiting downloads are woken so the change applies now. */
    private View toggle(int icon, String title, boolean on, final Runnable flip) {
        return row(icon, title, on ? L10n.t("set.on") : L10n.t("set.off"), new View.OnClickListener() {
            public void onClick(View v) {
                flip.run();
                try { if (Store.activeCount() > 0) DownloadService.start(a, ""); } catch (Throwable t) { Diag.w("the download service would not start for the tasks already in the queue", t); }
                a.show(4);
            }
        });
    }

    private void languages() {
        // The list is built first and handed to the builder. It used to be the other way round: the builder
        // was given an empty ScrollView, the dialog was created, and then the populated view was set on it -
        // and what a person saw was an empty grey panel, on both API 26 and API 28. The panel is the door to
        // every language pack, so it is built once, populated, and then shown.
        LinearLayout list = UI.col(a);
        list.setPadding(UI.dp(8), UI.dp(8), UI.dp(8), UI.dp(8));
        final AlertDialog[] holder = new AlertDialog[1];
        for (int i = 0; i < L10n.LANGS.length; i++) {
            final String code = L10n.LANGS[i][0];
            String name = L10n.LANGS[i][1];
            LinearLayout r = UI.row(a);
            r.setPadding(UI.dp(12), UI.dp(12), UI.dp(12), UI.dp(12));
            TextView tv = UI.text(a, name, 14, code.equals(L10n.code()) ? Theme.accent() : Theme.text(), code.equals(L10n.code()));
            r.addView(tv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            r.addView(UI.text(a, code, 11, Theme.dim(), false));
            r.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    L10n.set(a, code, true);
                    if (holder[0] != null) holder[0].dismiss();
                    a.recreate();
                }
            });
            list.addView(r);
        }
        ScrollView sv = new ScrollView(a);
        sv.addView(list);
        holder[0] = new AlertDialog.Builder(a).setView(sv).create();
        holder[0].show();
    }

    private void theme() {
        final String[] opts = {L10n.t("set.theme_system"), L10n.t("set.theme_dark"), L10n.t("set.theme_light")};
        new AlertDialog.Builder(a).setItems(opts, new DialogInterface.OnClickListener() {
            public void onClick(DialogInterface d, int which) {
                if (which == 0) { Prefs.followSystem(a, true); }
                else { Prefs.followSystem(a, false); Prefs.dark(a, which == 1); }
                Theme.init(a);
                a.recreate();
            }
        }).show();
    }

    private void updateEngine() {
        a.toast(L10n.t("set.engine_update_running"));
        new Thread(new Runnable() {
            public void run() {
                String msg;
                try {
                    Engine.update(a);
                    msg = L10n.t("set.engine_updated", Engine.version());
                } catch (Throwable t) {
                    msg = L10n.t("err_generic") + ": " + (t.getMessage() == null ? t.toString() : t.getMessage());
                }
                final String m = msg;
                a.runOnUiThread(new Runnable() {
                    public void run() {
                        a.toast(m);
                        a.show(4);
                    }
                });
            }
        }).start();
    }

    private void checkUpdate() {
        if (!Updater.configured()) {
            a.toast(L10n.t("set.update_failed"));
            return;
        }
        a.toast(L10n.t("set.checking"));
        new Thread(new Runnable() {
            public void run() {
                final Updater.Result r = Updater.check(a);
                a.runOnUiThread(new Runnable() {
                    public void run() {
                        if (r.status == Updater.AVAILABLE && r.update != null) Updater.offer(a, r.update);
                        else a.toast(r.message());
                    }
                });
            }
        }).start();
    }
}
