package com.aethon.lucid;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * The app draws edge to edge, and the page is told the real insets.
 *
 * env(safe-area-inset-*) is not enough on Android: it only describes a display cutout, so on a phone
 * without a notch it is 0 even while the WebView sits under the status bar and the gesture area. That
 * is how the first chat bubble ended up under the clock. Here the system bars and the keyboard are
 * measured and written to the root element as --sat/--sab/--sal/--sar/--ime, which the page's CSS
 * already reads.
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "LUCID";

    /* The mark's size on the screen the user sees first.
     *
     * Android 12+ draws the system splash icon inside a fixed 288dp box, and splash_icon.png carries
     * 0.400 of that box as ink (measured: 346px of 864px at xxhdpi, 115 of 288 at mdpi), so the mark
     * is 115dp on every device. Below Android 12 the starting window is a layer-list that draws
     * splash_mark.png at its intrinsic size, 320px/3 = 107dp. Both are constants; neither scales with
     * the screen. The page's opening screen and this activity's window both take their first frame
     * from these numbers (lucid-open.js reads the Android version out of the WebView's user agent and
     * applies the same two), so the hand-over has nothing to step. */
    private static final float SPLASH_BOX_DP = 288f;
    private static final float SPLASH_ICON_INK = 0.400f;

    private float t, b, l, r, ime;

    /* Two clocks for one cold start.
     *
     * "The app is slow" and "the app is fine but the phone took four seconds to
     * start a WebView" produce the same number today - the time until the page
     * is on screen - and they need completely different fixes. So this activity
     * logs both halves, on the device's own wall clock so the two can be
     * subtracted:
     *
     *   oncreate start       the process is up and this activity is being built
     *   webviewfirstframe    the WebView has actually put a frame on the screen
     *   pagepaint            the page reports its own first paint, read from the
     *                        page's performance entries (navigation start plus
     *                        the page's own first-paint time), so it is the
     *                        page's number and not this activity's
     *
     * The gate reads them with almahdy-android-src/gate/paint-probe.py. If the
     * page's first paint is early and the WebView's first frame is seconds
     * later, no web change will ever move that; if the page's own paint is the
     * late number, it is the page.
     */
    private long createdMs, createdWall;
    private boolean firstFrameLogged = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        createdMs = SystemClock.uptimeMillis();
        createdWall = System.currentTimeMillis();
        Log.i(TAG, "oncreate start wall=" + createdWall + " elapsed=" + createdMs);
        /* the starting window is the theme's static layer-list, which the system process can inflate.
           This is the activity's own window background, set in-process, and it is drawn at the size the
           platform splash draws the mark - not at 0.296 of the short side. Measured on an API 34
           emulator, 412dp wide: the platform splash draws the mark at 114.0dp and this window and the
           page's own opening screen drew it at 122.0dp, so the hand-over stepped by 8dp and then the
           page grew it 1.52x. The splash's size is a constant, so the fraction is derived from the
           screen here instead of being one. */
        float dm0 = getResources().getDisplayMetrics().density;
        float shortSideDp = Math.min(getResources().getDisplayMetrics().widthPixels,
                getResources().getDisplayMetrics().heightPixels) / dm0;
        float markDp = (Build.VERSION.SDK_INT >= 31)
                ? SPLASH_BOX_DP * SPLASH_ICON_INK
                : ContextCompat.getDrawable(this, R.drawable.splash_mark).getIntrinsicWidth() / dm0;
        getWindow().setBackgroundDrawable(
            new SplashMarkDrawable(this, R.drawable.splash_mark, 0xFF06060D, markDp / shortSideDp));


        /* The shared sign-in return (tools/android/signin-return). The DATUM sign-in page is on another
           host, so Capacitor would hand it to the system browser, and the registered callback is on a
           host that is not this app's own. The component lets the sign-in page load inside the WebView
           (see allowNavigation in capacitor.config.json) and catches the navigation back, handing the
           code to the page's own handler, so the token lands in this app's storage. Registered before
           super.onCreate, which is when Capacitor builds the bridge. */
        com.aethon.capacitor.signin.SigninReturnPlugin.configure("lucid-aethon.pages.dev", "/auth");
        registerPlugin(com.aethon.capacitor.signin.SigninReturnPlugin.class);
        /* The self-update bridge. SelfUpdater has held the whole capability since it was written and
           nothing called it, so on a phone the app could refresh its web and never install a new APK.
           This is the caller: check, download, install, and the settings screen for a phone that has
           never allowed this app to install packages. Registered before super.onCreate, like the
           sign-in return above, because that is when Capacitor builds the bridge. */
        registerPlugin(com.aethon.capacitor.update.LucidUpdatePlugin.class);

        super.onCreate(savedInstanceState);
        /* THE PAGE'S OWN NODES, ASKED FOR. Capacitor builds the WebView, so the app asks after the bridge exists:
           a WebView exposes its page to the accessibility tree only when it is asked to, and on the default the
           dump carries one WebView node and no text at all (measured 2026-12-23 on CORTEX, run 51389705804: six
           nodes, every one of them shell), so uiautomator cannot find a control on the glass and a screen reader
           has the same empty page. This is the one setting behind both, and it is the app's, not the gate's. */
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        }
        /* The launch path: a link that started the app carries its URI here, not in onNewIntent. */
        takeSigninUri(getIntent());
        /* The gate's console probe: --ez aethon_console_probe true makes the wrapper call
           console.log inside the page's own JS context, so the line that must arrive under
           Capacitor/Console is one this launch produced. Inert unless the extra is set. */
        if (getIntent() != null && getIntent().getBooleanExtra("aethon_console_probe", false)) {
            final android.webkit.WebView probeView = getBridge().getWebView();
            probeView.postDelayed(new Runnable() {
                @Override
                public void run() {
                    probeView.evaluateJavascript("console.log('console-gate probe: this line came from the page')", null);
                }
            }, 4000);
        }

        /* The phone-control screen, opened by a launch extra rather than by an exported activity: the
           panel stays private to this app, and the only thing that can open it from outside is the
           launcher entry the user already has. Used by the gate and by the notification. */
        if (getIntent() != null && getIntent().getBooleanExtra("aethon_control_panel", false)) {
            openControlPanel();
        }

        Window w = getWindow();
        WindowCompat.setDecorFitsSystemWindows(w, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);

        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        c.setAppearanceLightStatusBars(false);
        c.setAppearanceLightNavigationBars(false);
        /* Fullscreen means the bars are gone, not transparent: a transparent status bar still takes a
           strip of the screen, which is what he complained about. A swipe from the edge brings them
           back for a moment, which is Android's own behaviour and the only way out of a fullscreen
           app, so it is left switched on. Re-applied in onResume and onWindowFocusChanged because a
           dialog, the keyboard or a permission sheet puts them back. */
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        hideBars();
        /* BridgeActivity's own onResume is not overridable from here, so the bars are re-hidden on a
           short schedule after launch as well: a dialog, the keyboard or the notification sheet puts
           them back, and focus does not always change when that happens. */
        for (long d : new long[] {600L, 1500L, 4000L, 8000L}) {
            getWindow().getDecorView().postDelayed(this::hideBars, d);
        }

        final View decor = w.getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
            measureInsets(insets, "listener");
            return insets;
        });
        ViewCompat.requestApplyInsets(decor);

        /* The WebView is transparent for as long as it has nothing of its own to show. It paints its
           background colour the moment it is attached, before the page has anything in it, and on
           1.9.29 that flat #06060d covered the window's own mark: the gate's frame strip shows the
           splash with the mark at +4289ms, then nothing but the fill at +4959 and +6280, with the
           page's mark not arriving until +7630. While the WebView is transparent the window
           background - the same mark, at the same size, on the same near-black - stays on screen, so
           the opening screen is one screen from the platform splash to the app. It goes opaque as
           soon as the page reports its own opening clock, which means the page has painted. */
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setBackgroundColor(Color.TRANSPARENT);
            watchFirstFrame(bridge.getWebView());
        }

        /* A WebView ignores a blob: download, so an export started in the app wrote nothing at all.
           This bridge is what the page's LucidNative.saveFile/shareFile call into: the bytes land in
           the phone's Downloads folder, and the same file can go to the system share sheet. */
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(new NativeBridge(), "LucidAndroid");
        }

        /* the insets arrive before the page has parsed its script, and again on rotation; these
           re-sends cover the page finishing its load without replacing Capacitor's web view client */
        for (long delay : new long[] {400L, 1200L, 3000L}) {
            decor.postDelayed(this::push, delay);
        }

        /* Phone control is off until the user turns it on, and the way to turn it on is not something
           he should have to discover: one notification, once per install, after the page has painted.
           It is also the notification permission's one and only ask, because the task's Stop button
           lives in that notification - without the permission the stop control does not exist, and a
           task with no visible stop is not a task this app is allowed to run. */
        decor.postDelayed(this::controlOnboarding, 2500L);
    }

    /* The extra has to be read on a re-launch too, not only on a cold start: this activity is
       singleTask, so asking for the panel while the app is already running lands in onNewIntent and
       onCreate never runs. Without this the panel simply did not open, which is what the gate caught. */
    /**
     * After a replacement the app is the new version, and this is where the person finds out: in the app, on
     * the next open, with nothing in the shade and nothing running in the background. The notice the receiver
     * used to post is gone - it could only be posted once the person had allowed notifications, and the
     * measurement on 2026-12-15 (run 49538606922) showed it was the only thing that ever appeared.
     */
    @Override
    public void onResume() {
        super.onResume();
        /* The keyboard's inset is re-measured while the app is in front, because a dispatch is not
           guaranteed when the keyboard opens and the window is not resized. See measureInsets. */
        if (watchHandler == null) watchHandler = new android.os.Handler(android.os.Looper.getMainLooper());
        watchHandler.removeCallbacks(imeWatch);
        watchHandler.postDelayed(imeWatch, 250);
        com.aethon.lucid.update.UpdateAnnouncer.announce(this);
    }

    /* THE APP'S OWN SCHEMES, READ AT LAST. The manifest declares lucid://auth and aethonlucid://auth for
       VIEW, and until 31 Dec 2026 nothing consumed them: onNewIntent acted only on its own extras, so a URI
       arrived and was dropped. Measured on 1.10.184, run 52968079348: the OS delivered both intents to the
       running app ("intent has been delivered to currently running top-most instance") and the screen was
       byte-identical afterwards, 168,186 bytes both. Both paths are taken here - the launch path through
       onCreate and the already-running path through onNewIntent - because a link tapped from cold starts
       differently from one tapped while the app is in front, and only one of those worked before. */
    private void takeSigninUri(android.content.Intent intent) {
        if (intent == null) return;
        if (!android.content.Intent.ACTION_VIEW.equals(intent.getAction())) return;
        android.net.Uri uri = intent.getData();
        if (!com.aethon.capacitor.signin.SigninReturnPlugin.isAuthUri(uri)) return;
        com.getcapacitor.Bridge b = getBridge();
        if (b == null || b.getWebView() == null) {
            Log.w(TAG, "signin uri arrived before the bridge was ready: " + uri);
            return;
        }
        Log.i(TAG, "signin uri taken scheme=" + uri.getScheme() + " host=" + uri.getHost()
                + " has_code=" + (uri.getQueryParameter("code") != null)
                + " has_error=" + (uri.getQueryParameter("error") != null));
        com.aethon.capacitor.signin.SigninReturnPlugin.deliverSchemeUri(b, uri);
    }

    @Override
    public void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        if (intent != null) {
            setIntent(intent);
            if (intent.getBooleanExtra("aethon_control_panel", false)) openControlPanel();
            /* The already-running path: the OS delivers the URI here when the activity is top-most. */
            takeSigninUri(intent);
        }
    }

    private void openControlPanel() {
        try {
            startActivity(new android.content.Intent(this, com.aethon.lucid.control.ControlPanelActivity.class));
        } catch (Throwable t) {
            Log.w(TAG, "control panel did not open: " + t);
        }
    }


    @Override
    public void onPause() {
        super.onPause();
        if (watchHandler != null) watchHandler.removeCallbacks(imeWatch);
    }

    private void hideBars() {
        try {
            Window w = getWindow();
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
            c.hide(WindowInsetsCompat.Type.systemBars());
        } catch (Throwable t) {
            Log.w(TAG, "fullscreen: could not hide the bars: " + t);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    /* the WebView's first drawn frame, and then the page's own first paint */
    private void watchFirstFrame(final WebView web) {
        web.post(() -> {
            try {
                web.getViewTreeObserver().addOnDrawListener(new ViewTreeObserver.OnDrawListener() {
                    @Override
                    public void onDraw() {
                        if (firstFrameLogged) return;
                        firstFrameLogged = true;
                        Log.i(TAG, "webviewfirstframe ms=" + (SystemClock.uptimeMillis() - createdMs)
                                + " wall=" + System.currentTimeMillis());
                        try {
                            web.getViewTreeObserver().removeOnDrawListener(this);
                        } catch (Throwable ignored) {}
                        pollPagePaint(web, 0);
                    }
                });
            } catch (Throwable e) {
                Log.i(TAG, "webviewfirstframe ms=-1 wall=0 err=" + e);
            }
        });
    }

    /* The page's first paint is read out of the page, not timed from here:
       performance's paint entries carry the page's own startTime relative to its
       navigation start, and performance.timeOrigin is the wall clock of that
       navigation start, so navwall + fp is the instant the page painted on the
       same clock as everything above. Polled, because a page that has painted
       may still be running its first script. */
    /* false until the page has painted its own opening screen: the WebView stays transparent so the
       window's mark keeps carrying the hand-off instead of a flat fill covering it */
    private boolean webOpaque = false;
    private boolean pageLogged = false, ovStartLogged = false, ovHideLogged = false, appUpLogged = false;

    /* The page's first paint, and the opening screen's own clock, read out of the page on the same
     * bridge. lucid-open.js writes its two marks onto window.__lucidOverlay; a console.log from the
     * WebView does not reach logcat here, so a device run could not answer the ceiling from the page's
     * own clock until these were carried the same way pagepaint is. */
    private void pollPagePaint(final WebView web, final int attempt) {
        final String js = "(function(){try{"
                + "var e=performance.getEntriesByType?performance.getEntriesByType('paint'):[];"
                + "var fp=-1,fcp=-1;for(var i=0;i<e.length;i++){"
                + "if(e[i].name==='first-paint')fp=Math.round(e[i].startTime);"
                + "if(e[i].name==='first-contentful-paint')fcp=Math.round(e[i].startTime);}"
                + "var o=(typeof performance.timeOrigin==='number')?performance.timeOrigin:"
                + "((performance.timing&&performance.timing.navigationStart)||0);"
                + "var ov=window.__lucidOverlay||{};"
                + "return 'fp='+fp+' fcp='+fcp+' navwall='+Math.round(o)"
                + "+' now='+Math.round(performance.now())"
                + "+' appup='+(typeof window.__lucidAppUp==='number'?window.__lucidAppUp:-1)"
                + "+' ovstart='+(typeof ov.start==='number'?ov.start:-1)"
                + "+' ovhide='+(typeof ov.hide==='number'?ov.hide:-1)"
                + "+' ovwhy='+((typeof ov.hidewhy==='string')?ov.hidewhy:'-');"
                + "}catch(x){return 'fp=-1 fcp=-1 navwall=0 now=0 appup=-1 ovstart=-1 ovhide=-1 ovwhy=- err='+x}})()";
        web.evaluateJavascript(js, value -> {
            String v = value == null ? "" : value.replace("\"", "");
            boolean painted = v.matches(".*fp=\\d+.*") || v.matches(".*fcp=\\d+.*");
            if (painted && !pageLogged) {
                pageLogged = true;
                Log.i(TAG, "pagepaint ms=" + (SystemClock.uptimeMillis() - createdMs)
                        + " wall=" + System.currentTimeMillis() + " " + v);
            }
            long appUp = num(v, "appup");
            if (!appUpLogged && appUp >= 0) {
                appUpLogged = true;
                /* The app's own report that it is built - not a paint entry. The opening overlay's fill
                   satisfies first-contentful-paint, so fp/fcp is the splash painting itself; a timing
                   probe that reads fcp as "the app painted" is reading the splash. */
                Log.i(TAG, "appup nav=" + appUp);
            }
            long ovStart = num(v, "ovstart"), ovHide = num(v, "ovhide");
            if (!ovStartLogged && ovStart >= 0) {
                ovStartLogged = true;
                Log.i(TAG, "overlay start nav=" + ovStart);
                /* the page has painted its own opening screen, so the window's mark is no longer
                   carrying the hand-off: the WebView takes the near-black back for good */
                if (!webOpaque) {
                    webOpaque = true;
                    web.setBackgroundColor(Color.parseColor("#06060D"));
                    Log.i(TAG, "webview opaque at ms=" + (SystemClock.uptimeMillis() - createdMs));
                }
            }
            if (!ovHideLogged && ovHide >= 0) {
                ovHideLogged = true;
                Log.i(TAG, "overlay hide nav=" + ovHide);
                /* Which trigger actually fired, and what the overlay saw. 1.9.29 and 1.9.31 both hid
                   at start + 8000 on the emulator - the backstop - and neither run said why, so the
                   next three answers were guesses. This is the line that replaces them. */
                java.util.regex.Matcher wm = java.util.regex.Pattern.compile("ovwhy=([^ ]*)").matcher(v);
                if (wm.find()) Log.i(TAG, "overlay hidewhy " + wm.group(1));
            }
            boolean all = pageLogged && ovStartLogged && ovHideLogged && appUpLogged;
            if (!all && attempt < 80) {
                web.postDelayed(() -> pollPagePaint(web, attempt + 1), 250);
            } else if (!pageLogged) {
                Log.i(TAG, "pagepaint ms=-1 wall=0 none " + v);
            }
        });
    }

    private static long num(String v, String key) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(key + "=(-?\\d+)").matcher(v);
        return m.find() ? Long.parseLong(m.group(1)) : -1;
    }

    /* ONE MEASUREMENT, TWO CALLERS.
     *
     * Measured 2026-12-25 on two builds (gate runs 51677766260 and 51684031193, ar-EG): at 360 CSS px this
     * line is logged and the composer sits 11 dp above the keys; at 411 CSS px NO line is logged at all, so
     * the page kept the 299 it was last told and lifted by it, and the composer floated 63 dp above a
     * keyboard nothing had measured. An inset dispatch is not guaranteed when the keyboard opens and the
     * window is not resized - which is exactly the 411 shape - so the same measurement is repeated while the
     * app is resumed, and the line says which path spoke (via=listener or via=poll).
     *
     * The numbers are the ones this file has always computed, moved here unchanged:
     * - bars and cutout for the padding, with the gesture insets standing in for hidden bars;
     * - the IME from the window's visible display frame, because Type.ime() reported 299 for a keyboard 872
     *   px tall (run 51075601102) and the frame is the thing on the screen.
     */
    private void measureInsets(WindowInsetsCompat insets, String via) {
        if (insets == null) return;
        View decor = getWindow().getDecorView();
        Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        Insets kb = insets.getInsets(WindowInsetsCompat.Type.ime());
        Insets g = insets.getInsets(WindowInsetsCompat.Type.systemGestures() | WindowInsetsCompat.Type.displayCutout());
        float nt = Math.max(bars.top, g.top);
        float nb = Math.max(bars.bottom, g.bottom);
        float nl = Math.max(bars.left, g.left);
        float nr = Math.max(bars.right, g.right);
        Rect visFrame = new Rect();
        decor.getWindowVisibleDisplayFrame(visFrame);
        int imeFromFrame = decor.getHeight() - visFrame.bottom;
        int nime = Math.max(0, imeFromFrame);
        Log.i(TAG, "insets via=" + via
                + " status=" + insets.isVisible(WindowInsetsCompat.Type.statusBars())
                + " nav=" + insets.isVisible(WindowInsetsCompat.Type.navigationBars())
                + " ime=" + kb.bottom + " imeFrame=" + imeFromFrame + " decorH=" + decor.getHeight() + " visBottom=" + visFrame.bottom
                + " navBottom=" + insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom
                + " gesture=" + insets.getInsets(WindowInsetsCompat.Type.systemGestures()).bottom
                + " cutoutTop=" + insets.getInsets(WindowInsetsCompat.Type.displayCutout()).top
                + " cutoutLeft=" + insets.getInsets(WindowInsetsCompat.Type.displayCutout()).left
                + " cutoutRight=" + insets.getInsets(WindowInsetsCompat.Type.displayCutout()).right
                + " statusTop=" + insets.getInsets(WindowInsetsCompat.Type.statusBars()).top
                + " padTop=" + (int) nt + " padBottom=" + (int) nb);
        if (nt == t && nb == b && nl == l && nr == r && nime == ime) {
            /* A TRUE NUMBER STILL HAS TO SAY IT IS STILL TRUE. The page ignores a shell value it has not heard
               in 1500 ms, so that a remembered number cannot lift the composer - and on 2026-12-25 that rule
               put the composer under the keyboard at 360 CSS px (gate run 51765048431: "its own rect ends at
               device y 758, below the keyboard's top edge at 501"), because the shell had spoken once, the
               number had not changed, and it went quiet. So the poll re-sends the same numbers it just read:
               four small JS calls a second, and the page can tell a live shell from a silent one. The
               listener still pushes only on a change, because it is only called on a change. */
            if ("poll".equals(via)) push();
            return;
        }
        t = nt; b = nb; l = nl; r = nr; ime = nime;
        push();
    }

    /* The poll that keeps the measurement honest while the keyboard comes and goes. It costs one insets read
       four times a second while the app is in front, and it pushes to the page only when a number changed -
       a poll that rewrites the same value would be a JS call every 250 ms for nothing. */
    private final Runnable imeWatch = new Runnable() {
        @Override
        public void run() {
            try {
                View decor = getWindow().getDecorView();
                measureInsets(ViewCompat.getRootWindowInsets(decor), "poll");
            } catch (Throwable e) {
                /* A poll that throws must not take the app down; the listener still runs. */
            }
            if (watchHandler != null) watchHandler.postDelayed(this, 250);
        }
    };
    private android.os.Handler watchHandler = null;

    private void push() {
        if (bridge == null || bridge.getWebView() == null) return;
        final String js = "window.__aethonInsets&&window.__aethonInsets({top:" + t + ",bottom:" + b
                + ",left:" + l + ",right:" + r + ",ime:" + ime + "})";
        bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(js, null));
    }


    /* Files a browser download cannot deliver inside a WebView. Both methods arrive on the
       JavaScript bridge's background thread, so anything touching the UI is posted back. */
    /* A PROBE CHANNEL THAT REACHES LOGCAT. The page reports two facts the gates read: its layout direction
       and every click it sees. Both were written with console.log, and this app installs no WebChromeClient,
       so no console message has ever reached logcat - measured 2026-12-22, a full gate logcat carried zero
       CONSOLE lines and zero probe= lines. The gate then reported "the page logged no click, so this tap is
       not evidence about the app" for every tap, at both widths and every offset, while the taps themselves
       were landing. An instrument that cannot see is not evidence that nothing happened, and the gate could
       not tell the difference. This method is the missing channel: the page calls it, the message lands in
       logcat under the LUCID tag the gate already reads. */
    @android.webkit.JavascriptInterface
    public void probe(String line) {
        if (line == null) return;
        Log.i(TAG, line.length() > 400 ? line.substring(0, 400) : line);
    }

    public class NativeBridge {
        private byte[] bytes(String b64) {
            try { return android.util.Base64.decode(b64, android.util.Base64.DEFAULT); }
            catch (Exception e) { return new byte[0]; }
        }

        @android.webkit.JavascriptInterface
        public void saveToDownloads(String name, String mime, String b64) {
            byte[] data = bytes(b64);
            if (data.length == 0) return;
            try {
                if (android.os.Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                    cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                    cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                    android.net.Uri uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) { Log.w(TAG, "export: no Downloads row"); return; }
                    java.io.OutputStream os = getContentResolver().openOutputStream(uri);
                    if (os != null) { os.write(data); os.close(); Log.i(TAG, "export saved " + name + " bytes=" + data.length); }
                } else {
                    java.io.File dir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS);
                    if (!dir.exists()) dir.mkdirs();
                    java.io.File f = new java.io.File(dir, name);
                    java.io.FileOutputStream fos = new java.io.FileOutputStream(f);
                    fos.write(data); fos.close();
                    android.media.MediaScannerConnection.scanFile(MainActivity.this, new String[]{f.getAbsolutePath()}, null, null);
                    Log.i(TAG, "export saved " + name + " bytes=" + data.length);
                }
            } catch (Exception e) { Log.w(TAG, "export failed " + e); }
        }

        /* The chat's recognised device request opens the phone-control panel with the task armed. The
           page names a task and whether it may start by itself; the panel decides whether that task
           exists, so a name this build does not have starts nothing and says so. Nothing here starts a
           task directly: every task still goes through the panel's own Start path, which is the path
           the gate has driven. */
        @android.webkit.JavascriptInterface
        public void openControlPanel(final String task, final boolean autostart) {
            runOnUiThread(() -> {
                try {
                    android.content.Intent i = new android.content.Intent(MainActivity.this,
                            com.aethon.lucid.control.ControlPanelActivity.class);
                    i.putExtra("control_task", task == null ? "" : task);
                    i.putExtra("control_autostart", autostart);
                    startActivity(i);
                    Log.i(TAG, "control panel opened from the page task=" + task + " autostart=" + autostart);
                } catch (Throwable t) {
                    Log.w(TAG, "control panel did not open from the page: " + t);
                }
            });
        }

        /* Printing, which the page does by opening a blank window and calling print() - something a
           WebView never does, so the chat print button was dead in the app. The finished HTML is
           loaded into an off-screen WebView and handed to Android's print framework, which is the
           only place a phone can print from. */
        @android.webkit.JavascriptInterface
        public void printHtml(String html) {
            if (html == null || html.length() == 0) return;
            runOnUiThread(() -> {
                try {
                    final android.webkit.WebView w = new android.webkit.WebView(MainActivity.this);
                    w.setWebViewClient(new android.webkit.WebViewClient() {
                        @Override public void onPageFinished(android.webkit.WebView v, String url) {
                            try {
                                android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                                if (pm == null) { Log.w(TAG, "print: no PrintManager"); return; }
                                String job = "LUCID " + new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm", java.util.Locale.US).format(new java.util.Date());
                                pm.print(job, v.createPrintDocumentAdapter(job), new android.print.PrintAttributes.Builder()
                                        .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4)
                                        .setMinMargins(android.print.PrintAttributes.Margins.NO_MARGINS)
                                        .build());
                                Log.i(TAG, "print job handed to Android: " + job);
                            } catch (Exception e) { Log.w(TAG, "print failed " + e); }
                        }
                    });
                    w.loadDataWithBaseURL("https://lucid-aethon.pages.dev/", html, "text/html", "utf-8", null);
                } catch (Exception e) { Log.w(TAG, "print failed " + e); }
            });
        }

        /* Whether Android's mixer actually has audio playing. A WebView can decode a clip and
           produce no sound; this is the platform's own answer, not the page's. */
        @android.webkit.JavascriptInterface
        public boolean audioActive() {
            try {
                android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                return am != null && am.isMusicActive();
            } catch (Exception e) { return false; }
        }

        @android.webkit.JavascriptInterface
        public void shareFile(String name, String mime, String b64) {
            byte[] data = bytes(b64);
            if (data.length == 0) return;
            try {
                java.io.File f = new java.io.File(getCacheDir(), name);
                java.io.FileOutputStream fos = new java.io.FileOutputStream(f);
                fos.write(data); fos.close();
                android.net.Uri u = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
                android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
                send.setType(mime);
                send.putExtra(android.content.Intent.EXTRA_STREAM, u);
                send.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                final android.content.Intent chooser = android.content.Intent.createChooser(send, name);
                runOnUiThread(() -> { try { startActivity(chooser); Log.i(TAG, "share opened " + name); } catch (Exception e) { Log.w(TAG, "share failed " + e); } });
            } catch (Exception e) { Log.w(TAG, "share failed " + e); }
        }
    }

    /* ------------------------------------------------------- phone control */

    /* No permission prompt on launch. Android's notification dialog over the opening screen is exactly
       the second screen this app promised not to have; the ask belongs where the reason is, which is
       the phone-control panel. This only posts the way in, once per install, and does nothing at all
       if notifications are not granted yet. */

    private void controlOnboarding() {
        try {
            if (com.aethon.lucid.control.LucidControlService.isOn()) return;
            android.content.SharedPreferences sp = getSharedPreferences("lucid_control", MODE_PRIVATE);
            if (sp.getBoolean("asked", false)) return;
            if (Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                        != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return;
            }
            sp.edit().putBoolean("asked", true).apply();
            com.aethon.lucid.control.ControlNotify.setup(this);
        } catch (Throwable t) {
            Log.w(TAG, "control onboarding failed: " + t);
        }
    }

}
