package com.datum.alhayat;

import android.app.Activity;
import android.app.AlertDialog;
import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.provider.Settings;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebViewClient;

import android.util.Base64;
import android.util.Log;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;

/* Al-Hayat on the phone. The whole app is one HTML file inside the package, served to the
   WebView from a socket bound to 127.0.0.1, because a page opened as file:// is not a secure
   context and the room's encryption needs one. A room link opens the app straight into that
   room.

   No background running and no notifications. His rule, given more than once: no program of ours
   stays running in the background or shows up in the notifications. There is no foreground
   service here, and nothing posts a notification for a chat message or for somebody joining. The
   one notification this app can produce is the screen-share one, which Android requires while the
   person is sharing their screen and which stops when they stop. A socket frozen in a pocket
   drops; the page reconnects when it comes back. */
public class MainActivity extends Activity {
    private WebView web;
    private ServerSocket server;
    private int port;
    private String room = "";
    /* the last insets handed to the page, so a listener that fires on every layout pass does
       not keep calling into JavaScript with the same four numbers */
    private int lastT = -1, lastR = -1, lastB = -1, lastL = -1;
    private static MainActivity live;
    private static final int REQ_CAPTURE = 601;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        live = this;
        String path = "/";
        /* THE FRAGMENT IS THE SECRET, AND IT MUST SURVIVE THIS BOUNDARY. A class link carries the room in
           its path and the room's token in its fragment - the page puts it there deliberately, because the
           fragment is the one part of an address a browser never sends to a server. This method used to read
           getData().getPath() alone, so a link opened in the app arrived at the page as
           http://127.0.0.1:<port>/r/<room> with an empty hash: no token, no join, the join screen on a fresh
           install and on every launch after it, and the link the teacher sends did nothing at all. Measured
           2026-12-28 from the page's own reader (JOIN_LINK reads location.hash) and this file. The fragment is
           now handed on unchanged: it stays out of the local server's request line, which is why it is a
           fragment, and the room stays in the path because a room name is not the secret. */
        String frag = "";
        Intent it = getIntent();
        if (it != null && it.getData() != null) {
            String p = it.getData().getPath();
            if (p != null && p.startsWith("/r/")) path = p;
            String f = it.getData().getFragment();
            if (f != null && !f.isEmpty()) frag = "#" + f;
        }
        if (it != null && it.getStringExtra("room") != null) {
            room = it.getStringExtra("room");
            if (room.length() >= 4) path = "/r/" + room;
        }
        /* no permission is asked here on purpose: each one is asked at the moment it is used, with
           the app's own reason first. Nothing asks for the notification permission at launch,
           because the only notification this app can post is the screen-share one, and that asks
           at the moment the person starts sharing. */
        try {
            startServer();
        } catch (IOException e) {
            /* nothing to serve: the WebView below will show its own error page */
        }
        /* The device probe's gate. Everything worth asserting in this app is page content - does
           opening it put you in the shared document, is there a code field, does a second device
           see the edit - and a release WebView with no devtools socket leaves a harness with one
           blank node and nothing to attach to. `am start ... --ez webdebug true` opens the socket;
           a launch from the icon never carries the extra, so a release build in a classroom is
           closed exactly as it was. The same shape Nur and Sentrix proved: an intent extra, not a
           build flag, because the artifact that needs proving is the release artifact. */
        if (it != null && it.getBooleanExtra("webdebug", false)) {
            try {
                WebView.setWebContentsDebuggingEnabled(true);
            } catch (Throwable t) {
                /* an old WebView that refuses the call must not stop the app */
            }
        }
        web = new WebView(this);

        /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
           asked to; on the default the dump of this app carries one WebView node and no text at all (measured
           2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
           a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
           and it is the app's, not the gate's. */
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient());
        /* NO WebChromeClient UNTIL 2026-12-22. The page's console went nowhere, so every probe that asked this
           app to say what it saw got nothing back and read that as a fact about the page. */
        web.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                /* The page's own console, in the log. Without this override a wrapper installs a
                   WebChromeClient and still swallows every line the page prints, which is how a probe can
                   ask "did you see the tap" and read the silence as "no". Measured across the fleet
                   2026-12-22: the wrappers that carry this line are the ones whose gates can see anything. */
                android.util.Log.i("AlHayat", "console " + m.message()
                        + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "AlHayatNative");

