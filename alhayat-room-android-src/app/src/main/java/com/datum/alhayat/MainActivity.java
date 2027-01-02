package com.datum.alhayat;

import android.app.Activity;
import android.app.AlertDialog;
import android.Manifest;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.content.ContentValues;
import android.provider.MediaStore;
import android.provider.Settings;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebChromeClient;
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
    /* The app's own screens, built in nativeui/, instead of the page inside a WebView. true is the
       native product; false is the shell that shipped as 1.5.17, kept in the tree so the switch can
       go back if the native screens are not ready. */
    /* 2026-12-17: false. The native screens are a shell - they list subjects and open nothing, because the lesson
       body, the exercise runner and the program window are still the next slice. The page has all of it in the look
       he chose, so the app opens the page it already carries as a bundled asset, offline, against the same server.
       The native track continues with no deadline, and flips back when it can open a lesson.

       FLIPPED ON 2026-12-23, BECAUSE THE REASON IT WAS OFF NO LONGER HOLDS. "Flips back when it can open a
       lesson" was written before the lesson path existed; the tree now carries SubjectsScreen, SubjectScreen,
       CourseScreen and ClassroomScreen, and the emulator smoke photographed the classroom painting the real
       engine inside the app's own header. What was still missing when this was false was the WebView shell's
       whole surface - which is the surface he rejected on 15 December: "فين نسخة الموبايل الحقيقية". Shipping
       the shell while the native screens sat behind a boolean is the one outcome worse than shipping an
       incomplete native app, because the shell is not the app he asked for at all.
       What is still unproved and belongs in the release notes, not in a chat: the classroom engine has no
       interface language of its own, the two-client chat has not been driven on the room's own routes, and
       nothing here has run on a real phone, on a real network, or through an update. */
    /* 2026-12-25, THE OWNER'S ANSWER, IN HIS WORDS: "التصميم دا على طول" - that design, always. The app opens on the
       page's home in the design he approved, and the native room list stops being a screen a student can land on.
       One app, one design, no second composition that exists only on Android. The native screens stay in the tree,
       and are shown in exactly one case: a package whose own bundled page cannot be served at all (see the catch
       below). That is not an offline state - the page lives inside the APK, so a phone with no network still opens
       it - it is a package that cannot read its own assets, and a student who opens that should still reach the room
       rather than get a browser's error page. */
    /* SET BY THE BUILD, AND ONLY A DEBUG BUILD CAN SET IT. -PahNativeUi=true draws the native screens; the
       release build type forces the same field to false in app/build.gradle, and asking for it on a release
       task stops that build with a sentence. So this constant is still a compile-time value - javac folds
       the branch away - but it is no longer a promise in a comment that nobody can test. */
    static final boolean NATIVE_UI = BuildConfig.NATIVE_UI;
    /* the feed the page used to hand to the bridge. On the native path there is no page, so the app
       asks for itself: same feed, same Updater, so it still comes back after updating itself. */
    private static final String FEED_URL = "https://alhayat-room.aethongroup.workers.dev/version.json";
    private com.datum.alhayat.nativeui.NativeRoot nativeRoot;
    private WebView web;
    /* the page's own capture request, held while Android asks the person for the permission it
       needs. A WebView denies getUserMedia by default, and with no handler the refusal happens
       before Android is ever asked - which is why the mic did nothing while RECORD_AUDIO was in
       the dex and the phone's own permission was already granted. */
    private PermissionRequest pendingCapture;
    private ServerSocket server;
    private int port;
    /* why the page could not be served, so the one screen that is not the page can say the true reason */
    private boolean portHeld = false;
    private String room = "";
    /* the last insets handed to the page, so a listener that fires on every layout pass does
       not keep calling into JavaScript with the same four numbers */
    private int lastT = -1, lastR = -1, lastB = -1, lastL = -1;
    private static MainActivity live;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        live = this;
        String path = "/";
        Intent it = getIntent();
        if (it != null && it.getData() != null) {
            String p = it.getData().getPath();
            if (p != null && p.startsWith("/r/")) path = p;
        }
        if (it != null && it.getStringExtra("room") != null) {
            room = it.getStringExtra("room");
            if (room.length() >= 4) path = "/r/" + room;
        }
        if (NATIVE_UI) {
            /* The bars stay hidden and the screens pad themselves by the real inset numbers, the
               same rule the page follows: nothing is drawn under the status or the nav bar. */
            edgeToEdge();
            /* the bundled pages are opened on http://127.0.0.1:<port> and not as file://, so the
               server runs on this path too */
            try {
                startServer();
            } catch (IOException e) {
                /* the screens that need no page still work; the classroom says it cannot open */
            }
            nativeRoot = new com.datum.alhayat.nativeui.NativeRoot(this);
            nativeRoot.setLocalPort(port);
            /* The launch may point a debug build at another room server. A release build ignores it, so a
               shipped APK cannot be sent to a server by whoever starts it. */
            if (BuildConfig.DEBUG && it != null) nativeRoot.setBase(it.getStringExtra("base"));
            /* A debug build may also be launched in a chosen language, so a walk can photograph the
               opening and the screens as an Arabic phone sees them without changing the guest's locale.
               A release build ignores it, the same way it ignores base. */
            if (BuildConfig.DEBUG && it != null && it.getStringExtra("lang") != null) {
                nativeRoot.setLang(it.getStringExtra("lang"));
            }
            /* and a debug build may be pointed at another update feed, so the walk can prove the offer
               without a fixture on production. A release build ignores it, like base and lang. */
            if (BuildConfig.DEBUG && it != null && it.getStringExtra("feed") != null) {
                nativeRoot.setFeed(it.getStringExtra("feed"));
            }
            setContentView(nativeRoot);
            nativeRoot.start();
            /* A NATIVE SCREEN THAT IS NOT WIRED YET, FOR A PICTURE. A screen under review cannot be reached
               through the nav - that is the point of reviewing it first - and a screen nothing can reach
               cannot be photographed. This is a debug-only launch extra, the same shape as base/lang/feed:
               `am start ... --es screen settings` opens that screen in a build that draws native at all.
               A release build ignores it, because the branch it lives in does not exist there. */
            if (BuildConfig.DEBUG && it != null && it.getStringExtra("screen") != null) {
                nativeRoot.openByName(it.getStringExtra("screen"));
            }
            /* the same feed the screen's own line reads, so a harness pointed at its own feed never touches
               production, and a release build reads the one document it always read */
            Updater.check(this, nativeRoot.feedUrl());
            return;
        }
        /* no permission is asked here on purpose: each one is asked at the moment it is used, with
           the app's own reason first. Nothing asks for the notification permission at launch,
           because the only notification this app can post is the screen-share one, and that asks
           at the moment the person starts sharing. */
        try {
            startServer();
        } catch (IOException e) {
            /* NOTHING TO SERVE. The page is the app now, so a package that cannot read its own assets gets the one
               screen that is not the page - and it is still the page's design: the same ground, the same glass card,
               the same accent action, one line that says what happened and the retry. Not a browser error page, and
               not the native screens: a second composition is the thing this build exists to remove. */
            edgeToEdge();
            setContentView(new com.datum.alhayat.nativeui.PageUnavailable(this, portHeld));
            return;
        }
        /* The device probe's gate. Everything worth asserting in this app is page content - does
           opening it put you in the shared document, is there a code field, does a second device
           see the edit - and a WebView with no devtools socket leaves a harness with one blank node
           and nothing to attach to. `am start ... --ez webdebug true` opens the socket.

           IT WAS AN INTENT EXTRA ALONE, AND THAT WAS A HOLE. This activity is exported, so any app
           installed on the phone could start it with the extra and then attach to the socket the
           WebView opened - and the page keeps the session token in localStorage, so that is not a
           debug affordance, it is the student's session handed to whatever else is on the phone.
           The icon, a link, a share and a notification cannot carry a boolean extra, which made the
           surface small; it did not make it closed.

           SO IT IS A COMPILED CONSTANT NOW. BuildConfig.HARNESS is false in every ordinary build,
           including release, and true only in the `harness` build type CI assembles for this gate.
           javac folds `if (false && ...)` and the branch, with its extra name, is not in the shipped
           dex at all - tools/android/no-devtools-in-release.sh reads the dex and refuses a release
           artifact that still carries it. A constant compiled into the artifact cannot be flipped by
           an app on the phone, which is the property a runtime secret would not have had. */
        if (it != null && BuildConfig.HARNESS && it.getBooleanExtra("webdebug", false)) {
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
        web.setWebViewClient(new WebViewClient() {
            /* THE FIRST PUSH IS USUALLY EARLY. The insets arrive during the first layout, which can be
               before the document exists, and evaluateJavascript into a page that is still loading is
               dropped - PRISM measured exactly that on its own shell (--native-sat came back empty and
               its top bar sat 4px from the top on a phone with a 128px cutout). pushInsets() also drops a
               repeat of numbers it has already sent, so a push lost that way was never sent again. Once
               the page is up, the numbers it missed are handed over. */
            @Override public void onPageFinished(WebView v, String url) { repushInsets(); a11yAfterPaint(v); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                /* The page's own console, in the log. Without this override a wrapper installs a
                   WebChromeClient and still swallows every line the page prints, which is how a probe can
                   ask "did you see the tap" and read the silence as "no". Measured across the fleet
                   2026-12-22: the wrappers that carry this line are the ones whose gates can see anything. */
                android.util.Log.i("AlHayatRoom", "console " + m.message()
                        + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
            @Override public void onPermissionRequest(final PermissionRequest request) {
                final String[] res = request.getResources();
                Log.i("AlHayatPerm", "the page asked for " + java.util.Arrays.toString(res));
                java.util.List<String> need = new java.util.ArrayList<>();
                for (String r : res) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)
                            && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
                        need.add(Manifest.permission.RECORD_AUDIO);
                    else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)
                            && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
                        need.add(Manifest.permission.CAMERA);
                }
                if (need.isEmpty()) {
                    Log.i("AlHayatPerm", "page capture granted with no prompt: already held");
                    request.grant(res);
                    return;
                }
                if (pendingCapture != null) { try { pendingCapture.deny(); } catch (Exception e) {} }
                pendingCapture = request;
                requestPermissions(need.toArray(new String[0]), REQ_CAPTURE);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCapture == request) pendingCapture = null;
            }
            /* The page asks for a file; this opens the phone's own picker and hands the answer back. The
               accept type decides what the picker shows, isCaptureEnabled (which is what capture="environment"
               becomes) opens the camera instead of a list, and a multiple-select input keeps every file the
               person chose rather than only the last one. */
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (webFileCallback != null) {
                    /* a previous chooser never answered; dropping its callback would leave the page waiting
                       forever, so the old one is told the person cancelled before this one replaces it */
                    try { webFileCallback.onReceiveValue(null); } catch (Exception e) { }
                }
                webFileCallback = callback;
                String[] accept = params.getAcceptTypes();
                String want = "";
                if (accept != null) {
                    for (String a : accept) {
                        if (a == null || a.trim().isEmpty()) continue;
                        want = a.split(";")[0].trim();
                        if (want.startsWith(".")) want = "";
                        if (!want.isEmpty()) break;
                    }
                }
                boolean multiple = (params.getMode() & FileChooserParams.MODE_OPEN_MULTIPLE) != 0;
                try {
                    if (params.isCaptureEnabled() && (want.isEmpty() || want.startsWith("image/"))) {
                        webCaptureTarget = captureTarget();
                        Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        if (webCaptureTarget != null) {
                            cam.putExtra(MediaStore.EXTRA_OUTPUT, webCaptureTarget);
                            cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        }
                        Log.i("AlHayatPerm", "file chooser: camera, accept=" + (want.isEmpty() ? "*/*" : want));
                        startActivityForResult(cam, REQ_WEB_FILE);
                    } else {
                        webCaptureTarget = null;
                        Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        pick.addCategory(Intent.CATEGORY_OPENABLE);
                        pick.setType(want.isEmpty() ? "*/*" : want);
                        if (multiple) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Log.i("AlHayatPerm", "file chooser: picker, accept=" + (want.isEmpty() ? "*/*" : want)
                                + " multiple=" + multiple);
                        startActivityForResult(pick, REQ_WEB_FILE);
                    }
                    return true;
                } catch (Exception e) {
                    /* nothing could be opened: answer the page with "cancelled" rather than leaving it waiting
                       for a chooser that never came */
                    webFileCallback = null;
                    webCaptureTarget = null;
                    try { callback.onReceiveValue(null); } catch (Exception e2) { }
                    pushPerm("files", "blocked");
                    return false;
                }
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
        watchAccessibility();
        keepTreeWarm(web);
        /* THE MAP IS OFF UNLESS IT IS ASKED FOR. A DOM walk every two seconds and a logcat line with it is a
           cost a student's phone should not pay for a harness's benefit, so it runs only when the app was
           started with --ez pagemap true - which the frames lane does and nothing on a phone does. The
           extra is read at launch, so it cannot be turned on later from outside. */
        if (getIntent() != null && getIntent().getBooleanExtra("pagemap", false)) keepMapFresh(web);
        web.loadUrl("http://127.0.0.1:" + port + path);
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

    /* The last numbers, sent again without the dedupe in pushInsets: used when the page that missed them
       has finished loading. Nothing is sent before a real measurement has arrived (lastT stays -1 until
       the first listener call). */
    private void repushInsets() {
        if (web == null || lastT < 0) return;
        web.evaluateJavascript("window.__setInsets&&window.__setInsets(" + lastT + "," + lastR + "," + lastB + "," + lastL + ")", null);
    }

    /* ---- the bridge the page talks to ------------------------------------- */
    /* THE FOUR KEYS THAT MAKE A PERSON, KEPT BY THE PACKAGE AND NOT BY AN ORIGIN.
       The page mirrors them through this bridge (alhayat-room/app/app.js:91-101) and reads them back at boot
       (app.js:104-117), because localStorage belongs to an origin and the page's origin is 127.0.0.1 plus a port.
       The page has done its half since 2026-12-25, with his words quoted above it - «البرنامج لما اسجل مرة يبق خلاص
       التسجيل تتحفظ مش لازم ادخل اسجل تاني» - and the bridge it calls did not exist: keep and kept were absent, the
       page's `typeof n.keep === "function"` guard skipped, and the try/catch swallowed it, so the safety net was a
       no-op in the APK. Measured 2026-12-30 by reading both halves, not by inference.
       ONLY THESE FOUR NAMES ARE KEPT. A bridge that stores any key a page hands it is an unbounded store in the
       app's preferences; the page has exactly four it cannot afford to lose, so the list is closed here. */
    private static final java.util.Set<String> KEEP_KEYS = new java.util.HashSet<>(java.util.Arrays.asList(
            "ah.token", "ah.name", "ah.pic", "ah.picAt"));
    private static final String KEEP_PREFS = "alhayat-kept";

    public class Bridge {
        @JavascriptInterface
        public void keep(final String k, final String v) {
            if (k == null || !KEEP_KEYS.contains(k)) return;
            getSharedPreferences(KEEP_PREFS, MODE_PRIVATE).edit().putString(k, v == null ? "" : v).apply();
        }

        @JavascriptInterface
        public String kept(final String k) {
            if (k == null || !KEEP_KEYS.contains(k)) return "";
            return getSharedPreferences(KEEP_PREFS, MODE_PRIVATE).getString(k, "");
        }

        /* A KEPT COPY THAT SURVIVES A SIGN-OUT WOULD SIGN HIM BACK IN AT THE NEXT LAUNCH, which is worse than the
           bug this bridge fixes: the page calls forget for each of the four from signOut(). */
        @JavascriptInterface
        public void forget(final String k) {
            if (k == null || !KEEP_KEYS.contains(k)) return;
            getSharedPreferences(KEEP_PREFS, MODE_PRIVATE).edit().remove(k).apply();
        }

        /* THE CLIPBOARD, SO A CODE BLOCK CAN BE COPIED ON THE PHONE. The page's copyText asks this
           bridge first and falls back to the WebView's own clipboard only when it answers false. Android
           13 and later show its own confirmation chip for a clipboard write; that is the system telling
           the person the copy landed, and it is not something this shell should try to suppress. */
        @JavascriptInterface
        public boolean copy(final String text) {
            if (text == null) return false;
            try {
                final ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) return false;
                MainActivity.this.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        try { cm.setPrimaryClip(ClipData.newPlainText("Al-Hayat", text)); }
                        catch (Exception e) { Log.w("AlHayat", "copy: " + e); }
                    }
                });
                return true;
            } catch (Exception e) { Log.w("AlHayat", "copy: " + e); return false; }
        }

        @JavascriptInterface
        public String permissionState(String kind) { return stateOf(kind); }

        @JavascriptInterface
        public void requestPermission(final String kind) {
            final String perm = androidPermission(kind);
            if (perm == null) { pushPerm(kind, "granted"); return; }
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    askedBefore(kind);
                    /* which kind this dialog was raised for. One request code served every runtime
                       permission and the reply was hardcoded to "mic", so a camera grant came back to the
                       page as a microphone one and a camera refusal as a microphone refusal. */
                    pendingPermKind = kind;
                    requestPermissions(new String[]{perm}, REQ_MIC);
                }
            });
        }

        /* SCREEN RECORDING, WHICH THIS SHELL NOW HAS. Android's WebView implements no getDisplayMedia, so the
           room's share button could only ever fail there; this is the feature under it. Android asks its own
           consent question every time, the notification stays up for the whole capture, and the MP4 lands in
           Movies/Al-Hayat, where the composer's attach button - the picker this shell now answers - finds it. */
        @JavascriptInterface public String recordState() { return ScreenRecord.running() ? "on" : "off"; }

        @JavascriptInterface public void startRecord() {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        /* the notification is how Android requires a capture to announce itself, so the
                           permission for it is asked here, at the moment of use, and never at launch */
                        if (Build.VERSION.SDK_INT >= 33
                                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                            /* ASKED FIRST, AND WAITED FOR. The consent dialog used to be raised in the
                               same breath as this request, so two system dialogs were open at once and
                               whichever arrived second was drawn behind the first. The consent now follows
                               this answer, in onRequestPermissionsResult. */
                            requestPermissions(new String[]{ "android.permission.POST_NOTIFICATIONS" }, REQ_NOTIFY);
                            return;
                        }
                        openCaptureConsent();
                    } catch (Exception e) {
                        Log.w("AlHayat", "record intent: " + e);
                        screenRecord("failed", "", 0);
                    }
                }
            });
        }

        /* THE RECORDING HE JUST MADE, TO WHEREVER HE WANTS IT. The room's chat takes images, audio, PDF and
           plain text up to 2 MiB and does not take video yet, so a finished recording is handed to Android's
           own share sheet - the same gesture he uses for everything else on the phone. */
        /* A FILE FROM THE CODE SECTION, TO ANDROID'S OWN SHARE SHEET. The page keeps every file in one localStorage
           value, so this is the only way one reaches another app: write it into this app's cache/share, hand the sheet
           a content:// URI for it, and let the person pick where it goes. The name is reduced to one path segment by
           ShareProvider, so nothing in it can climb out of that directory. */
        @JavascriptInterface public void shareText(final String name, final String text) {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        String n = ShareProvider.safe(name);
                        java.io.File f = new java.io.File(ShareProvider.dir(MainActivity.this), n);
                        java.io.FileOutputStream out = new java.io.FileOutputStream(f);
                        try { out.write((text == null ? "" : text).getBytes("UTF-8")); } finally { out.close(); }
                        android.net.Uri u = ShareProvider.uriFor(MainActivity.this, n);
                        android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
                        send.setType(ShareProvider.mimeOf(MainActivity.this, u));
                        send.putExtra(android.content.Intent.EXTRA_STREAM, u);
                        send.putExtra(android.content.Intent.EXTRA_TITLE, n);
                        send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(android.content.Intent.createChooser(send, n));
                        Log.i("AlHayatShare", "shared " + n + " (" + f.length() + " bytes) as " + u);
                    } catch (Exception e) {
                        Log.w("AlHayat", "share text: " + e);
                        Log.i("AlHayatShare", "could not share " + name + ": " + e);
                    }
                }
            });
        }

        @JavascriptInterface public void shareRecording() {
            final String where = prefs().getString("lastRecord", "");
            if (where == null || where.isEmpty()) { screenRecord("failed", "", 0); return; }
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("video/mp4");
                        send.putExtra(Intent.EXTRA_STREAM, Uri.parse(where));
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(send, "ابعت التسجيل"));
                    } catch (Exception e) {
                        Log.w("AlHayat", "record share: " + e);
                    }
                }
            });
        }

        @JavascriptInterface public void stopRecord() {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(MainActivity.this, ScreenRecord.class);
                        i.setAction(ScreenRecord.ACTION_STOP);
                        startService(i);
                    } catch (Exception e) {
                        Log.w("AlHayat", "record stop: " + e);
                        screenRecord("failed", "", 0);
                    }
                }
            });
        }

        /* What this shell can actually capture. The page asks before it draws a control that would lie.
           Screen said "no" while the shell had no recorder, because Android's WebView implements no
           getDisplayMedia at all; it says "yes" now, because the shell records through MediaProjection
           and the page's control starts that instead of a call that could only fail. */
        @JavascriptInterface
        public String canCapture(String what) {
            if ("screen".equals(what)) return "yes";
            if ("mic".equals(what) || "camera".equals(what)) return "yes";
            return "no";
        }

        /* A tap on something this shell cannot do opens it where it can be done. Chrome has
           getDisplayMedia and its own consent dialog; the room is the same account there. */
        @JavascriptInterface
        public void openUrl(final String url) {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Exception e) { Log.w("AlHayat", "openUrl: " + e); }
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
        /* The status strip's one device reading. -1 means "no answer", which the page draws as nothing
           rather than as a full battery. */
        @JavascriptInterface
        public int batteryPct() {
            try {
                Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                if (b == null) return -1;
                int level = b.getIntExtra("level", -1);
                int scale = b.getIntExtra("scale", -1);
                if (level < 0 || scale <= 0) return -1;
                return Math.round(level * 100f / scale);
            } catch (Throwable e) { return -1; }
        }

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

        /* Nothing installs unless a person pressed the button. The page arms this from the click itself,
           and installUpdate refuses anything that was not armed within the last minute - so a page that
           decides on its own to install, or a stale banner that survives a relaunch, cannot replace the
           app. The window is short because an armed install that waits is not a press any more. */
        private long armedAt = 0;

        @JavascriptInterface
        public void armUpdate() { armedAt = System.currentTimeMillis(); }

        @JavascriptInterface
        public boolean isArmed() { return System.currentTimeMillis() - armedAt < 60000; }

        @JavascriptInterface
        public void checkUpdate(final String feedUrl) {
            new Thread(new Runnable() {
                @Override public void run() { Updater.check(MainActivity.this, feedUrl); }
            }).start();
        }

        @JavascriptInterface
        public void installUpdate(final String url, final String sha, final long size, final String name) {
            if (!isArmed()) {
                MainActivity.js("window.__upd&&window.__upd('failed','install','notarmed')");
                return;
            }
            armedAt = 0;
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() { Updater.request(MainActivity.this, url, sha, size, name); }
            });
        }

    }

    /* WHERE A CAMERA PHOTO GOES. The camera writes to a Uri the caller supplies; without one it only returns a
       thumbnail in the extras, which is nothing a page can attach. The app declares no provider of its own and
       carries no androidx, so the target is a MediaStore row: the system camera can write it, the page can read
       it back through the same content:// Uri, and nothing is written anywhere the app has to clean up. */
    private Uri captureTarget() {
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, "alhayat-" + System.currentTimeMillis() + ".jpg");
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            return getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        } catch (Throwable t) {
            return null;
        }
    }

    /* ---- permissions, one at a time, at the moment of use -------------------- */
    private static final int REQ_NOTIFY = 9, REQ_MIC = 11, REQ_FILE = 501, REQ_CAPTURE = 91, REQ_WEB_FILE = 502, REQ_SCREEN = 77;

    /* THE PAGE'S OWN <input type="file">, WHICH NOTHING WAS ANSWERING. Measured 2026-12-25: alhayat-room/app/
       chat.js renders <input type="file" id="ahPickFile">, <input type="file" id="ahPickImage" accept="image/*">
       and <input type="file" id="ahPickCam" accept="image/*" capture="environment">, and app.js renders
       <input type="file" id="picFile" accept="image/*">. A WebView with no onShowFileChooser override drops all
       of them without a word, which is why picking files, folders, photos and taking a photo had never worked
       in the app while every browser did it. The callback is held here until the picker answers. */
    private ValueCallback<Uri[]> webFileCallback;
    private Uri webCaptureTarget;
    /* which runtime permission the dialog now on screen was raised for: the reply arrives with a shared
       request code and nothing else says whose answer it is */
    private String pendingPermKind;

    private SharedPreferences prefs() { return getSharedPreferences("alhayat.perms", MODE_PRIVATE); }
    private void askedBefore(String kind) { prefs().edit().putBoolean("asked." + kind, true).apply(); }
    private boolean wasAsked(String kind) { return prefs().getBoolean("asked." + kind, false); }

    private String androidPermission(String kind) {
        if ("mic".equals(kind)) return Manifest.permission.RECORD_AUDIO;
        /* THE CAMERA IS A RUNTIME PERMISSION TOO, AND IT WAS MISSING FROM THIS LIST UNTIL 2026-12-26.
           A null from this function is read as "granted" by stateOf, so the page was told the camera was
           granted before it had ever been asked, and its first-open loop - which only asks when the state
           reads "unknown" - skipped the camera entirely while asking for the microphone. The camera prompt
           did still appear, but only later, from the WebView's own capture request on first use. */
        if ("camera".equals(kind)) return Manifest.permission.CAMERA;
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
        if (code == REQ_CAPTURE && pendingCapture != null) {
            boolean all = results.length > 0;
            for (int r : results) if (r != PackageManager.PERMISSION_GRANTED) all = false;
            Log.i("AlHayatPerm", "page capture " + (all ? "granted" : "denied")
                    + " for " + java.util.Arrays.toString(perms));
            try { if (all) pendingCapture.grant(pendingCapture.getResources()); else pendingCapture.deny(); }
            catch (Exception e) { Log.w("AlHayat", "page capture: " + e); }
            pendingCapture = null;
            /* the page's capture request can be for the microphone, the camera or both, so both states go
               back rather than the microphone's alone, which is what used to be sent whatever was asked */
            pushPerm("mic", stateOf("mic"));
            pushPerm("camera", stateOf("camera"));
            return;
        }
        if (code == REQ_NOTIFY) {
            /* THE ANSWER NOBODY READ. It was requested and the result dropped on the floor: no branch
               matched it, so nothing recorded whether the phone would show the capture notification. A
               refusal does not stop a recording - Android runs the service either way - but it means the
               phone shows nothing while the screen is being captured, which from where the person stands is
               the same as the button doing nothing. Written down here, and the consent follows it. */
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            Log.i("AlHayatPerm", "notifications: " + (granted ? "granted" : "denied") + " (asked at record time)");
            openCaptureConsent();
            return;
        }
        String kind = code == REQ_MIC ? pendingPermKind : null;
        pendingPermKind = null;
        if (kind == null) return;
        String state = (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) ? "granted" : stateOf(kind);
        pushPerm(kind, state);
    }

    /* the system's own screen-capture consent, which is the permission for a recording: asked every single
       time it is used, remembered by nothing, and the only thing that turns a tap on record into a capture */
    private void openCaptureConsent() {
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            startActivityForResult(mpm.createScreenCaptureIntent(), REQ_SCREEN);
        } catch (Exception e) {
            Log.w("AlHayat", "record intent: " + e);
            Log.i("AlHayatPerm", "screen: the consent dialog could not be raised - " + e);
            screenRecord("failed", "", 0);
        }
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

    /* the recorder reports from a worker thread; js() is the one door into the page, and it hops to the UI thread */
    static void screenRecord(final String state, final String where, final long bytes) {
        js("window.__screenRecord&&window.__screenRecord('" + state + "','"
                + (where == null ? "" : where) + "'," + bytes + ")");
    }

    private void pushPerm(String kind, String state) {
        /* EVERY ANSWER GOES TO THE LOG AS WELL AS TO THE PAGE. Until 2026-12-26 it went to the page only,
           so "which permissions work in the app" could not be answered from a log at all: the one place the
           answer existed was inside a page that a test can only read by rendering it. */
        Log.i("AlHayatPerm", kind + ": " + state);
        if (web == null) return;
        web.evaluateJavascript("window.__perm&&window.__perm('" + kind + "','" + state + "')", null);
    }

    /* THE PAGE IS PAINTED AND STILL INVISIBLE TO EVERYTHING BUT AN EYE.
       Measured 2026-12-26 on the shipped 1.5.254, run 51954161528: the entry screen is fully drawn - the mark,
       the note, both fields, the button, the credit line - and uiautomator's dump of the same moment is four
       nodes: the window, a LinearLayout, android:id/content, and android.webkit.WebView with NAF="true" and no
       children at all. Forty-five dumps over ninety seconds said the same thing, and the picture proves the
       pixels were there.
       IMPORTANT_FOR_ACCESSIBILITY_YES is already set on this view (line above) and it is in the shipped APK -
       checked in its classes.dex - so that setting is necessary and not sufficient. A WebView builds its
       accessibility tree when the accessibility layer is switched on, and a client can switch it on after the
       page has finished loading, which is exactly what a dump taken at launch does. Nothing in this app told
       the page that a client had arrived, so the tree it never built was never asked for again.
       So: the state is written to logcat by name on every page finish, and when a client is present the page is
       told its content changed, which is what makes chromium build the tree it has not built yet. */
    private void a11yAfterPaint(final WebView v) {
        try {
            final android.view.accessibility.AccessibilityManager am =
                    (android.view.accessibility.AccessibilityManager) getSystemService(ACCESSIBILITY_SERVICE);
            final boolean on = am != null && am.isEnabled();
            android.util.Log.i("AlHayatA11y", "page finished: managerEnabled=" + on
                    + " touchExploration=" + (am != null && am.isTouchExplorationEnabled())
                    + " importantForAccessibility=" + v.isImportantForAccessibility()
                    + " nodeProvider=" + (v.getAccessibilityNodeProvider() != null));
            if (on) publishTree(v, "page finished");
        } catch (Throwable t) {
            android.util.Log.w("AlHayatA11y", "could not report the accessibility state: " + t);
        }
    }

    /* THE TREE, ASKED FOR IN THE ORDER THAT MAKES IT APPEAR, AND CHECKED WHEN IT CAN HAVE APPEARED.

       Measured 2026-12-26, run 51963311254: the page finished with the manager off, the client arrived
       afterwards, the app told the view it was important and sent it a content-changed event - and the
       provider was still null, read inside the same runnable that had just asked for it. Two things were
       wrong with that, and both are here.

       ONE: the read was in the wrong moment. Chromium builds its provider on the next traversal of the
       view root, not inside the call that asks for it, so a check made immediately afterwards reports
       null whether or not the tree is on its way. So this asks, then looks again at 150ms, at 800ms and
       at 2.5s, and says which attempt produced it. A single sample taken too early is how "the tree is
       never published" became a conclusion that the next run would have disproved.

       TWO: a content-changed event is not a request to build. The sequence that does make a WebView
       re-create its provider is the one below: take the view out of the accessibility tree and put it
       back (that invalidates the cached provider), ask it for a node info (that is what makes chromium
       answer), then announce a window-state change, which is the event a screen reader rebuilds from.
       Nothing here is a guess about the page; every step is a framework call on the view. */
    private void publishTree(final WebView v, final String why) {
        final int[] tries = { 150, 800, 2500 };
        v.post(new Runnable() {
            @Override public void run() {
                try {
                    v.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                    v.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
                    android.view.accessibility.AccessibilityNodeInfo info =
                            android.view.accessibility.AccessibilityNodeInfo.obtain();
                    v.onInitializeAccessibilityNodeInfo(info);
                    info.recycle();
                    v.requestLayout();
                    v.invalidate();
                    v.sendAccessibilityEvent(android.view.accessibility.AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED);
                    v.sendAccessibilityEvent(
                            android.view.accessibility.AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED);
                } catch (Throwable t) {
                    android.util.Log.w("AlHayatA11y", "could not ask for the tree: " + t);
                }
                for (final int ms : tries) {
                    v.postDelayed(new Runnable() {
                        @Override public void run() {
                            boolean got = false;
                            try { got = v.getAccessibilityNodeProvider() != null; } catch (Throwable t) { }
                            android.util.Log.i("AlHayatA11y", "tree " + (got ? "published" : "still absent")
                                    + " at " + ms + "ms after " + why
                                    + ": nodeProvider=" + got
                                    + " importantForAccessibility=" + v.isImportantForAccessibility());
                        }
                    }, ms);
                }
            }
        });
    }

    /* AND WHEN THE CLIENT ARRIVES LATER, THE PAGE IS TOLD THEN. This is the path a launch-time dump takes: the
       page finishes loading while nothing is watching, the service connects a moment later, and the tree that
       was never built is never asked for. The listener is the one place that can see that happen. */
    /* THE TREE IS LET GO BETWEEN CLIENTS, SO IT IS ASKED FOR ON A CLOCK AND SAID OUT LOUD.
       Measured 2027-01-01 on the shipped 1.5.355, run 53208946398: the door's dump at 22:28 carried the whole
       page - the note, the button, the credit line, the licence - and every dump from 22:32 to 22:44, on the
       same screen with the same pixels (the frames prove the pixels never moved), carried one string: the app's
       own header. Nothing between those moments asked the view for its tree again. The page-finish nudge had
       been spent, and the client-state listener above never fired, because a uiautomator dump connects without
       switching the manager's own state. So chromium let the tree go, and the client that arrived afterwards
       found a WebView with no children - which is a reader seeing the app's name and nothing else, and is
       exactly what a screen reader would have seen too.
       So the ask is on a clock rather than once, and the tree chromium builds is written to logcat BY CONTENT:
       a run can then read whether the page reached the tree instead of inferring it from a non-null provider. */
    private void keepTreeWarm(final WebView v) {
        final android.os.Handler h = new android.os.Handler(getMainLooper());
        h.postDelayed(new Runnable() {
            @Override public void run() {
                try {
                    android.view.accessibility.AccessibilityManager am =
                            (android.view.accessibility.AccessibilityManager) getSystemService(ACCESSIBILITY_SERVICE);
                    if (am != null && am.isEnabled() && v.isAttachedToWindow() && v.isShown()) {
                        v.sendAccessibilityEvent(
                                android.view.accessibility.AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED);
                        reportTree(v);
                    }
                } catch (Throwable t) {
                    android.util.Log.w("AlHayatA11y", "warm tick failed: " + t);
                }
                h.postDelayed(this, 1200);
            }
        }, 1200);
    }

    /* WHAT THE TREE CARRIES, IN WORDS. A provider that exists and a provider that carries the page look the
       same to every check this app had, and only the second one is the fix. The count and the first strings
       are the difference, and they are printed when they change rather than every tick. */
    private String lastTreeReport = "";
    private void reportTree(final WebView v) {
        v.postDelayed(new Runnable() {
            @Override public void run() {
                String s;
                try {
                    android.view.accessibility.AccessibilityNodeProvider p = v.getAccessibilityNodeProvider();
                    if (p == null) {
                        s = "no provider";
                    } else {
                        android.view.accessibility.AccessibilityNodeInfo r = p.createAccessibilityNodeInfo(
                                android.view.accessibility.AccessibilityNodeProvider.HOST_VIEW_ID);
                        if (r == null) {
                            s = "provider with no root";
                        } else {
                            int n = r.getChildCount();
                            StringBuilder sb = new StringBuilder(n + " children");
                            for (int i = 0; i < n && i < 12; i++) {
                                android.view.accessibility.AccessibilityNodeInfo c = null;
                                /* the framework resolves a virtual child through the provider that made it, so
                                   this is the page's own node and not a copy; getChildId is not on every
                                   compileSdk this project builds with, and getChild is on all of them */
                                try { c = r.getChild(i); } catch (Throwable ignored) { }
                                if (c == null) continue;
                                CharSequence t = c.getText() != null ? c.getText() : c.getContentDescription();
                                if (t != null && t.length() > 0) {
                                    String one = t.toString().replace('\n', ' ');
                                    sb.append(" | ").append(one.length() > 28 ? one.substring(0, 28) : one);
                                }
                            }
                            s = sb.toString();
                        }
                    }
                } catch (Throwable t) {
                    s = "unreadable: " + t;
                }
                if (!s.equals(lastTreeReport)) {
                    lastTreeReport = s;
                    android.util.Log.i("AlHayatA11y", "the tree the page built: " + s);
                }
            }
        }, 250);
    }

    /* THE PAGE SAYS WHERE ITS OWN CONTROLS ARE, AND THE APP WRITES IT DOWN.
       Why this exists beside the accessibility tree: a screen reader is a client that stays connected, so the
       page's tree is built once and kept - that is the fix above, and it is for people. A harness connects,
       reads once and leaves; chromium needs two to three seconds to serialise this page, so a one-shot dump
       reads a tree that has not arrived (measured 2027-01-02, run 53214984933: rich at 23:20:19 and 23:22:33,
       one string at every tap attempt between). The harness is not the product, so it does not get to weaken
       the product's tree; it gets a measurement instead. Every two seconds the page is asked for its own
       visible controls and their boxes, in physical pixels, and the answer goes to logcat with the WebView's
       own origin on the screen. A tap taken from that is the page's own layout at that moment, not a guessed
       coordinate, and it does not depend on any accessibility client at all. */
    private static final String MAP_JS =
        "(function(){try{var o=[],els=document.querySelectorAll('button,a,input,textarea,[data-go],[data-act],[role=button]'),"
      + "dpr=window.devicePixelRatio||1,i,el,r,cs,t;"
      + "for(i=0;i<els.length&&o.length<80;i++){el=els[i];r=el.getBoundingClientRect();"
      + "if(r.width<8||r.height<8||r.bottom<0||r.top>(window.innerHeight||0))continue;"
      + "cs=window.getComputedStyle(el);if(cs.visibility==='hidden'||cs.display==='none'||cs.opacity==='0')continue;"
      + "t=(el.getAttribute('aria-label')||el.textContent||el.placeholder||el.value||'').replace(/\\s+/g,' ').trim();"
      + "if(!t)continue;"
      + "o.push([t.slice(0,40),Math.round((r.left+r.width/2)*dpr),Math.round((r.top+r.height/2)*dpr)]);}"
      + "var hd=document.querySelector('#view .hd'),h1=hd?hd.querySelector('h1'):null,g={};"+ "if(hd){var a=hd.getBoundingClientRect();g.hdT=Math.round(a.top);g.hdB=Math.round(a.bottom);}"+ "if(h1){var b=h1.getBoundingClientRect();g.h1T=Math.round(b.top);g.h1B=Math.round(b.bottom);g.h1Name=(h1.textContent||'').trim().slice(0,30);}"
      + "return JSON.stringify({w:window.innerWidth,h:window.innerHeight,dpr:dpr,c:o,g:g});}catch(e){return JSON.stringify({err:String(e)});}})()";

    private void keepMapFresh(final WebView v) {
        final android.os.Handler h = new android.os.Handler(getMainLooper());
        h.postDelayed(new Runnable() {
            @Override public void run() {
                try {
                    if (v.isAttachedToWindow() && v.isShown()) {
                        final int[] loc = new int[2];
                        v.getLocationOnScreen(loc);
                        final String origin = loc[0] + "," + loc[1];
                        v.evaluateJavascript(MAP_JS, new android.webkit.ValueCallback<String>() {
                            @Override public void onReceiveValue(String json) {
                                android.util.Log.i("AlHayatMap", "origin=" + origin + " map=" + json);
                            }
                        });
                    }
                } catch (Throwable t) {
                    android.util.Log.w("AlHayatMap", "map tick failed: " + t);
                }
                h.postDelayed(this, 2000);
            }
        }, 2000);
    }

    private void watchAccessibility() {
        try {
            final android.view.accessibility.AccessibilityManager am =
                    (android.view.accessibility.AccessibilityManager) getSystemService(ACCESSIBILITY_SERVICE);
            if (am == null) { android.util.Log.w("AlHayatA11y", "no accessibility manager on this device"); return; }
            am.addAccessibilityStateChangeListener(
                    new android.view.accessibility.AccessibilityManager.AccessibilityStateChangeListener() {
                @Override public void onAccessibilityStateChanged(boolean enabled) {
                    android.util.Log.i("AlHayatA11y", "accessibility client state changed: enabled=" + enabled);
                    final WebView v = web;
                    if (!enabled || v == null) return;
                    /* the same routine, for the same reason: the client arriving late is the case this
                       was written for, and the check has to happen after the traversal, not inside it */
                    android.util.Log.i("AlHayatA11y", "a client arrived after the paint");
                    publishTree(v, "a client arrived after the paint");
                }
            });
        } catch (Throwable t) {
            android.util.Log.w("AlHayatA11y", "could not watch the accessibility state: " + t);
        }
    }

    private void startServer() throws IOException {
        /* a fixed port, because the page's storage (the room this phone is in, the person's
           name, the account, the picture) is kept per origin and the origin includes the port: a
           random port each launch would make every launch a brand new person, signed out.

           AND A BUSY PORT IS NOT AN ANSWER. Measured 2026-12-25: this fell straight through to a
           random port when 8731 was taken, and 8731 is taken for a moment after the app replaces
           itself - the old process is still holding it when the new one starts. That is exactly the
           launch after an update, so the origin changed, the storage was empty, and the student was
           shown the sign-in form again as if he had never registered. It waits for the port now: an
           update is a few hundred milliseconds of overlap, and two seconds of waiting costs less than
           a registration. Only a port still held after that falls back, and it says so in logcat so
           the case is visible instead of silent. */
        /* THE HOLDER IS USUALLY OURSELVES. The one launch this matters on is the launch after the app replaces itself,
           and there the process holding 8731 is the copy that just installed the update and is still shutting down. It
           lets go on its own in a moment, so a short wait is the wrong shape: the app would refuse at the worst moment
           and call it "another copy is running" when the truth is "the copy you just replaced is still closing".
           So the wait is generous - ten seconds - and the wait itself is logged by name, once a second, so a run can see
           whether the port was let go or never moved. What this cannot do is tell whose process it is: reading another
           process's sockets needs a visibility this app does not have, so it does not pretend to. The wording is
           therefore the one that covers both cases without accusing anybody of running two copies. */
        long deadline = System.currentTimeMillis() + 10000;
        long start = System.currentTimeMillis();
        while (true) {
            try {
                server = new ServerSocket(8731, 8, InetAddress.getByName("127.0.0.1"));
                break;
            } catch (IOException busy) {
                long waited = System.currentTimeMillis() - start;
                if (waited % 1000 < 130) android.util.Log.i("AlHayatPort", "8731 is held; waiting, " + waited + "ms so far");
                if (System.currentTimeMillis() > deadline) {
                    /* A DIFFERENT PORT IS NOT A FALLBACK, IT IS A NEW EMPTY ACCOUNT. The page's storage belongs to its
                       origin and the origin carries the port, so starting on another port is starting as somebody who has
                       never registered - the exact thing he told us never to do. So there is no fallback: the app says on
                       the screen that it cannot start its own page, and offers the retry. Loud and stuck beats quiet and
                       wrong. */
                    android.util.Log.w("AlHayatPort", "8731 is still held after 10s; refusing to start on another port, which would be a new origin and an empty account");
                    portHeld = true;
                    throw new IOException("127.0.0.1:8731 is held");
                }
                try { Thread.sleep(120); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); }
            }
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
            Log.i("AlHayatRoomSession", "request " + path);
            if (path.startsWith("/__session")) {
                /* THE SESSION BOOTSTRAP. The shell keeps its account in the "ah" preferences and the bundled
                   page keeps its own under the same names in localStorage, so a page opened from a signed-in
                   app started empty and drew its own door - measured 2026-12-25, where the code screen asked
                   a student who was already in to sign in again. This document is served from the page's own
                   origin, writes the session, and replaces itself with the page: no reload, no race with the
                   page's own scripts, nothing that depends on which document finished first. */
                byte[] doc = sessionDoc(path).getBytes("UTF-8");
                OutputStream so = c.getOutputStream();
                so.write(("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: "
                        + doc.length + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
                so.write(doc);
                so.flush();
                c.close();
                return;
            }
            byte[] body = assetFor(path);
            if (body == null) {
                /* A MISSING FILE IS A 404, NOT THE PAGE. Answering every unknown path with app.html is how a
                   missing content.js reached the page as HTML and died as "Unexpected token '<'" - a silent
                   wrong answer instead of one the page could see and report. */
                OutputStream o = c.getOutputStream();
                o.write(("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
                o.flush();
                c.close();
                return;
            }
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

    /* The bootstrap the WebView loads first. Same origin as the page, so the storage it writes is the storage
       the page reads; the account comes from the shell's own preferences, the room from the caller (which is
       the base the shell itself talks to), and the destination is a path inside this app - never a URL that
       could leave it. */
    /* Every value the bootstrap carries travels percent-encoded: ASCII only, no quotes and no backslashes to
       escape into a JavaScript string literal, and decodeURIComponent gives it back byte for byte. */
    private static String enc(String v) {
        if (v == null) return "";
        try { return java.net.URLEncoder.encode(v, "UTF-8"); } catch (Exception e) { return ""; }
    }

    private String sessionDoc(String path) {
        String to = "/app.html";
        String room = BuildConfig.ROOM_BASE;
        int q = path.indexOf('?');
        if (q >= 0) {
            for (String kv : path.substring(q + 1).split("&")) {
                int eq = kv.indexOf('=');
                if (eq < 0) continue;
                String k = kv.substring(0, eq);
                String v = "";
                try { v = java.net.URLDecoder.decode(kv.substring(eq + 1), "UTF-8"); } catch (Exception ignored) { }
                if ("to".equals(k)) to = v;
                if ("room".equals(k) && !v.isEmpty()) room = v;
            }
        }
        if (!to.startsWith("/") || to.startsWith("//")) to = "/app.html";
        SharedPreferences ah = getSharedPreferences("ah", MODE_PRIVATE);
        String token = ah.getString("ah.token", "");
        String name = ah.getString("ah.name", "");
        Log.i("AlHayatRoomSession", "bootstrap tokenLen=" + (token == null ? -1 : token.length())
                + " name=" + (name == null ? "" : name) + " room=" + room + " to=" + to);
        return "<!doctype html><meta charset=\"utf-8\"><title>session</title><script>"
                + "(function(){var o=[];try{"
                + "var t=decodeURIComponent('" + enc(token) + "'),"
                + "n=decodeURIComponent('" + enc(name) + "'),"
                + "r=decodeURIComponent('" + enc(room) + "');"
                + "localStorage.setItem('ah.token',JSON.stringify(t));"
                + "localStorage.setItem('ah.name',JSON.stringify(n));"
                + "localStorage.setItem('ah.room',JSON.stringify(r));"
                + "o.push('w=ok');"
                + "o.push('p='+(function(){try{return JSON.parse(localStorage.getItem('ah.name'))===n?'json-ok':'json-mismatch';}catch(e){return 'json-throw';}})());"
                + "o.push('tl='+String(localStorage.getItem('ah.token')||'').length);"
                + "}catch(e){o.push('err='+(e&&e.name?e.name:'?'));}"
                + "o.push('u='+encodeURIComponent(location.origin));"
                + "try{new Image().src='/__beacon?'+o.join('&');}catch(e){}"
                + "location.replace(" + org.json.JSONObject.quote(to) + ");})();"
                + "</script>";
    }

    /* the page, the manifest and the icons the manifest points at, out of assets */
    private byte[] assetFor(String path) throws IOException {
        String name = path.startsWith("/") ? path.substring(1) : path;
        if (name.isEmpty() || name.startsWith("r/")) name = "app.html";
        try {
            return readAsset(name);
        } catch (IOException e) {
            /* Paths with no extension keep the page: the page's own routes are bare words. Anything that names
               a file gets null, which the caller answers with a 404 rather than with the page. */
            if (name.lastIndexOf('.') > name.lastIndexOf('/')) return null;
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
        if (code == REQ_SCREEN) {
            /* the system's own consent answer. Denied is an answer, not an error: the page is told, and
               nothing is recorded. */
            if (result == RESULT_OK && data != null) {
                try {
                    Intent svc = new Intent(this, ScreenRecord.class);
                    svc.putExtra("code", result);
                    svc.putExtra("data", data);
                    if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc); else startService(svc);
                } catch (Exception e) {
                    Log.w("AlHayat", "record service: " + e);
                    screenRecord("failed", "", 0);
                }
            } else {
                screenRecord("denied", "", 0);
            }
            return;
        }
        if (code == REQ_WEB_FILE) {
            /* THE PAGE'S ANSWER, NOT THE BRIDGE'S. A picker that returns several files hands them back in a
               ClipData; one file comes back in getData(); a camera capture comes back in neither, because the
               camera was told where to write and the file is already at that Uri. */
            ValueCallback<Uri[]> cb = webFileCallback;
            webFileCallback = null;
            Uri[] out = null;
            if (result == RESULT_OK) {
                if (data != null && data.getClipData() != null) {
                    android.content.ClipData clip = data.getClipData();
                    out = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) out[i] = clip.getItemAt(i).getUri();
                } else if (data != null && data.getData() != null) {
                    out = new Uri[]{ data.getData() };
                } else if (webCaptureTarget != null) {
                    out = new Uri[]{ webCaptureTarget };
                }
            }
            webCaptureTarget = null;
            if (cb != null) { try { cb.onReceiveValue(out); } catch (Exception e) { } }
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
        if (nativeRoot != null) { nativeRoot.back(); return; }
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
