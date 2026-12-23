package com.datum.alhayat.nativeui;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.datum.alhayat.Updater;

import org.json.JSONObject;

/* The update, drawn by the app itself.

   The native shell carries no page, and the updater's only way of speaking used to be a WebView the
   native path never creates: the check ran at every launch, decided an update existed, and dropped the
   answer. So the app could never offer one, and a phone on 1.5.18 had no way to hear about 1.5.19.

   This is that surface, and it is one line and one press. The line appears only when the feed names a
   build newer than this one, and it stays hidden when the feed cannot be read: "up to date" is a claim,
   and a check that did not happen cannot make it. Pressing it says what will be installed, by name and
   by size, before anything is downloaded. Nothing downloads until that press, and there is no other
   path to an install in this app. Every outcome the updater reports is turned into a sentence here,
   because "App not installed" is not something a person can act on. */
final class UpdateRow {
    private static final String TAG = "AlHayatUpdate";

    private final NativeRoot root;
    private final LinearLayout view;
    private final TextView text;

    private String apk = "", sha = "", versionName = "", notes = "";
    private long size = 0;
    private boolean busy = false;

    UpdateRow(NativeRoot r) {
        this.root = r;
        view = new LinearLayout(r.act);
        view.setOrientation(LinearLayout.VERTICAL);
        /* A LINE, NOT A CARD. Measured 2026-12-23 on the rooms screen: the offer was a filled card at the top of
           the screen, the same weight as the content, and it competed with the room itself. It is a slim line
           with no surface under it, because an offer is news, not content. */
        view.setBackground(null);
        int pad = Palette.dp(r.act, 6);
        view.setPadding(0, pad, 0, pad);
        view.setVisibility(View.GONE);
        /* a handle the walk can find, so the offer is photographed as a node and not inferred from pixels */
        view.setContentDescription("update-row");

        text = new TextView(r.act);
        text.setTextSize(13f);
        text.setTextColor(r.p.textDim);
        text.setGravity(Gravity.START);
        view.addView(text);
    }

    LinearLayout view() { return view; }

