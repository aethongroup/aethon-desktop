package com.datum.alhayat.nativeui;

import com.datum.alhayat.BuildConfig;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.graphics.Color;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

/* The app's own screens, with no page inside them.

   What it owns: the surface (ground colour, insets, direction), the account the phone is signed in as,
   and one place to swap screens. What it does not own: the API (Api), the colours (Palette) or any
   screen's content.

   Insets are applied once, here, as padding on the content container, so no screen can draw under the
   status or the navigation bar even if it forgets - the constraint was "nothing drawn under the status
   or nav bar", and a rule that every screen has to remember is a rule one screen will miss. */
public final class NativeRoot extends FrameLayout {
    /* The room's server. Production unless a debug build was pointed elsewhere by the launch, which is
       how a harness drives the real app against the room server it started. The default comes from the
       build, so one place says where production is. */
    public String base = BuildConfig.ROOM_BASE;

    final Activity act;
    Palette p;

    /* The subjects a student has open on this phone, in the order he opened them, and the pack they are
       read from. The strip that draws them lives in SubjectScreen; the list lives here so it survives
       going back to the subject list and coming in again - which is what closing one and returning to it
       means. Nothing about this state is a page: the strip is drawn natively. */
    final java.util.List<String> openSubjects = new java.util.ArrayList<String>();
    private Course courseCache;

    Course course() {
        if (courseCache == null) courseCache = Course.load(act);
        return courseCache;
    }

    void openSubject(String id) {
        if (id == null || id.isEmpty()) return;
        if (!openSubjects.contains(id)) openSubjects.add(id);
    }

    void closeSubject(String id) { if (id != null) openSubjects.remove(id); }
    Api api;
    final SharedPreferences prefs;
    private final FrameLayout content;
    private int localPort = 8731;
    /* where the update check reads its feed. Only a debug build can point it elsewhere, the same rule as
       base and lang: a harness has to be able to prove the offer without touching production, and a
       shipped app must not take its update feed from whoever started it. */
    private String feedOverride;
    private Screen current;

    public interface Screen {
        View build(NativeRoot root);
        /* true when the screen handled it; false lets the shell close the app */
        boolean back();
        String name();
        /* a new instance of the same screen, for a language or theme change: a screen that holds a
           live connection has to let go of it first, and only the screen knows how */
        Screen fresh();
    }