        /* Full screen: the app owns the whole display. The bars are hidden, and the page is told
           the real inset numbers whenever they change, so a bar the person swipes back in is
           respected instead of being drawn over. */
        edgeToEdge();
        web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                int t, r, b, l;
                /* The numbers behind the push, in the shape the shared safe-area reader parses. The page
                   is the thing that pads here, so padTop/padBottom are the values it is handed: this app
                   hides the bars, and this line is the only place that can say what they take. */
                boolean status = false, nav = false;
                int imeB = 0, navB = 0, gestB = 0, cutT = 0, cutL = 0, cutR = 0, statusTop = 0;
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets i = insets.getInsets(
                            WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    t = i.top; r = i.right; b = i.bottom; l = i.left;
                    status = insets.isVisible(WindowInsets.Type.statusBars());
                    nav = insets.isVisible(WindowInsets.Type.navigationBars());
                    imeB = insets.getInsets(WindowInsets.Type.ime()).bottom;
                    navB = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
                    gestB = insets.getInsets(WindowInsets.Type.systemGestures()).bottom;
                    android.graphics.Insets c = insets.getInsets(WindowInsets.Type.displayCutout());
                    cutT = c.top; cutL = c.left; cutR = c.right;
                    statusTop = insets.getInsets(WindowInsets.Type.statusBars()).top;
                } else {
                    t = insets.getSystemWindowInsetTop();
                    r = insets.getSystemWindowInsetRight();
                    b = insets.getSystemWindowInsetBottom();
                    l = insets.getSystemWindowInsetLeft();
                    status = t > 0; nav = b > 0; navB = b; gestB = b; statusTop = t;
                    android.view.DisplayCutout dc = insets.getDisplayCutout();
                    if (dc != null) { cutT = dc.getSafeInsetTop(); cutL = dc.getSafeInsetLeft(); cutR = dc.getSafeInsetRight(); }
                }
                android.util.Log.i("AlHayatInsets", "insets status=" + status + " nav=" + nav
                        + " ime=" + imeB + " navBottom=" + navB + " gesture=" + gestB
                        + " cutoutTop=" + cutT + " cutoutLeft=" + cutL + " cutoutRight=" + cutR
                        + " statusTop=" + statusTop + " padTop=" + t + " padBottom=" + b + " padded=page");
                pushInsets(t, r, b, l);
                return insets;
            }
        });
        setContentView(web);
        web.loadUrl("http://127.0.0.1:" + port + path + frag);
        /* Did this launch follow an update? Asked after the page is handed its URL, so the notice lands
           over a page that is on its way, and answered from the installed package rather than from a
           build constant. See showUpdateNoticeIfAny for why the app says this itself instead of asking
           Android to bring it back. */
        showUpdateNoticeIfAny();
        /* A file the person kept from the picker has a persistable grant. The only honest answer
           to "is it still readable after the app was killed" is to try to open it, so that is what
           happens on every launch, and the result goes to logcat under a tag a test can grep:
             adb logcat -d -s AlHayatFileCheck
           Nothing is shown to the person: this is a fact for a test, not a screen. */
        new Thread(new Runnable() {
            @Override public void run() {
                java.util.Map<String, ?> all = prefs().getAll();
                int kept = 0;
                for (String k : all.keySet()) {
                    if (!k.startsWith("kept.")) continue;
                    kept++;
                    String uri = String.valueOf(all.get(k));
                    boolean readable = false;
                    String why = "";
                    try {
                        java.io.InputStream in = getContentResolver().openInputStream(Uri.parse(uri));
                        readable = in != null;
                        if (in != null) in.close();
                    } catch (Exception e) {
                        why = e.getClass().getSimpleName();
                    }
                    Log.i("AlHayatFileCheck", "uri=" + uri + " readable=" + readable + (why.isEmpty() ? "" : " error=" + why));
                }
                Log.i("AlHayatFileCheck", "kept=" + kept);
            }
        }).start();
    }

    /* ---- the update is visible, and the app does not pretend it can relaunch itself ---- */
    /* WHAT THIS IS FOR, and what it replaces. Measured 2026-12-15 (run 49511929123): a package replacement
       kills the app's process, ACTION_MY_PACKAGE_REPLACED is delivered to the new build, the receiver asks
       the system for a LAUNCHER start, and the system refuses it three milliseconds later - "Abort
       background activity starts from 10126". The update lands and the app cannot bring itself back, and no
       app can on this Android version.
       The first attempt at a fix was a notification he could tap. His own rule forbids it: "no program of
       ours stays running in the background or shows up in the notifications" (2026-12-11, and repeated in
       this file's header). So the route is the one he takes anyway: he opens the app, and the app says
       plainly what happened and to which version. Nothing is posted outside the app, nothing is scheduled,
       and no permission is asked for.
       Once only: the version it last ran as is kept, so the notice appears on the first launch after the
       version changes and never again. A fresh install is not an update and says nothing. */
    private static final String PREF_SEEN_VERSION = "seen.versionName";

    private void showUpdateNoticeIfAny() {
        final String now = installedVersionName();
        if (now.isEmpty()) return;
        String seen = prefs().getString(PREF_SEEN_VERSION, "");
        if (now.equals(seen)) return;
        prefs().edit().putString(PREF_SEEN_VERSION, now).apply();
        if (seen.isEmpty()) {
            /* No version was ever recorded here. That is either a fresh install, which has nothing to
               report, or the first launch of the first build that keeps this record - and every phone
               updating into that build is in the second case, including his. The package's own install
               and update times tell the two apart without guessing: on a fresh install they are the same
               moment, and after a replacement the update time is later. */
            if (!updatedSinceInstall()) {
                Log.i("AlHayatUpdate", "first-run version=" + now);
                return;
            }
            Log.i("AlHayatUpdate", "update-seen from=unknown to=" + now);
            notice("", now);
            if (web != null) {
                web.post(new Runnable() { @Override public void run() {
                    try { web.evaluateJavascript("window.__ahUpdated&&window.__ahUpdated('','" + now + "')", null); }
                    catch (Throwable ignored) {}
                }});
            }
            return;
        }
        /* The line a harness reads: it names both versions, so a proof can say which build it saw open
           without asking the page and without a screenshot being the only evidence. */
        Log.i("AlHayatUpdate", "update-seen from=" + seen + " to=" + now);
        /* The page is told as well, for a page that wants to say it in its own words; the app says it
           itself too, because the page inside the package can be older than this code. */
        if (web != null) {
            final String from = seen;
            web.post(new Runnable() { @Override public void run() {
                try { web.evaluateJavascript("window.__ahUpdated&&window.__ahUpdated('" + from + "','" + now + "')", null); }
                catch (Throwable ignored) {}
            }});
        }
        notice(seen, now);
    }

    /* Whether this package has been replaced since it was first installed. A fresh install has the two
       times equal; an update leaves the install time where it was.
       One second of slack, not one minute: the first version of this used a minute, and the emulator proof on
       2026-12-15 replaced the package 45 seconds after installing it - so the app read a real update as a
       fresh install and said nothing ("first-run version=2.7.6" in that run's log). A store install sets the
       two times to the same moment; anything later than a second apart is a replacement. */
    private boolean updatedSinceInstall() {
        try {
            android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            long gap = pi.lastUpdateTime - pi.firstInstallTime;
            Log.i("AlHayatUpdate", "package-times first=" + pi.firstInstallTime + " update=" + pi.lastUpdateTime + " gapMs=" + gap);
            return gap > 1000L;
        } catch (Exception e) {
            return false;
        }
    }

    private String installedVersionName() {
        try {
            return String.valueOf(getPackageManager().getPackageInfo(getPackageName(), 0).versionName);
        } catch (Exception e) {
            return "";
        }
    }

    /* Written as \\u escapes on purpose: this file is compiled by whatever encoding the build machine
       defaults to, and an Arabic literal that arrives mangled is worse than one nobody can read in the
       source. The text, in order: "\u0627\u0644\u062a\u062d\u062f\u064a\u062b \u062e\u0644\u0635" / "\u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0628\u0642\u0649 \u0627\u0644\u0646\u0633\u062e\u0629 <to>\u060c \u0648\u0643\u0627\u0646 <from>." / "\u0623\u0646\u062f\u0631\u0648\u064a\u062f \u0645\u0634 \u0628\u064a\u0633\u0645\u062d \u0644\u0644\u062a\u0637\u0628\u064a\u0642 \u0625\u0646\u0647 \u064a\u0641\u062a\u062d \u0646\u0641\u0633\u0647 \u0628\u0639\u062f \u0627\u0644\u062a\u062d\u062f\u064a\u062b\u060c \u0641\u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0628\u064a\u0641\u062a\u062d \u0645\u0646 \u062c\u062f\u064a\u062f \u0644\u0645\u0627 \u062a\u0636\u063a\u0637 \u0639\u0644\u0649 \u0623\u064a\u0642\u0648\u0646\u062a\u0647." / "\u062a\u0645\u0627\u0645" - read the escapes,
       or run the app once and look. */
    private void notice(final String from, final String to) {
        runOnUiThread(new Runnable() { @Override public void run() {
            try {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("\u0627\u0644\u062a\u062d\u062f\u064a\u062b \u062e\u0644\u0635")
                        .setMessage("\u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0628\u0642\u0649 \u0627\u0644\u0646\u0633\u062e\u0629 " + to
                                + (from == null || from.isEmpty() ? ".\n\n"
                                   : "\u060c \u0648\u0643\u0627\u0646 " + from + ".\n\n")
                                + "\u0623\u0646\u062f\u0631\u0648\u064a\u062f \u0645\u0634 \u0628\u064a\u0633\u0645\u062d \u0644\u0644\u062a\u0637\u0628\u064a\u0642 "
                                + "\u0625\u0646\u0647 \u064a\u0641\u062a\u062d \u0646\u0641\u0633\u0647 \u0628\u0639\u062f \u0627\u0644\u062a\u062d\u062f\u064a\u062b\u060c "
                                + "\u0641\u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0628\u064a\u0641\u062a\u062d \u0645\u0646 \u062c\u062f\u064a\u062f "
                                + "\u0644\u0645\u0627 \u062a\u0636\u063a\u0637 \u0639\u0644\u0649 \u0623\u064a\u0642\u0648\u0646\u062a\u0647.")
                        .setPositiveButton("\u062a\u0645\u0627\u0645", null)
                        .show();
            } catch (Throwable ignored) {}
        }});
    }

    /* ---- the display, edge to edge ---------------------------------------- */
    private void edgeToEdge() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
    }

    /* Full screen means the status bar goes and the app draws to every edge. The navigation bar
       stays: with it hidden the system reports a bottom inset of 0 while the gesture area is still
       there, so the tab bar was laid out inside it and a tap on a tab came out of the app. It is
       transparent, it draws over the app, and its inset is pushed to the page, which keeps the
       tab bar and the push-to-talk strip above it. */
    private void goImmersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
                c.hide(WindowInsets.Type.statusBars());
                c.show(WindowInsets.Type.navigationBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            goImmersive();
            // Back in front, so the page gets to look again at whatever it was waiting for. The one that
            // matters is the update: the person tapped "Download and install", Android sent them to the
            // unknown-sources screen, they allowed it, and they came back. Without this they land on the
            // app exactly as they left it and have to find the row and press it a second time, which is
            // the moment people decide the update did not work. The page decides - it is the only side
            // that knows the feed - and this only tells it that the window is the person's again.
            if (web != null) {
                try { web.evaluateJavascript("window.__updResumed&&window.__updResumed()", null); } catch (Throwable ignored) {}
            }
        }
    }

    private void pushInsets(int t, int r, int b, int l) {
        if (t == lastT && r == lastR && b == lastB && l == lastL) return;
        lastT = t; lastR = r; lastB = b; lastL = l;
        if (web == null) return;
        web.evaluateJavascript("window.__setInsets&&window.__setInsets(" + t + "," + r + "," + b + "," + l + ")", null);
    }

    /* ---- the bridge the page talks to ------------------------------------- */
    public class Bridge {
        @JavascriptInterface
        public String permissionState(String kind) { return stateOf(kind); }

        @JavascriptInterface
        public void requestPermission(final String kind) {
            final String perm = androidPermission(kind);
            if (perm == null) { pushPerm(kind, "granted"); return; }
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    askedBefore(kind);
                    requestPermissions(new String[]{perm}, REQ_MIC);
                }
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    i.setData(Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { startActivity(i); } catch (Exception e) { /* nothing else to try */ }
                }
            });
        }

        /* the system's own document picker, so he can pick from anywhere on the phone, and a
           persistable grant so the file is still readable after the app is closed and reopened */
        /* screen recording: Android shows its own consent dialog here, every single time,
           because that consent cannot be stored. Then the capture runs in a foreground
           service with a notification that stays visible until it stops. */
        @JavascriptInterface
        public void startScreenCapture(final String title, final String body, final String stop) {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                        /* the permission Android needs before a foreground service may show its
                           own notification - the screen-share one, asked here because this is the
                           moment the person pressed share */
                        requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFY);
                    }
                    MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
                    Intent i = mpm.createScreenCaptureIntent();
                    try { startActivityForResult(i, REQ_CAPTURE); } catch (Exception e) { pushPerm("screen", "blocked"); }
                }
            });
        }

        @JavascriptInterface
        public void stopScreenCapture() {
            Intent i = new Intent(MainActivity.this, ScreenCapture.class);
            i.setAction("com.datum.alhayat.STOP_CAPTURE");
            startService(i);
        }

        @JavascriptInterface
        public void pickFile() {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                    try { startActivityForResult(i, REQ_FILE); } catch (Exception e) { pushPerm("files", "blocked"); }
                }
            });
        }

        /* the push token, when Firebase is compiled in. Reflection because the class only
           exists once google-services.json is present, and the plain build has to stay green. */
        @JavascriptInterface
        public int versionCode() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Throwable e) { return 0; }
        }

        @JavascriptInterface
        public String versionName() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Throwable e) { return ""; }
        }

        /* whether this app may install packages at all. The page asks before it offers a button,
           so a person is never shown a button that can only fail. */
        @JavascriptInterface
        public String updateState() {
            return Updater.needsUnknownSources(MainActivity.this) ? "needsource" : "ready";
        }

        @JavascriptInterface
        public void openUpdateSettings() {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() { Updater.openUnknownSources(MainActivity.this); }
            });
        }

        @JavascriptInterface
        public void checkUpdate(final String feedUrl) {
            /* ONE LINE PER STEP OF THE HANDSHAKE, on the phone's own log. The page drew nothing when the
               check found no newer build on 2.7.8 and 2.7.9 while the same page answers in a browser, so
               the question is which side stopped talking. adb logcat -s AlHayatUpd answers it. */
            android.util.Log.i("AlHayatUpd", "checkUpdate called, feed=" + feedUrl);
            new Thread(new Runnable() {
                @Override public void run() { Updater.check(MainActivity.this, feedUrl); }
            }).start();
        }

        @JavascriptInterface
        public void installUpdate(final String url, final String sha, final long size, final String name) {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() { Updater.request(MainActivity.this, url, sha, size, name); }
            });
        }

    }

    /* ---- permissions, one at a time, at the moment of use -------------------- */
    private static final int REQ_NOTIFY = 9, REQ_MIC = 11, REQ_FILE = 501;

    private SharedPreferences prefs() { return getSharedPreferences("alhayat.perms", MODE_PRIVATE); }
    private void askedBefore(String kind) { prefs().edit().putBoolean("asked." + kind, true).apply(); }
    private boolean wasAsked(String kind) { return prefs().getBoolean("asked." + kind, false); }

    private String androidPermission(String kind) {
        if ("mic".equals(kind)) return Manifest.permission.RECORD_AUDIO;
        return null;
    }

    private String stateOf(String kind) {
        String perm = androidPermission(kind);
        /* files and screen are not runtime permissions: the system picker and the capture consent
           dialog are the permission, and both are asked every time by Android itself */
        if (perm == null) return "granted";
        if (checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) return "granted";
        if (!wasAsked(kind)) return "unknown";
        /* asked before, not granted, and Android will not show the dialog again */
        return shouldShowRequestPermissionRationale(perm) ? "denied" : "blocked";
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        String kind = code == REQ_MIC ? "mic" : null;
        if (kind == null) return;
        String state = (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) ? "granted" : stateOf(kind);
        pushPerm(kind, state);
    }

    /* the updater talks to the page from a worker thread, so every message goes through the UI
       thread before it touches the WebView */
    static void js(final String code) {
        if (live == null || live.web == null) return;
        live.runOnUiThread(new Runnable() {
            @Override public void run() {
                try { live.web.evaluateJavascript(code, null); } catch (Throwable e) {}
            }
        });
    }

    private void pushPerm(String kind, String state) {
        if (web == null) return;
        web.evaluateJavascript("window.__perm&&window.__perm('" + kind + "','" + state + "')", null);
    }

    /* the service reports back through these, on the page's own terms */
    static void screenStarted(String name) {
        if (live != null && live.web != null) {
            live.web.evaluateJavascript("window.__screenStarted&&window.__screenStarted('" + name + "')", null);
        }
    }

    static void screenStopped(String path, long bytes, String error) {
        if (live != null && live.web != null) {
            String js = error == null
                    ? "window.__screenStopped&&window.__screenStopped('" + path + "'," + bytes + ")"
                    : "window.__screenStopped&&window.__screenStopped('',0,'" + error.replace("'", " ") + "')";
            live.web.evaluateJavascript(js, null);
        }
    }

    private void startServer() throws IOException {
        /* a fixed port, because the page's storage (the room this phone is in, the person's
           name) is kept per origin and the origin includes the port: a random port each launch
           would make every launch a brand new room */
        try {
            server = new ServerSocket(8731, 8, InetAddress.getByName("127.0.0.1"));
        } catch (IOException busy) {
            server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
        }
        port = server.getLocalPort();
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                while (true) {
                    try {
                        final Socket c = server.accept();
                        new Thread(new Runnable() {
                            @Override
                            public void run() {
                                serve(c);
                            }
                        }).start();
                    } catch (IOException e) {
                        return;
                    }
                }
            }
        });
        t.setDaemon(true);
        t.start();
    }

    private void serve(Socket c) {
        try {
            InputStream in = c.getInputStream();
            BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
            String line = r.readLine();
            String path = "/";
            if (line != null) {
                String[] parts = line.split(" ");
                if (parts.length > 1) path = parts[1];
            }
            while (true) {
                String h = r.readLine();
                if (h == null || h.length() == 0) break;
            }
            byte[] body = assetFor(path);
            String type = path.endsWith(".webmanifest") ? "application/manifest+json"
                    : path.endsWith(".png") ? "image/png" : "text/html; charset=utf-8";
            String head = "HTTP/1.1 200 OK\r\n"
                    + "Content-Type: " + type + "\r\n"
                    + "Content-Length: " + body.length + "\r\n"
                    + "Cache-Control: no-store\r\n"
                    + "Connection: close\r\n\r\n";
            OutputStream o = c.getOutputStream();
            o.write(head.getBytes("UTF-8"));
            o.write(body);
            o.flush();
            c.close();
        } catch (Exception e) {
            /* a closed socket is not an error worth showing */
        }
    }

    /* the page, the manifest and the icons the manifest points at, out of assets */
    private byte[] assetFor(String path) throws IOException {
        String name = path.startsWith("/") ? path.substring(1) : path;
        if (name.isEmpty() || name.startsWith("r/")) name = "app.html";
        try {
            return readAsset(name);
        } catch (IOException e) {
            return readAsset("app.html");
        }
    }

    private byte[] readAsset(String name) throws IOException {
        InputStream is = getAssets().open(name);
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
        is.close();
        return bo.toByteArray();
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == Updater.REQ_UNKNOWN) {
            /* back from the install switch: finish what he already asked for, do not make him
               find the button again */
            Updater.resume(this);
            return;
        }
        if (code == REQ_CAPTURE) {
            if (result != RESULT_OK || data == null) { pushPerm("screen", "denied"); return; }
            Intent svc = new Intent(this, ScreenCapture.class);
            svc.putExtra("code", result);
            svc.putExtra("data", data);
            svc.putExtra("title", "الحياة بتسجّل شاشتك");
            svc.putExtra("body", "دوس تقفّل التسجيل");
            svc.putExtra("stop", "وقّف");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc); else startService(svc);
            return;
        }
        if (code != REQ_FILE) return;
        if (result != RESULT_OK || data == null || data.getData() == null) {
            web.evaluateJavascript("window.__filePicked&&window.__filePicked('{}')", null);
            return;
        }
        Uri uri = data.getData();
        try {
            getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            prefs().edit().putString("kept." + System.currentTimeMillis(), uri.toString()).apply();
        } catch (Exception e) {
            /* some providers refuse a persistable grant; the file is still usable this session */
        }
        String name = uri.getLastPathSegment() == null ? "file" : uri.getLastPathSegment();
        String payload;
        try {
            java.io.InputStream in = getContentResolver().openInputStream(uri);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n, total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > 8 * 1024 * 1024) break;   /* a phone attachment, not a film */
                bo.write(buf, 0, n);
            }
            in.close();
            payload = "{\"name\":\"" + name.replace("\"", "") + "\",\"bytes\":" + total
                    + ",\"uri\":\"" + uri.toString().replace("\"", "") + "\",\"b64\":\""
                    + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP) + "\"}";
        } catch (Exception e) {
            payload = "{\"name\":\"" + name.replace("\"", "") + "\",\"error\":\"unreadable\"}";
        }
        web.evaluateJavascript("window.__filePicked&&window.__filePicked('" + payload.replace("'", "") + "')", null);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