    /* The check, at launch, once. Silent when it cannot read the feed: no offer and no claim. */
    void check() {
        new Thread(new Runnable() {
            @Override public void run() {
                JSONObject o = null;
                try { o = new Api(root.feedUrl()).get(""); } catch (Throwable e) { return; }
                if (o == null) return;
                final int vc = o.optInt("versionCode", 0);
                final String vn = o.optString("versionName", o.optString("version", ""));
                final String url = o.optString("apk", "");
                final String hash = o.optString("sha256", "").trim().toLowerCase(java.util.Locale.US);
                final long sz = o.optLong("size", 0);
                int mine = 0;
                try {
                    mine = root.act.getPackageManager().getPackageInfo(root.act.getPackageName(), 0).versionCode;
                } catch (Throwable e) { }
                /* the same rules the page applied before it believed a feed: a version above this one, a
                   named build, a real hash and a size. A pointer that fails any of them is not an offer. */
                if (vc <= 0 || vc <= mine || url.isEmpty() || sz <= 0 || !hash.matches("[0-9a-f]{64}")) return;
                apk = url;
                sha = hash;
                size = sz;
                versionName = vn;
                JSONObject n = o.optJSONObject("notes");
                notes = n == null ? "" : ("en".equals(root.lang()) ? n.optString("en", "") : n.optString("ar", ""));
                /* the line the harness reads back: which build was offered, and that it was newer */
                Log.i(TAG, "update offered: " + versionName + " versionCode " + vc + " " + sz + " bytes");
                root.act.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        text.setText(root.t("تحديث ", "Update ") + versionName + " · " + mb(size));
                        view.setVisibility(View.VISIBLE);
                    }
                });
            }
        }).start();
    }

    /* The press. It says what it will install before anything moves. */
    void ask() {
        if (busy) return;
        String msg = (notes.isEmpty() ? "" : notes + "\n\n") + versionName + " · " + mb(size)
                + root.t("\n\nمش بيتنزّل حاجة قبل ما تدوس تحديث.",
                         "\n\nNothing downloads until you press Update.");
        new AlertDialog.Builder(root.act)
                .setTitle(root.t("تحديث إلى ", "Update to ") + versionName)
                .setMessage(msg)
                .setPositiveButton(root.t("تحديث", "Update"), new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int which) { start(); }
                })
                .setNegativeButton(root.t("لاحقاً", "Later"), null)
                .show();
    }

    private void start() {
        busy = true;
        Updater.listener = listener;
        text.setText(root.t("بننزّل التحديث… ", "Downloading the update… ") + "0%");
        view.setVisibility(View.VISIBLE);
        Log.i(TAG, "update download started: " + versionName);
        Updater.request(root.act, apk, sha, size, versionName);
    }

    private final Updater.Listener listener = new Updater.Listener() {
        @Override public void onUpdate(final String kind, final String a, final String b) {
            if (root.act == null) return;
            root.act.runOnUiThread(new Runnable() {
                @Override public void run() { word(kind, a, b); }
            });
        }
    };

    private void word(String kind, String a, String b) {
        if ("progress".equals(kind)) {
            text.setText(root.t("بننزّل التحديث… ", "Downloading the update… ") + a + "%");
            return;
        }
        if ("verifying".equals(kind)) { text.setText(root.t("بنتأكد من الملف…", "Checking the file…")); return; }
        if ("installing".equals(kind) || "confirm".equals(kind)) {
            text.setText(root.t("أندرويد بيسأل عن التثبيت…", "Android is asking to install…"));
            return;
        }
        if ("installed".equals(kind)) {
            busy = false;
            text.setText(root.t("اتثبّت. افتح البرنامج تاني.", "Installed. Open the app again."));
            return;
        }
        if ("needsource".equals(kind) || "noperm".equals(kind)) {
            busy = false;
            text.setText(root.t("لازم تسمح للبرنامج إنه يثبّت الأول.", "This app needs permission to install first."));
            return;
        }
        if ("busy".equals(kind) || "started".equals(kind)) return;
        if ("failed".equals(kind) || "badhash".equals(kind) || "keychange".equals(kind)) {
            busy = false;
            text.setText(why(kind, a, b));
            Log.i(TAG, "update failed: " + kind + " " + a + " " + b);
        }
    }

    /* What went wrong, in words a person can act on. The updater reduces the installer's own status to
       a few codes; this is where each of them becomes a sentence. */
    private String why(String kind, String a, String b) {
        if ("badhash".equals(kind)) {
            return root.t("الملف اللي نزل مش هو اللي المفروض ينزل، فاتمسح.",
                          "The file that arrived was not the one the feed names, so it was deleted.");
        }
        if ("keychange".equals(kind)) {
            return root.t("التحديث متوقّع بمفتاح تاني. لازم تشيل النسخة القديمة وتنزّل الجديد.",
                          "The update is signed with a different key, so the old copy has to be removed first.");
        }
        if ("download".equals(a)) {
            return root.t("النزيل وقف. اتأكد من النت وجرّب تاني.",
                          "The download stopped. Check the connection and try again.");
        }
        if ("storage".equals(b)) return root.t("مفيش مساحة كفاية على الجهاز.", "There is not enough space on the phone.");
        if ("cancelled".equals(b)) {
            return root.t("إنت قفلت شاشة التثبيت، فمفيش حاجة اتثبّتت.",
                          "You closed the install screen, so nothing was installed.");
        }
        if ("conflict".equals(b)) {
            return root.t("أندرويد رفض التثبيت لأنه بيتعارض مع نسخة موجودة.",
                          "Android refused the install because it conflicts with a copy already on the phone.");
        }
        return root.t("التثبيت ما كملش. جرّب تاني.", "The install did not finish. Try again.");
    }

    private String mb(long bytes) {
        String num = String.format(java.util.Locale.US, "%.1f", bytes / (1024.0 * 1024.0));
        return "en".equals(root.lang()) ? num + " MB" : num + " ميجا";
    }
}
