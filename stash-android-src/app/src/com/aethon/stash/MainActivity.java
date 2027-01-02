package com.aethon.stash;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public class MainActivity extends Activity {
    private FrameLayout root;
    private LinearLayout body;
    private LinearLayout navBar;
    private String pendingUrl = "";
    private static MainActivity cur;
    private int shown = 0;
    /** The access state the library was last built with, so a return from Settings redraws it. */
    private int accessSeen = -1;

    public static MainActivity ctx() { return cur; }

    public static final String EXTRA_URL = "url";

    private final String[] navKeys = {"nav.home", "nav.queue", "nav.library", "nav.status", "nav.settings"};
    private final int[] navIcons = {R.drawable.ic_link, R.drawable.ic_download, R.drawable.ic_folder, R.drawable.ic_status, R.drawable.ic_sliders};

    @Override protected void onDestroy() {
        // Closing the app must not leave its sheet on screen for the next launch.
        if (isFinishing()) { FormatSheet.clearStale(); BatchSheet.clearStale(); }
        if (cur == this) cur = null;
        super.onDestroy();
    }

    @Override protected void attachBaseContext(Context base) {
        super.attachBaseContext(L10n.wrap(base));
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        // A sheet belongs to the screen that opened it. A fresh start drops anything left behind;
        // a rotation (b != null) keeps the sheet the person was already using.
        if (b == null) FormatSheet.clearStale();
        cur = this;
        Theme.init(this);
        L10n.init(this);
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarDividerColor(Color.TRANSPARENT);
        }
        /* THE WINDOW FILLS THE DISPLAY, AND UI.insets() IS WHAT PADS. Measured on CORTEX the same night (gate run
           51818176998): an app that pads its root by the systemBars insets while the window is still decor-fitting
           is padded twice - 63px of status bar and 63px of navigation bar taken out of the window itself and then
           handed to the padding again - which is the strip at the top and the bottom of the screen. STASH had
           neither half of the mechanism: no decor-fits call, and a root padded from the insets. With decor-fitting
           off the window is the whole display, the transparent bar colours above are what shows through, and the
           padding UI.insets() applies is the only inset on the screen. */
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        }
        // Real backdrop blur where the platform supports it. Older versions keep the
        // scrim alone rather than shipping a see-through app.
        if (Build.VERSION.SDK_INT >= 31) {
            try { getWindow().setBackgroundBlurRadius(UI.dp(24)); } catch (Throwable t) { }
        }
        root = new FrameLayout(this);
        root.setBackground(Theme.window());
        root.setLayoutDirection(L10n.rtl(L10n.code()) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);

        LinearLayout shell = UI.col(this);
        shell.setLayoutParams(new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        navBar = UI.row(this);
        navBar.setBackground(Theme.glass(26, 0.9f));
        // The bar sizes to its labels instead of holding them to 64 dp: at a large font scale the labels need a
        // second line, and a fixed-height bar with MATCH_PARENT items cut that second line in half - Malayalam
        // and Georgian at 1.3 on 15 December had the bottom of every label sliced off by the pill's edge.
        LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nlp.setMargins(UI.dp(12), UI.dp(6), UI.dp(12), UI.dp(10));
        navBar.setLayoutParams(nlp);
        navBar.setMinimumHeight(UI.dp(64));
        navBar.setGravity(Gravity.CENTER_VERTICAL);
        navBar.setPadding(UI.dp(6), UI.dp(6), UI.dp(6), UI.dp(6));

        shell.addView(body);
        shell.addView(navBar);
        root.addView(shell);
        setContentView(root);
        UI.insets(root);

        buildNav();
        show(0);
        splash();

        handleIntent(getIntent());
        if (b == null) {
            askNotifications();
            resumeQueue();
            new Thread(new Runnable() {
                public void run() { Updater.cleanup(MainActivity.this); }
            }).start();
        }
    }

    /** Android 13 and later show a notification only after the person allows it, and downloads live in one. */
    private void askNotifications() {
        try {
            if (Build.VERSION.SDK_INT >= 33 && !Prefs.askedNotifications(this)) {
                Prefs.askedNotifications(this, true);
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 12);
            }
        } catch (Throwable t) { }
    }

    /** Downloads that were running when the app was closed carry on, if there are any. */
    private void resumeQueue() {
        try {
            if (Store.activeCount() > 0) DownloadService.start(this, "");
        } catch (Throwable t) { Diag.w("the download service would not start for the tasks already in the queue", t); }
    }

    /** The runtime dialog's answer, below Android 11, which is the only version that shows one. */
    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code != AccessGate.REQ) return;
        try {
            accessSeen = AccessGate.state(this);
            if (shown == 2) show(2);
        } catch (Throwable t) { Diag.w("the folder access state could not be read after the question", t); }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent i) {
        if (i == null) return;
        try { handleIntentInner(i); } catch (Throwable t) { toast(L10n.t("err_generic")); }
    }

    private void handleIntentInner(Intent i) {
        String action = i.getAction();
        boolean shared = Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action);
        String text = null;
        java.util.List<android.net.Uri> files = new java.util.ArrayList<android.net.Uri>();
        if (Intent.ACTION_SEND.equals(action)) {
            text = i.getStringExtra(Intent.EXTRA_TEXT);
            Object stream = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (stream instanceof android.net.Uri) files.add((android.net.Uri) stream);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            text = i.getStringExtra(Intent.EXTRA_TEXT);
            java.util.ArrayList<android.net.Uri> list = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) for (int k = 0; k < list.size(); k++) {
                android.net.Uri u = list.get(k);
                if (u != null) files.add(u);
            }
        } else if (i.hasExtra(EXTRA_URL)) {
            text = i.getStringExtra(EXTRA_URL);
        }
        if (shared) Log.d("STASH", "share intent received: " + action + ", files " + files.size());
        final java.util.List<String> urls = ShareIn.pickAll(text);
        // A shared video or picture is copied in now: STASH keeps the bytes, not a permission to them.
        if (!files.isEmpty()) {
            final java.util.List<android.net.Uri> copy = files;
            new Thread(new Runnable() {
                public void run() { saveShared(copy); }
            }).start();
        }
        if (urls.isEmpty()) {
            // A share with no link in it used to open the home screen with nothing on it, which reads as
            // the share having been ignored. Say which one it was.
            if (shared && files.isEmpty()) toast(L10n.t("share.nolink"));
            return;
        }
        // A share opens the compact sheet over whatever he was in, not the full format screen.
        show(0);
        root.post(new Runnable() {
            public void run() { ShareSheet.show(MainActivity.this, urls, shareDone()); }
        });
    }

    /** Copies shared files into the download folder, in the background, and says where they went. */
    private void saveShared(final java.util.List<android.net.Uri> uris) {
        int saved = 0;
        String last = "";
        java.io.File dir = Library.root(this);
        if (!dir.exists()) dir.mkdirs();
        for (int k = 0; k < uris.size(); k++) {
            android.net.Uri u = uris.get(k);
            java.io.InputStream in = null;
            java.io.OutputStream out = null;
            try {
                String mime = getContentResolver().getType(u);
                String name = ShareIn.unique(dir, ShareIn.fileName(displayName(u), mime, System.currentTimeMillis()));
                in = getContentResolver().openInputStream(u);
                if (in == null) continue;
                out = new java.io.FileOutputStream(new java.io.File(dir, name));
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                out.flush();
                saved++;
                last = name;
            } catch (Throwable t) {
                Log.d("STASH", "shared file copy failed: " + t);
            } finally {
                try { if (in != null) in.close(); } catch (Throwable t) { }
                try { if (out != null) out.close(); } catch (Throwable t) { }
            }
        }
        final int count = saved;
        final String name = last;
        runOnUiThread(new Runnable() {
            public void run() {
                if (count == 0) { toast(L10n.t("share.copy_failed")); return; }
                toast(count == 1 ? L10n.t("share.saved", name) : L10n.t("share.saved_many", String.valueOf(count)));
                if (shown == 2) show(2);
            }
        });
    }

    /** The name the sharing app gave the file, when it gave one. */
    private String displayName(android.net.Uri u) {
        android.database.Cursor c = null;
        try {
            c = getContentResolver().query(u, null, null, null, null);
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (idx >= 0 && !c.isNull(idx)) return c.getString(idx);
            }
        } catch (Throwable t) {
        } finally {
            try { if (c != null) c.close(); } catch (Throwable t) { }
        }
        String s = u.getLastPathSegment();
        return s == null ? "" : s;
    }

    private FormatSheet.Done goToQueue() {
        return new FormatSheet.Done() {
            public void onQueued(Store.Task t) { show(1); }
        };
    }

    private void hideKeyboard() {
        try {
            View focused = getCurrentFocus();
            if (focused != null) focused.clearFocus();
            android.view.inputmethod.InputMethodManager imm =
                    (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.hideSoftInputFromWindow(root.getWindowToken(), 0);
        } catch (Throwable t) { }
    }

    /** One or many links from the paste box or from a share: a list is a batch, a single link is the usual sheet. */
    /** What the share sheet reports back: the queue, where the download it just started lives. */
    private ShareSheet.Done shareDone() {
        return new ShareSheet.Done() {
            public void onQueued(Store.Task t) { show(1); }
        };
    }

    public void openLinks(java.util.List<String> urls) {
        if (urls == null || urls.isEmpty()) { toast(L10n.t("err_link")); return; }
        if (urls.size() > 1) {
            hideKeyboard();
            BatchSheet.showLinks(this, urls, goToQueue());
            return;
        }
        openLink(urls.get(0));
    }

    /** A playlist link opens the list; a video that sits in a playlist asks which one was meant. */
    public void openLink(final String url) {
        if (!Site.valid(url)) { toast(L10n.t("err_link")); return; }
        if (PlaylistLogic.isPlaylistUrl(url)) {
            hideKeyboard();
            BatchSheet.showPlaylist(this, url, goToQueue());
            return;
        }
        if (PlaylistLogic.isVideoInPlaylist(url)) {
            hideKeyboard();
            new android.app.AlertDialog.Builder(this)
                    .setMessage(L10n.t("batch.ask"))
                    .setPositiveButton(L10n.t("batch.just_video"), new android.content.DialogInterface.OnClickListener() {
                        public void onClick(android.content.DialogInterface d, int which) { openSheet(url); }
                    })
                    .setNegativeButton(L10n.t("batch.whole_list"), new android.content.DialogInterface.OnClickListener() {
                        public void onClick(android.content.DialogInterface d, int which) {
                            BatchSheet.showPlaylist(MainActivity.this, PlaylistLogic.listUrl(url), goToQueue());
                        }
                    })
                    .show();
            return;
        }
        openSheet(url);
    }

    public void openSheet(String url) {
        if (!Site.valid(url)) {
            toast(L10n.t("err_link"));
            return;
        }
        // Whatever field had focus keeps it behind the sheet, and a focused text field blinks a cursor
        // about twice a second: the gate measured the window still drawing 45 s after the sheet closed,
        // on a screen nobody was typing on. So the keyboard is put away and focus is handed back to the
        // window before the sheet opens, rather than left on a field that is now covered.
        try {
            View focused = getCurrentFocus();
            if (focused != null) focused.clearFocus();
            android.view.inputmethod.InputMethodManager imm =
                    (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.hideSoftInputFromWindow(root.getWindowToken(), 0);
        } catch (Throwable t) { }
        FormatSheet.show(this, url, new FormatSheet.Done() {
            public void onQueued(Store.Task t) {
                show(1);
            }
        });
    }

    public void toast(String s) {
        android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_SHORT).show();
    }

    private void buildNav() {
        navBar.removeAllViews();
        for (int i = 0; i < navKeys.length; i++) {
            final int idx = i;
            LinearLayout item = UI.col(this);
            item.setGravity(Gravity.CENTER);
            item.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            ImageView ic = UI.icon(this, navIcons[i], idx == 0 ? Theme.accent() : Theme.dim(), 22);
            TextView tv = UI.text(this, L10n.t(navKeys[i]), 10, idx == 0 ? Theme.accent() : Theme.dim(), false);
            tv.setGravity(Gravity.CENTER);
            // Two lines are allowed, and a word still too long for the fifth of the bar it owns is ellipsized
            // inside that fifth instead of drawing over its neighbour - Georgian at 1.3 ran "Library" and
            // "Statuses" into one word. The label is pinned to its column's width so it cannot spill.
            tv.setMaxLines(2);
            tv.setEllipsize(android.text.TextUtils.TruncateAt.END);
            tv.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT));
            item.addView(ic);
            item.addView(tv);
            item.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { show(idx); }
            });
            navBar.addView(item);
        }
    }

    /** A link pasted from an empty screen, picked up by Home when it builds. */
    public String pendingLink = null;

    /** Same action and same word as Home's paste button, from any empty screen. */
    public void pasteAndGoHome() {
        String url = UI.clipboardUrl(this);
        pendingLink = url.length() > 0 ? url : null;
        if (url.length() == 0) toast(L10n.t("err_link"));
        show(0);
    }

    public void openWhatsApp() {
        try {
            android.content.Intent i = getPackageManager().getLaunchIntentForPackage("com.whatsapp");
            if (i != null) { startActivity(i); return; }
        } catch (Throwable t) { }
        toast(L10n.t("err_generic"));
    }

    @Override protected void onResume() {
        super.onResume();
        Updater.autoCheck(this);
        // Coming back from the all-files page is how that permission is granted, and nothing else would tell
        // the library screen that the answer changed. Only a change redraws, so a resume does not reset a
        // search the person was typing.
        try {
            int access = AccessGate.state(this);
            if (access != accessSeen) {
                accessSeen = access;
                if (shown == 2) show(2);
            }
        } catch (Throwable t) { Diag.w("the folder access state could not be read on resume", t); }
        // After a replacement the app is the new version, and this is where the person finds out - in the app,
        // on the next open, with nothing in the shade and nothing running in the background.
        UpdateAnnouncer.announce(this);
    }

    public void show(int idx) {
        shown = idx;
        buildNav();
        // highlight
        for (int i = 0; i < navBar.getChildCount(); i++) {
            LinearLayout item = (LinearLayout) navBar.getChildAt(i);
            ImageView ic = (ImageView) item.getChildAt(0);
            TextView tv = (TextView) item.getChildAt(1);
            boolean on = i == idx;
            ic.setColorFilter(on ? Theme.accent() : Theme.dim());
            tv.setTextColor(on ? Theme.accent() : Theme.dim());
        }
        body.removeAllViews();
        View v;
        try {
            if (idx == 0) v = new HomeScreen(this).build();
            else if (idx == 1) v = new QueueScreen(this).build();
            else if (idx == 2) v = new LibraryScreen(this).build();
            else if (idx == 3) v = new StatusScreen(this).build();
            else v = new SettingsScreen(this).build();
        } catch (Throwable t) {
            // a screen that fails must not take the whole app down
            LinearLayout fallback = UI.col(this);
            int p = UI.dp(16);
            fallback.setPadding(p, p, p, p);
            fallback.addView(UI.text(this, L10n.t("err_generic"), 14, Theme.text(), true));
            fallback.addView(UI.spacer(this, 8));
            fallback.addView(UI.text(this, String.valueOf(t), 11, Theme.dim(), false));
            v = fallback;
        }
        body.addView(v, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    }

    private void splash() {
        final FrameLayout s = new FrameLayout(this);
        s.setBackground(Theme.window());
        // The mark on nothing: no plate behind it, and the name sits in the same
        // centred column so the gap is fixed instead of pinned to one screen height.
        LinearLayout col = UI.col(this);
        col.setGravity(Gravity.CENTER);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_launcher_fg);
        col.addView(logo, new LinearLayout.LayoutParams(UI.dp(128), UI.dp(128)));
        TextView name = UI.text(this, "STASH", 15, Theme.dim(), true);
        name.setLetterSpacing(0.35f);
        LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        np.topMargin = UI.dp(18);
        col.addView(name, np);
        s.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(s, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        logo.setAlpha(0f);
        logo.setScaleX(0.85f);
        logo.setScaleY(0.85f);
        logo.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(420).start();
        name.setAlpha(0f);
        name.animate().alpha(1f).setDuration(600).setStartDelay(200).start();
        final Thread warm = new Thread(new Runnable() {
            public void run() {
                try { Engine.init(MainActivity.this); } catch (Throwable t) { }
            }
        });
        warm.start();
        new Handler().postDelayed(new Runnable() {
            public void run() {
                s.animate().alpha(0f).setDuration(320).withEndAction(new Runnable() {
                    public void run() {
                        try { root.removeView(s); } catch (Throwable t) { }
                        show(0);
                        watchEngine();
                    }
                }).start();
            }
        }, 1100);
    }

    /** The engine must reach a terminal state, and the screen must show it. */
    private void watchEngine() {
        final android.os.Handler h = new Handler();
        final long start = System.currentTimeMillis();
        h.postDelayed(new Runnable() {
            public void run() {
                if (Engine.ready() || Engine.error().length() > 0) { show(shown); return; }
                // The unpack is python and ffmpeg both, on a phone, on first launch: the bound has
                // to be generous enough that a slow unpack is not called a dead engine, because a
                // timeout here poisons the engine until the person taps to retry.
                if (System.currentTimeMillis() - start > 60000) { Engine.timeout(); show(shown); return; }
                h.postDelayed(this, 500);
            }
        }, 400);
    }

    /** Tap the engine line to try again. */
    public void retryEngine() {
        Engine.reset();
        show(shown);
        new Thread(new Runnable() {
            public void run() {
                Engine.init(MainActivity.this);
                runOnUiThread(new Runnable() {
                    public void run() { show(shown); }
                });
            }
        }).start();
        watchEngine();
    }

    public static void startPlayer(Context c, java.io.File f) {
        Intent i = new Intent(c, PlayerActivity.class);
        i.putExtra("path", f.getAbsolutePath());
        c.startActivity(i);
    }
}