    public NativeRoot(Activity a) {
        super(a);
        this.act = a;
        /* prefs first: the theme and the language are read out of it, and reading it before it exists
           is a null on the very first frame - the launch crash an emulator would find */
        this.prefs = a.getSharedPreferences("ah", Activity.MODE_PRIVATE);
        this.p = Palette.of(a, dark());
        this.api = new Api(base);
        setBackground(p.groundGlow(a));
        setLayoutDirection(rtl() ? LAYOUT_DIRECTION_RTL : LAYOUT_DIRECTION_LTR);

        /* DIRECTION 6's cycle: one of the six colours every nine seconds. The ground carries a glow of the colour that
           is passing, so the app is visibly alive without repainting a screen under the learner's finger - the accent
           itself is picked up by whatever screen is drawn next. Nine seconds, because that is what he asked for. */
        final android.os.Handler tick = new android.os.Handler(android.os.Looper.getMainLooper());
        tick.postDelayed(new Runnable() {
            @Override public void run() {
                Palette.step();
                setBackground(Palette.of(act, dark()).groundGlow(act));
                tick.postDelayed(this, 9000);
            }
        }, 9000);
        content = new FrameLayout(a);
        content.setLayoutDirection(getLayoutDirection());
        addView(content, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        content.setOnApplyWindowInsetsListener(new OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                int t = 0, b = 0, l = 0, r = 0;
                /* THE KEYBOARD IS AN INSET LIKE ANY OTHER, AND IT WAS NOT BEING COUNTED. Measured 2026-12-23
                   on the native entry screen (frames run 51290281643): with the keyboard open the card ran
                   under it and "Enter the room" was cut in half at the bottom edge, so the primary action of
                   the first screen a student meets could not be pressed without dismissing the keyboard. The
                   window is adjustResize, but this listener returned systemBars() only, so the padding never
                   grew with the IME and the ScrollView had nothing to scroll against.
                   It is fixed here, once, for every screen: a screen that adds a field gets this without
                   knowing it exists, which is the only way a class of defect stays fixed as screens are
                   added. The legacy branch below has no IME type to ask for, and there the window resize is
                   the whole mechanism. */
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets i = insets.getInsets(
                            WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                                    | WindowInsets.Type.ime());
                    t = i.top; b = i.bottom; l = i.left; r = i.right;
                } else {
                    t = insets.getSystemWindowInsetTop();
                    b = insets.getSystemWindowInsetBottom();
                    l = insets.getSystemWindowInsetLeft();
                    r = insets.getSystemWindowInsetRight();
                }
                int pad = Palette.dp(act, 16);
                v.setPadding(l + pad, t + pad, r + pad, b + pad);
                return insets;
            }
        });
    }

    /* What the app opens on: the entry screen until the phone has an account, then the rooms. */
    public void start() {
        /* the opening first, then the screen behind it - the splash never blocks the app, it only covers
           it for the second and a quarter he picked */
        final boolean in = signedIn();
        Splash.show(this, new Runnable() {
            @Override public void run() { go(in ? new RoomsScreen(NativeRoot.this) : new EntryScreen(NativeRoot.this)); }
        });
    }

    /* The hardware back button, routed from the activity. */
    public void back() { onBack(); }

    /* A SCREEN THAT IS NOT WIRED INTO THE NAV YET, OPENED BY NAME. A screen under review cannot be reached
       through the nav - that is what reviewing it before wiring means - and a screen nothing can reach
       cannot be photographed. Only a debug build with NATIVE_UI true ever asks, and the caller is a
       debug-only launch extra, so this is not a second way into the app for a student. */
    public boolean openByName(String name) {
        if ("settings".equals(name)) { go(new SettingsScreen(this)); return true; }
        return false;
    }

    public void go(Screen s) {
        current = s;
        View v = s.build(this);
        content.removeAllViews();
        content.addView(v, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    /* The phone's own little server, which is how a bundled page is opened on an origin instead of as
       file:// - the same reason the shell has always had one. The port is fixed so the pages keep their
       storage across launches. */
    public void setLocalPort(int p) { this.localPort = p > 0 ? p : 8731; }

    /* A debug build may be pointed at another room server by the launch. A release build refuses it: a
       shipped app must not take its server from whoever started it. */
    public void setFeed(String f) {
        if (!BuildConfig.DEBUG || f == null) return;
        String t = f.trim();
        if (t.isEmpty()) return;
        feedOverride = t;
    }

    public void setBase(String b) {
        if (!BuildConfig.DEBUG || b == null) return;
        String t = b.trim();
        if (t.isEmpty()) return;
        base = t;
        api = new Api(base);
    }

    public String localUrl(String file) { return "http://127.0.0.1:" + localPort + file; }

    /* THE PAGE INSIDE THE APP MUST NOT ASK FOR A SECOND SIGN-IN.
       The shell keeps its account in prefs under ah.token and ah.name; the bundled pages keep theirs in
       localStorage under the same two names. A page opened from a signed-in app therefore started with no
       session of its own and drew its own door - measured 2026-12-25, where the code screen asked a student
       who was already in to sign in again with a name and a PIN. Seeding the page's storage from the shell's
       account is the fix: one session, held once, the same token on the same server. */
    static void seedPageSession(WebView web, String token, String name, String room) {
        if (web == null || token == null) return;
        /* ah.room AS WELL AS THE ACCOUNT. The page picks its server from its own origin and, on anything but
           https, falls back to a fixed localhost - which on a real phone is nothing at all. The shell already
           knows the room it talks to, so the page is given that same address: one server, one token, one
           session, whichever build this is. */
        String js = "(function(){try{localStorage.setItem('ah.token'," + JSONObject.quote(token)
                + ");localStorage.setItem('ah.name'," + JSONObject.quote(name == null ? "" : name)
                + ");localStorage.setItem('ah.room'," + JSONObject.quote(room == null ? "" : room)
                + ");}catch(e){}})()";
        web.evaluateJavascript(js, null);
    }

    /* Seeded before the page's own scripts read the session, and checked once after it loads: a page that
       still has no token (the seed landing before the document existed) is seeded again and reloaded once.
       One reload, never a loop. */
    static WebViewClient seedingClient(final String token, final String name, final String room) {
        return new WebViewClient() {
            private boolean reloaded = false;
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap fav) {
                seedPageSession(v, token, name, room);
            }
            /* THE PAGE IS LOADED AGAIN, ONCE, AFTER THE SEED - ALWAYS. Measured 2026-12-25 on the frame
               taken right after the first version of this: the seed was written and the page still showed
               its door, because the page had already decided what to draw from a storage that was empty
               when its own script ran. A token appearing afterwards changes nothing until the page is
               asked again. One reload, never a loop, and the second load starts with the session in
               place. */
            @Override public void onPageFinished(WebView v, String url) {
                if (reloaded) return;
                reloaded = true;
                seedPageSession(v, token, name, room);
                v.reload();
            }
        };
    }

    /* The update feed: the same document this app has always read, one level above the room base, so a
       debug build pointed at another room server checks that server's feed and a release build checks
       production. Nothing else in the app builds this URL. */
    public String feedUrl() {
        if (feedOverride != null) return feedOverride;
        String b = base;
        int i = b.indexOf("/room/");
        String host = i > 0 ? b.substring(0, i) : b;
        if (host.endsWith("/")) host = host.substring(0, host.length() - 1);
        return host + "/version.json";
    }

    /* ---- language and theme, both the person's choice, kept on the phone ---- */

    public String lang() {
        String l = prefs.getString("ah.lang", null);
        if (l != null) return l;
        /* THE APP SPEAKS THE LANGUAGE OF ITS CONTENT, NOT OF THE PHONE'S MENUS. Measured 2026-12-25: the same 1.5.182
           on two surfaces said two different things - the desktop's chrome is Arabic (الغرفة، المواد، الكود، الشات)
           because its chrome is the page, which speaks Arabic, while the phone's native chrome followed the device
           locale and came out English (The room, Write a message, Send, Code, Copy, Back) beside Arabic content. That
           is not a language choice, it is the app disagreeing with itself on one screen. The default is Arabic, which
           is what the content is; a person who chooses a language in the settings still gets it, because that is
           stored in ah.lang and read first. */
        return "ar";
    }

    private boolean rtl() { return "ar".equals(lang()); }

    /* Both languages at the call site, side by side, so a missing translation is visible in the code
       rather than hiding behind a key nobody can check. */
    public String t(String ar, String en) { return "en".equals(lang()) ? en : ar; }

    public boolean dark() {
        String th = prefs.getString("ah.theme", "system");
        if ("dark".equals(th)) return true;
        if ("light".equals(th)) return false;
        return Palette.systemDark(act);
    }

    public void setLang(String l) {
        prefs.edit().putString("ah.lang", l).apply();
        applyPrefs();
    }

    public void setTheme(String th) {
        prefs.edit().putString("ah.theme", th).apply();
        applyPrefs();
    }

    private void applyPrefs() {
        p = Palette.of(act, dark());
        setBackground(p.groundGlow(act));
        setLayoutDirection(rtl() ? LAYOUT_DIRECTION_RTL : LAYOUT_DIRECTION_LTR);
        content.setLayoutDirection(getLayoutDirection());
        if (current != null) go(current.fresh());
    }

    public void onBack() {
        if (current == null || !current.back()) act.finish();
    }

    /* AN ACCOUNT MADE ON THE PHONE IS AN ACCOUNT. Measured 2026-12-25, from the audit: the first open demanded a
       connection because the account was made on the server, and the owner agreed on 19 December that it should be
       made on the device and synced later. The web has done it that way since: it keeps the name and PIN, opens with
       a pending identity, and settles when a request reaches the room. This is that shape, held in the same prefs
       the session already lives in - so signedIn() is true with a pending account and the app opens. */
    public boolean pending() { return prefs.getBoolean("ah.pending", false); }
    public String pendingPin() { return prefs.getString("ah.pin", null); }
    public void signInPending(String name, String pin) {
        prefs.edit().putString("ah.name", name).putString("ah.pin", pin)
             .putBoolean("ah.pending", true).remove("ah.token").apply();
    }
    public void pendingSettled(String token) {
        prefs.edit().putString("ah.token", token).putBoolean("ah.pending", false).remove("ah.pin").apply();
    }

    /* ARABIC AND LATIN IN ONE LINE NEED A BOUNDARY, OR THE COLON LANDS ON THE WRONG SIDE. Measured 2026-12-25 on his
       own screenshot of the room screen: a lesson row read "الانجليزي · My, your, his :الضمائر والملكية و a/an/the" -
       the Latin run was pushed onto its own line and the colon jumped to the front of the Arabic. Nothing was wrong with
       the string; a TextView with no bidi isolation lets the platform guess where each run ends. Every Latin run is
       wrapped in first-strong isolates (U+2068 ... U+2069), which is the same treatment the page's own bidi() helper
       gives a Latin run, so a mixed line reads in the order it was written. */
    static String bidi(String s) {
        if (s == null || s.isEmpty()) return "";
        return s.replaceAll("([A-Za-z][A-Za-z0-9 .,'\\-/:!?()]*[A-Za-z0-9.!?)]|[A-Za-z])", "\u2068$1\u2069");
    }

    public boolean signedIn() { return token() != null || pending(); }
    public String token() { return prefs.getString("ah.token", null); }
    public String name() { return prefs.getString("ah.name", null); }
    public void signIn(String token, String name) {
        prefs.edit().putString("ah.token", token).putString("ah.name", name)
             .putBoolean("ah.pending", false).remove("ah.pin").apply();
    }

    LinearLayout column() {
        LinearLayout c = new LinearLayout(act);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.TOP);
        return c;
    }

    void title(LinearLayout parent, String text, float sp, boolean strong) {
        text(parent, text, sp, strong, p.text);
    }

    /* THE HEADER'S OWN TEXT, IN WHICHEVER INK THE LOOK GIVES IT.
       Every screen's title row and the line under it goes through these two, so look B (a dark band with
       light ink) is one palette decision rather than an edit per screen - and a screen added later gets the
       right ink by asking for a header instead of by remembering which colour the header uses. */
    void headTitle(LinearLayout parent, String text, float sp) {
        text(parent, text, sp, true, p.headText);
        attachNetChip(parent);
    }

    /* ONLINE OR NOT, SAID IN THE HEADER, ON EVERY SCREEN THAT HAS ONE. Measured 2026-12-25: the native shell had no
       network state anywhere - no ConnectivityManager in any screen - so a student with no connection saw a room that
       did not move and an app that looked broken, with nothing to tell them why. The chip is silent while there is a
       connection and says غير متصل when there is not; it follows the phone's own network as it changes. */
    private android.widget.TextView netChip;

    private boolean online() {
        try {
            ConnectivityManager cm = (ConnectivityManager) act.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;                       // no manager to ask: do not invent an outage
            Network n = cm.getActiveNetwork();
            if (n == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(n);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Throwable t) {
            return true;
        }
    }

    private void paintNet() {
        if (netChip == null) return;
        boolean up = online();
        netChip.setText(up ? "" : t("غير متصل", "No connection"));
        netChip.setVisibility(up ? View.GONE : View.VISIBLE);
    }

    private void attachNetChip(LinearLayout parent) {
        netChip = new android.widget.TextView(act);
        netChip.setTextSize(11f);
        netChip.setTextColor(p.textDim);
        netChip.setPadding(Palette.dp(act, 8), Palette.dp(act, 3), Palette.dp(act, 8), Palette.dp(act, 3));
        android.widget.LinearLayout.LayoutParams lp = new android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
                android.widget.LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMarginStart(Palette.dp(act, 8));
        parent.addView(netChip, lp);
        paintNet();
        watchNet();
    }

    /* ONE CALLBACK FOR THE LIFE OF THE APP, REPAINTING WHATEVER HEADER IS CURRENT. A poll would be a timer per screen;
       the phone already tells us when its network changes. */
    private boolean watchingNet;

    private void watchNet() {
        if (watchingNet) return;
        watchingNet = true;
        try {
            ConnectivityManager cm = (ConnectivityManager) act.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return;
            cm.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) { act.runOnUiThread(new Runnable() { @Override public void run() { paintNet(); } }); }
                @Override public void onLost(Network n) { act.runOnUiThread(new Runnable() { @Override public void run() { paintNet(); } }); }
                @Override public void onCapabilitiesChanged(Network n, NetworkCapabilities c) { act.runOnUiThread(new Runnable() { @Override public void run() { paintNet(); } }); }
            });
        } catch (Throwable ignored) { }
    }

    void headSub(LinearLayout parent, String text) {
        text(parent, text, 13f, false, p.headDim);
    }

    private void text(LinearLayout parent, String text, float sp, boolean strong, int color) {
        android.widget.TextView t = new android.widget.TextView(act);
        t.setText(text);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (strong) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        parent.addView(t);
    }

    void body(LinearLayout parent, String text) {
        android.widget.TextView t = new android.widget.TextView(act);
        t.setText(text);
        t.setTextSize(13f);
        t.setTextColor(p.textDim);
        t.setPadding(0, Palette.dp(act, 6), 0, Palette.dp(act, 6));
        parent.addView(t);
    }
}
