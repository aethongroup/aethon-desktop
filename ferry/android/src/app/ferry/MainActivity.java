package app.ferry;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;

/**
 * FERRY on Android.
 *
 * The activity is a frame around the product page. It adds the two things a page cannot do for
 * itself on a phone: start and keep the engine alive (a foreground service, not this activity,
 * because this activity dies the moment he switches away) and open the phone's own file picker so
 * he can choose what to offer.
 *
 * Safe areas: the WebView is inset by the system bars and the display cutout, so nothing draws
 * under the status bar or the nav bar. The page also pads itself with env(safe-area-inset-*); the
 * two together are what makes it right on a phone with a notch and on one without.
 */
public class MainActivity extends Activity {

    private static final int PICK_SHARE = 41;
    private android.webkit.PermissionRequest pendingCamera;
    private static final int PICK_TREE = 42;
    private WebView web;
    /* the updater answers from a worker thread, so every message to the page goes through the
       activity that owns the WebView */
    private static MainActivity live;
    private FerryEngine localEngine;
    private FrameLayout root;
    private TextView splash;
    private int port = 8080;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        live = this;
        android.util.Log.i("FERRY", "activity onCreate");
        try {
            buildUi();
            // a file shared into FERRY from another app: the manifest has promised this since the
            // first build and nothing handled it, so the share sheet offered FERRY and gave nothing.
            ingestShare(getIntent());
        } catch (Throwable t) {
            // Whatever went wrong, it gets a screen with the reason on it. "It installs and never
            // opens" is the one failure a person cannot report usefully; a message on the glass is
            // something he can read out loud.
            android.util.Log.e("FERRY", "startup failed: " + t, t);
            android.widget.ScrollView sc = new android.widget.ScrollView(this);
            TextView tv = new TextView(this);
            tv.setText("FERRY could not start.\n\n" + t + "\n\n" + android.util.Log.getStackTraceString(t));
            tv.setTextColor(0xFFEAF6F7);
            tv.setBackgroundColor(0xFF071018);
            tv.setPadding(40, 120, 40, 40);
            tv.setTextSize(13);
            sc.addView(tv);
            setContentView(sc);
        }
    }

    private void buildUi() {

        // the window is the app's own colour from the first frame: no white flash, no default blue
        Window w = getWindow();
        w.setBackgroundDrawableResource(R.color.ferry_bg);
        if (Build.VERSION.SDK_INT >= 21) {
            w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
        }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
            w.setAttributes(lp);
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(getResources().getColor(R.color.ferry_bg));
        setContentView(root);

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
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setBackgroundColor(getResources().getColor(R.color.ferry_bg));
        /* The scan button is the only thing in FERRY that wants a camera, and the page asks for it
         * only when that button is pressed. A WebView refuses getUserMedia unless the app answers
         * this request itself, and the answer has to be a real grant with the app holding CAMERA -
         * so this grants video capture and nothing else, asks for the runtime permission if it is
         * missing, and denies anything else the page might ask for. */
        web.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override
            public void onPermissionRequest(final android.webkit.PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        boolean video = false;
                        for (String r : request.getResources()) {
                            if ("android.webkit.resource.VIDEO_CAPTURE".equals(r)) video = true;
                        }
                        if (!video) { try { request.deny(); } catch (Throwable t) {} return; }
                        if (Build.VERSION.SDK_INT >= 23
                                && checkSelfPermission(android.Manifest.permission.CAMERA) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                            pendingCamera = request;
                            requestPermissions(new String[]{android.Manifest.permission.CAMERA}, 9);
                            return;
                        }
                        try { request.grant(new String[]{"android.webkit.resource.VIDEO_CAPTURE"}); } catch (Throwable t) {}
                    }
                });
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // privacy and terms are ours; anything else is not the product and leaves the app
                Uri u = r.getUrl();
                if (u.getHost() != null && (u.getHost().equals("127.0.0.1") || u.getHost().equals("localhost"))) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return null;
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest r, android.webkit.WebResourceResponse e) {
                if (r != null && r.isForMainFrame()) {
                    android.util.Log.e("FERRY", "page http error: " + e.getStatusCode() + " for " + r.getUrl());
                }
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                android.util.Log.i("FERRY", "page finished: " + url);
                hideSplash();
                applyPageTheme(v);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, android.webkit.WebResourceError e) {
                if (r != null && r.isForMainFrame()) {
                    android.util.Log.e("FERRY", "page error: " + e.getErrorCode() + " " + e.getDescription() + " for " + r.getUrl());
                    showProblem("FERRY could not open its own page.\n\n" + e.getDescription()
                            + " (" + e.getErrorCode() + ")\n" + r.getUrl());
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "FerryNative");
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));

        splash = new TextView(this);
        splash.setText("FERRY");
        splash.setTextColor(getResources().getColor(R.color.ferry_ink));
        splash.setTextSize(13);
        splash.setLetterSpacing(0.42f);
        splash.setGravity(android.view.Gravity.CENTER);
        splash.setBackgroundColor(getResources().getColor(R.color.ferry_bg));
        root.addView(splash, new FrameLayout.LayoutParams(-1, -1));

        // the engine lives in the service so it survives this activity
        try {
            Intent svc = new Intent(this, FerryService.class);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc); else startService(svc);
            android.util.Log.i("FERRY", "service start requested");
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "could not start the service: " + t, t);
        }
        // POST_NOTIFICATIONS is not asked here any more. The service notification is exempt from it,
        // so a first run that stops to ask for something the app does not need in order to work is a
        // prompt standing between him and a server. It is asked from the settings row, at the moment
        // he turns arrival notices on, which is the only thing in FERRY that actually needs it.

        applyInsets();
        loadWhenReady();
    }

    private void applyInsets() {
        final View content = root;
        content.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets insets) {
                if (Build.VERSION.SDK_INT >= 20) {
                    int top = insets.getSystemWindowInsetTop();
                    int bottom = insets.getSystemWindowInsetBottom();
                    int left = insets.getSystemWindowInsetLeft();
                    int right = insets.getSystemWindowInsetRight();
                    // Margins, not padding. A WebView draws the page over its own padding, so
                    // padding left the brand under the status bar clock and the footer under the
                    // navigation bar. A margin makes the view itself smaller than the bars.
                    android.view.ViewGroup.MarginLayoutParams wl = (android.view.ViewGroup.MarginLayoutParams) web.getLayoutParams();
                    wl.setMargins(left, top, right, bottom);
                    web.setLayoutParams(wl);
                    if (splash != null) {
                        android.view.ViewGroup.MarginLayoutParams sl = (android.view.ViewGroup.MarginLayoutParams) splash.getLayoutParams();
                        sl.setMargins(left, top, right, bottom);
                        splash.setLayoutParams(sl);
                        splash.setPadding(0, 0, 0, 0);
                    }
                }
                return insets;
            }
        });
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    private void loadWhenReady() {
        new Thread(new Runnable() {
            public void run() {
                // 3 seconds for the service; after that this process starts the engine itself, so a
                // service that failed for any reason costs the background behaviour, not the app.
                for (int i = 0; i < 30; i++) {
                    int p = FerryService.getPort();
                    if (p > 0) { port = p; break; }
                    try { Thread.sleep(100); } catch (InterruptedException e) {}
                }
                if (FerryService.getPort() <= 0) {
                    android.util.Log.w("FERRY", "no port from the service after 3s, starting the engine in the activity");
                    for (int p = 8090; p < 8100 && port == 0; p++) {
                        try {
                            final FerryEngine e = new FerryEngine(FerryService.dataDir(MainActivity.this),
                                    new File(FerryService.dataDir(MainActivity.this), "page"),
                                    FerryService.version(MainActivity.this), Build.MODEL, p,
                                    new FerryEngine.Log() { public void line(String s) { android.util.Log.i("FERRY", s); } });
                            e.start();
                            port = p;
                            localEngine = e;
                            android.util.Log.i("FERRY", "engine listening on " + p + " (activity fallback)");
                        } catch (Throwable t) {
                            android.util.Log.e("FERRY", "fallback port " + p + " failed: " + t, t);
                        }
                    }
                }
                final int p = port;
                /* A candidate look can be asked for when the activity is started:
                 *   adb shell am start -n app.ferry/.MainActivity -e style 07
                 * With no extra the address is exactly what it was, so the app's own look is
                 * unchanged; with one the page applies that numbered palette from themes.css. This
                 * is how twenty looks are photographed from one build instead of twenty builds. */
                final String style = intentStyle();
                final String params = intentParams();
                runOnUiThread(new Runnable() {
                    public void run() {
                        String url = "http://127.0.0.1:" + p + "/" + testAddrQuery();
                        if (style != null && style.length() > 0) {
                            url = url + "?style=" + android.net.Uri.encode(style);
                        }
                        if (params != null && params.length() > 0) {
                            // a whole query string, for a frame that needs several options at once:
                            //   -e params 'home=B&mode=dark&lang=ar&demo=1'
                            url = url + (url.indexOf('?') >= 0 ? "&" : "?") + params;
                        }
                        android.util.Log.i("FERRY", "loading " + url);
                        web.loadUrl(url);
                    }
                });
            }
        }).start();
    }

    /* Files handed to FERRY by another app's share sheet. They go where a received file goes - the
     * engine's share folder, which the page lists as "from this device" - so the person shares a photo
     * and finds it in FERRY, ready to hand to the other device. The bytes are copied, not referenced:
     * the granting app may be gone by the time the other device downloads it. */
    private int ingestShare(android.content.Intent intent) {
        if (intent == null) return 0;
        String action = intent.getAction();
        boolean one = android.content.Intent.ACTION_SEND.equals(action);
        boolean many = android.content.Intent.ACTION_SEND_MULTIPLE.equals(action);
        if (!one && !many) return 0;
        java.util.List<android.net.Uri> uris = new java.util.ArrayList<android.net.Uri>();
        try {
            if (one) {
                android.net.Uri u = intent.getParcelableExtra(android.content.Intent.EXTRA_STREAM);
                if (u != null) uris.add(u);
            } else {
                java.util.ArrayList<android.net.Uri> list =
                        intent.getParcelableArrayListExtra(android.content.Intent.EXTRA_STREAM);
                if (list != null) uris.addAll(list);
            }
        } catch (Throwable t) {
            android.util.Log.w("FERRY", "share intent carried no readable stream: " + t);
        }
        java.io.File dir = new java.io.File(FerryService.dataDir(this), "share");
        if (!dir.exists()) dir.mkdirs();
        int kept = 0;
        for (android.net.Uri u : uris) {
            try {
                String name = shareName(u);
                java.io.File out = new java.io.File(dir, name);
                java.io.InputStream in = getContentResolver().openInputStream(u);
                if (in == null) { android.util.Log.w("FERRY", "share in: no stream for " + u); continue; }
                java.io.FileOutputStream fos = new java.io.FileOutputStream(out);
                byte[] buf = new byte[65536];
                long total = 0;
                int n;
                while ((n = in.read(buf)) > 0) { fos.write(buf, 0, n); total += n; }
                fos.close();
                in.close();
                kept++;
                android.util.Log.i("FERRY", "shared in: " + name + " " + total + " bytes");
            } catch (Throwable t) {
                android.util.Log.w("FERRY", "share in failed for " + u + ": " + t);
            }
        }
        return kept;
    }

    /* The name the sending app calls the file, or its last path segment, or a fallback. Never a path:
     * the copy is written inside the share folder and a name with a slash in it would write elsewhere. */
    private String shareName(android.net.Uri u) {
        String name = null;
        try {
            android.database.Cursor c = getContentResolver().query(u, null, null, null, null);
            if (c != null) {
                try {
                    if (c.moveToFirst()) {
                        int i = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                        if (i >= 0) name = c.getString(i);
                    }
                } finally { c.close(); }
            }
        } catch (Throwable t) { /* fall through to the path */ }
        if (name == null || name.length() == 0) {
            name = u.getLastPathSegment();
            if (name != null) {
                int slash = name.lastIndexOf('/');
                if (slash >= 0) name = name.substring(slash + 1);
            }
        }
        if (name == null || name.length() == 0) name = "shared-" + System.currentTimeMillis();
        name = name.replace('/', '_').replace('\\', '_');
        java.io.File dir = new java.io.File(FerryService.dataDir(this), "share");
        String base = name, ext = "";
        int dot = name.lastIndexOf('.');
        if (dot > 0) { base = name.substring(0, dot); ext = name.substring(dot); }
        java.io.File f = new java.io.File(dir, name);
        int k = 1;
        while (f.exists()) { f = new java.io.File(dir, base + "-" + k + ext); k++; }
        return f.getName();
    }

    /** A whole query string asked for on the intent, or null. */
    private String intentParams() {
        try {
            android.content.Intent i = getIntent();
            return i == null ? null : i.getStringExtra("params");
        } catch (Throwable t) { return null; }
    }

    /** The style asked for on the intent that started this activity, or null. */
    private String intentStyle() {
        try {
            android.content.Intent i = getIntent();
            return i == null ? null : i.getStringExtra("style");
        } catch (Throwable t) { return null; }
    }

    /** API 33 and later hide a notification the app has not been granted; ask, and carry on either way. */
    private void askForNotifications() {
        try {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                getPreferences(MODE_PRIVATE).edit().putBoolean("notifAsked", true).apply();
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
            }
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "notification permission request failed: " + t, t);
        }
    }

    /** The page owns the access screen, so it is told the answer the moment the phone gives one. */
    private void pushPermState() {
        runOnUiThread(new Runnable() {
            public void run() {
                if (web == null) return;
                String json;
                try {
                    json = new Bridge().permState();
                } catch (Throwable t) {
                    return;
                }
                web.evaluateJavascript("window.FerryPerm && window.FerryPerm(" + json + ")", null);
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == 9) {
            // the camera answer, passed on to the page's own request: the scan button waits on it
            android.util.Log.i("FERRY", "camera answer: "
                    + (results != null && results.length > 0 ? results[0] : -1));
            if (pendingCamera != null) {
                try {
                    if (results != null && results.length > 0
                            && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                        pendingCamera.grant(new String[]{"android.webkit.resource.VIDEO_CAPTURE"});
                    } else {
                        pendingCamera.deny();
                    }
                } catch (Throwable t) {}
                pendingCamera = null;
            }
        }
        if (code == 7) {
            android.util.Log.i("FERRY", "notification permission answer: "
                    + (results != null && results.length > 0 ? results[0] : -1));
            pushPermState();
        }
        if (code == 8) {
            android.util.Log.i("FERRY", "storage read answer: "
                    + (results != null && results.length > 0 ? results[0] : -1));
            pushPermState();
            // the picker was waiting on this answer, and it opens whether the answer was yes or no
            openPicker();
        }
    }

    /** A failure has to be visible on the screen, never a blank frame over a splash. */
    private void showProblem(final String text) {
        runOnUiThread(new Runnable() {
            public void run() {
                if (splash != null && splash.getParent() != null) root.removeView(splash);
                splash = null;
                TextView t = new TextView(MainActivity.this);
                t.setText(text);
                t.setTextColor(getResources().getColor(R.color.ferry_ink));
                t.setBackgroundColor(getResources().getColor(R.color.ferry_bg));
                t.setPadding(48, 120, 48, 48);
                t.setTextSize(14);
                root.addView(t, new FrameLayout.LayoutParams(-1, -1));
            }
        });
    }

    private void hideSplash() {
        runOnUiThread(new Runnable() {
            public void run() {
                if (splash != null) {
                    splash.animate().alpha(0f).setDuration(260).withEndAction(new Runnable() {
                        public void run() {
                            if (splash != null && splash.getParent() != null) root.removeView(splash);
                            splash = null;
                        }
                    }).start();
                }
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        // the notification exists for a person who cannot see the app; this is the moment it stops
        // being needed, and the moment before it is needed again
        FerryService.setOnScreen(true);
        pushPermState();
        // back from the "install unknown apps" switch: continue the install already asked for
        Update.resume(this);
    }

    @Override
    protected void onPause() {
        super.onPause();
        FerryService.setOnScreen(false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent == null) return;
        if (intent.getData() != null) offer(intent.getData(), "");
        // singleTask: a second share from another app arrives here rather than in a new activity.
        // The reload is what makes it visible: the page lists the share folder when it loads.
        if (ingestShare(intent) > 0 && web != null) {
            try { web.reload(); } catch (Throwable t) {}
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        android.util.Log.i("FERRY", "a picker returned: request " + requestCode + ", result " + resultCode
                + (data == null ? ", nothing chosen" : ""));
        if (data == null) return;
        if (requestCode == PICK_SHARE) {
            // a multiple selection arrives as a clip, not as getData(): the first version offered
            // one file and silently dropped the rest
            int n = 0;
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++) {
                    Uri u = data.getClipData().getItemAt(i).getUri();
                    if (u != null && offer(u, "")) n++;
                }
            } else if (data.getData() != null) {
                if (offer(data.getData(), "")) n++;
            }
            if (n == 0) Toast.makeText(this, getString(R.string.offer_failed), Toast.LENGTH_SHORT).show();
            if (web != null) web.reload();
            return;
        }
        if (requestCode == PICK_TREE) {
            final Uri tree = data.getData();
            if (tree == null) return;
            Toast.makeText(this, getString(R.string.folder_reading), Toast.LENGTH_SHORT).show();
            new Thread(new Runnable() {
                public void run() {
                    final int n = offerTree(tree);
                    runOnUiThread(new Runnable() {
                        public void run() {
                            Toast.makeText(MainActivity.this, getString(R.string.folder_offered, n), Toast.LENGTH_LONG).show();
                            if (web != null) web.reload();
                        }
                    });
                }
            }).start();
        }
    }

    /** The phone's own folder picker. Every file inside it is offered, keeping its own path. */
    private void openFolderPicker() {
        try {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            // The gate reads the system's start line to know which picker is in front, and on
            // 2026-12-14 that line said the file picker while nothing in this app said why. The app
            // says now: what it was asked for, what it is starting, and - below - when it falls back.
            android.util.Log.i("FERRY", "starting the folder picker: " + i.getAction());
            startActivityForResult(i, PICK_TREE);
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "the folder picker could not be started, so the file picker opens instead: " + t, t);
            openPicker();
        }
    }

    /** The phone's own picker. Nothing in FERRY reads the device without it. */
    private void openPicker() {
        try {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            android.util.Log.i("FERRY", "starting the file picker: " + i.getAction());
            startActivityForResult(i, PICK_SHARE);
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "could not open the picker: " + t, t);
        }
    }

    private boolean offer(Uri uri, String rel) {
        String name = FerryService.nameOf(this, uri);
        File dir = new File(new File(FerryService.dataDir(this), "share"), rel == null ? "" : rel);
        dir.mkdirs();
        File dest = new File(dir, name);
        InputStream in = null;
        FileOutputStream out = null;
        try {
            in = getContentResolver().openInputStream(uri);
            if (in == null) throw new java.io.IOException("no stream for " + uri);
            out = new FileOutputStream(dest);
            byte[] buf = new byte[65536];
            int r;
            while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
            in.close();
            out.close();
            android.util.Log.i("FERRY", "offering " + (rel == null || rel.length() == 0 ? name : rel + "/" + name));
            Toast.makeText(this, getString(R.string.offered, name), Toast.LENGTH_SHORT).show();
            return true;
        } catch (Exception e) {
            android.util.Log.e("FERRY", "could not offer " + uri + ": " + e, e);
            try { if (in != null) in.close(); } catch (Exception ignored) {}
            try { if (out != null) out.close(); } catch (Exception ignored) {}
            Toast.makeText(this, getString(R.string.offer_failed), Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    /* A folder is a tree the system granted us, so it is walked by document id rather than by
     * path. Every file inside keeps its place under the folder's own name, and the cap is there so
     * that a folder somebody picked by accident cannot fill the phone. */
    private int offerTree(Uri tree) {
        String root = FerryService.nameOf(this, tree);
        if (root == null || root.length() == 0 || "file".equals(root)) root = "folder";
        return offerTreeDir(tree, root, 0, new int[]{0});
    }

    private int offerTreeDir(Uri tree, String rel, int depth, int[] count) {
        if (depth > 8 || count[0] >= 500) return count[0];
        Uri children = android.provider.DocumentsContract.buildChildDocumentsUriUsingTree(tree,
                android.provider.DocumentsContract.getTreeDocumentId(tree));
        android.database.Cursor cur = null;
        try {
            cur = getContentResolver().query(children, new String[]{
                    android.provider.DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    android.provider.DocumentsContract.Document.COLUMN_MIME_TYPE}, null, null, null);
            while (cur != null && cur.moveToNext()) {
                if (count[0] >= 500) break;
                String id = cur.getString(0);
                String name = cur.getString(1);
                String mime = cur.getString(2);
                Uri doc = android.provider.DocumentsContract.buildDocumentUriUsingTree(tree, id);
                if (android.provider.DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    offerTreeDir(tree, rel + "/" + FerryEngine.safeName(name), depth + 1, count);
                } else {
                    if (offer(doc, rel)) count[0]++;
                }
            }
        } catch (Throwable t) {
            android.util.Log.e("FERRY", "folder walk stopped at " + rel + ": " + t, t);
        } finally {
            try { if (cur != null) cur.close(); } catch (Exception ignored) {}
        }
        return count[0];
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        if (localEngine != null) { localEngine.stop(); localEngine = null; }
        super.onDestroy();
    }

    /** The one thing the page cannot do itself: open the phone's picker. */
    /* the updater talks to the page from a worker thread, so every message goes through the UI
       thread before it touches the WebView */
    static void js(final String code) {
        final MainActivity a = live;
        if (a == null || a.web == null) return;
        a.runOnUiThread(new Runnable() {
            @Override public void run() {
                try { a.web.evaluateJavascript(code, null); } catch (Throwable e) {}
            }
        });
    }

    /* The strip above and below the page belongs to the window, not the page. The page tells us
     * its theme when it applies one, but that only lands if the page applies a theme after the
     * bridge exists: on 2026-12-14 his home screen was a light page sitting under a black bar,
     * because the window kept the dark default from styles.xml and never heard otherwise. So
     * the theme is read out of the page once it has finished loading as well - the same fact
     * from the other side, and it cannot miss. */
    /* The gate has to see the state his phone was in - mobile data, no hotspot - on an emulator that
     * always has a LAN address, and a state that can only be photographed once on one phone is a
     * state nobody checks again. So the app takes exactly one extra and nothing else: a forced
     * address state, which it appends to its OWN engine URL as the page's test parameters. It cannot
     * be pointed at another address, the value is one of three words, and every use is logged with
     * TEST in the line so a run that used it can never be mistaken for a normal one. Without the
     * extra this returns an empty string and the app loads exactly what it always loaded. */
    private String testAddrQuery() {
        String v = null;
        try { v = getIntent() == null ? null : getIntent().getStringExtra("ferry.addrstate"); } catch (Throwable t) { v = null; }
        if (v == null) return "";
        if (!v.equals("carrier") && !v.equals("wifi") && !v.equals("none")) {
            android.util.Log.i("FERRY", "TEST: ferry.addrstate=" + v + " is not one of carrier, wifi, none - ignored");
            return "";
        }
        android.util.Log.i("FERRY", "TEST: address state forced to " + v + " by intent extra");
        return "?addrstate=" + v + "&testmode=addr";
    }

    private void applyPageTheme(final WebView v) {
        if (Build.VERSION.SDK_INT < 19 || v == null) return;
        v.evaluateJavascript(
            "(function(){try{var d=document.documentElement;var t=d.getAttribute('data-theme');" +
            "if(!t){var m=String(d.className||'').match(/theme-(dark|light)/);t=m?m[1]:'';}" +
            "return t||'';}catch(e){return '';}})()",
            new android.webkit.ValueCallback<String>() {
                @Override public void onReceiveValue(String value) {
                    String t = value == null ? "" : value.replace("\"", "").trim();
                    if (t.length() == 0) return;
                    android.util.Log.i("FERRY", "window theme from the page: " + t);
                    applyWindowTheme(!"light".equals(t));
                }
            });
    }

    private void applyWindowTheme(final boolean dark) {
        runOnUiThread(new Runnable() {
            public void run() {
                int bg = dark ? 0xFF071018 : 0xFFE9F2F4;
                root.setBackgroundColor(bg);
                web.setBackgroundColor(bg);
                getWindow().setStatusBarColor(bg);
                getWindow().setNavigationBarColor(bg);
                android.view.View d = getWindow().getDecorView();
                int f = d.getSystemUiVisibility();
                if (dark) f &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR; else f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                if (Build.VERSION.SDK_INT >= 26) {
                    if (dark) f &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR; else f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                }
                d.setSystemUiVisibility(f);
            }
        });
    }

    private class Bridge {
        /* What the page did, in the page's own words. The gate reads the app's log to know which
         * picker was asked for, and on 2026-12-14 the app could only say which one IT started - not
         * which control the tap reached. The page says that now, so a press that lands on the wrong
         * control is a fact in the log instead of a reconstruction from rectangles. */
        /* Where the WebView sits on the screen, in device pixels, as "x,y". The page reports a
         * control's position inside its own viewport, and the viewport does not start at the top of
         * the screen: on 2026-12-14 the status bar was 48 device pixels tall, the gate tapped the
         * page's coordinate as if it were the screen's, and a press 2 pixels above the boundary
         * between "Choose files" and "Choose folder" landed on "Choose files" - which then read as
         * the app opening the wrong picker. A coordinate without its origin is half a coordinate. */
        @JavascriptInterface
        public String webOrigin() {
            try {
                int[] loc = new int[2];
                if (web != null) web.getLocationOnScreen(loc);
                return loc[0] + "," + loc[1];
            } catch (Throwable t) {
                return "0,0";
            }
        }

        @JavascriptInterface
        public void note(String what) {
            android.util.Log.i("FERRY", "page: " + what);
        }

        @JavascriptInterface
        public void pickFolder() {
            runOnUiThread(new Runnable() {
                public void run() {
                    android.util.Log.i("FERRY", "the page asked for the folder picker");
                    if (Build.VERSION.SDK_INT <= 32
                            && checkSelfPermission("android.permission.READ_EXTERNAL_STORAGE") != android.content.pm.PackageManager.PERMISSION_GRANTED
                            && !getPreferences(MODE_PRIVATE).getBoolean("filesAsked", false)) {
                        getPreferences(MODE_PRIVATE).edit().putBoolean("filesAsked", true).apply();
                        requestPermissions(new String[]{"android.permission.READ_EXTERNAL_STORAGE"}, 8);
                        return;
                    }
                    openFolderPicker();
                }
            });
        }

        @JavascriptInterface
        public void pickShare() {
            runOnUiThread(new Runnable() {
                public void run() {
                    android.util.Log.i("FERRY", "the page asked for the file picker");
                    // The first time he picks a file is the moment to ask for the one permission
                    // that touches files, and the picker still opens on a no: the picker's own
                    // per-file grant is what the app reads with.
                    if (Build.VERSION.SDK_INT <= 32
                            && checkSelfPermission("android.permission.READ_EXTERNAL_STORAGE") != android.content.pm.PackageManager.PERMISSION_GRANTED
                            && !getPreferences(MODE_PRIVATE).getBoolean("filesAsked", false)) {
                        getPreferences(MODE_PRIVATE).edit().putBoolean("filesAsked", true).apply();
                        requestPermissions(new String[]{"android.permission.READ_EXTERNAL_STORAGE"}, 8);
                        return;
                    }
                    openPicker();
                }
            });
        }

        @JavascriptInterface
        public void setTheme(String t) { applyWindowTheme(!"light".equals(t)); }

        /* The hotspot is the one thing on this phone that makes the address work, and the page says
         * so when it has no reachable address. This opens the screen where it is switched on rather
         * than telling him to go and find it. The literal string is the constant: it exists from
         * API 26 and the app installs down to 23, where the constant is not in the SDK it compiles
         * against. If the OEM moved it, the wireless settings screen is one level up from it. */
        @JavascriptInterface
        public void openHotspotSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        startActivity(new android.content.Intent("android.settings.WIFI_TETHER_SETTINGS"));
                    } catch (Throwable t) {
                        try {
                            startActivity(new android.content.Intent(android.provider.Settings.ACTION_WIRELESS_SETTINGS));
                        } catch (Throwable t2) {
                            android.util.Log.i("FERRY", "no hotspot settings screen on this phone: " + t2);
                        }
                    }
                }
            });
        }

        @JavascriptInterface
        public String platform() { return "android"; }

        /* The access screen asks the phone what it actually decided, never what the page assumes.
         * granted  - the system says yes
         * askable  - never asked, so the dialog can still appear
         * denied   - asked and refused, but Android will still show the dialog
         * blocked  - refused for good: only the system settings can change it now
         * notneeded- this Android predates the runtime permission, nothing to ask */
        @JavascriptInterface
        public String permState() {
            String n;
            if (Build.VERSION.SDK_INT < 33) {
                n = "notneeded";
            } else if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                n = "granted";
            } else if (!getPreferences(MODE_PRIVATE).getBoolean("notifAsked", false)) {
                n = "askable";
            } else if (shouldShowRequestPermissionRationale("android.permission.POST_NOTIFICATIONS")) {
                n = "denied";
            } else {
                n = "blocked";
            }
            return "{\"sdk\":" + Build.VERSION.SDK_INT
                    + ",\"notifications\":\"" + n + "\""
                    + ",\"files\":\"" + filesState() + "\"}";
        }

        /* Reading a file the system hands over. On 13 and later the picker grants each file by
         * itself and no storage permission exists to ask for, so the honest answer there is
         * "not needed" - not a prompt that cannot appear. */
        private String filesState() {
            if (Build.VERSION.SDK_INT > 32) return "notneeded";
            if (checkSelfPermission("android.permission.READ_EXTERNAL_STORAGE") == android.content.pm.PackageManager.PERMISSION_GRANTED) return "granted";
            if (!getPreferences(MODE_PRIVATE).getBoolean("filesAsked", false)) return "askable";
            if (shouldShowRequestPermissionRationale("android.permission.READ_EXTERNAL_STORAGE")) return "denied";
            return "blocked";
        }

        /* The real prompt for it. It is asked the first time he opens the picker, because that is
         * the moment the permission is for, and again from the access screen whenever he wants. */
        @JavascriptInterface
        public void askFiles() {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (Build.VERSION.SDK_INT > 32) { pushPermState(); return; }
                    getPreferences(MODE_PRIVATE).edit().putBoolean("filesAsked", true).apply();
                    requestPermissions(new String[]{"android.permission.READ_EXTERNAL_STORAGE"}, 8);
                }
            });
        }

        /* The one real prompt this app has. The answer comes back through onRequestPermissionsResult. */
        @JavascriptInterface
        public void askNotifications() {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (Build.VERSION.SDK_INT < 33) { pushPermState(); return; }
                    getPreferences(MODE_PRIVATE).edit().putBoolean("notifAsked", true).apply();
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
                }
            });
        }

        /* A permission refused for good cannot be asked again from inside the app: the honest button
         * is the one that opens the screen where it can be changed. */
        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName())));
                    } catch (Throwable t) {
                        android.util.Log.e("FERRY", "could not open app settings: " + t, t);
                    }
                }
            });
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName());
                        startActivity(i);
                    } catch (Throwable t) {
                        try {
                            startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (Throwable t2) {
                            android.util.Log.e("FERRY", "could not open notification settings: " + t2, t2);
                        }
                    }
                }
            });
        }

        /* Stop serving: nothing new accepted, transfers already running finish, then the engine
         * goes and the notification with it. The page says the same sentence next to the button. */
        @JavascriptInterface
        public void stopServing() {
            android.util.Log.i("FERRY", "stop serving requested from the page");
            FerryService.stopServing();
        }

        @JavascriptInterface
        public boolean isServing() { return FerryService.getPort() > 0; }

        @JavascriptInterface
        public String version() { return FerryService.version(MainActivity.this); }

        /* The update row asks these three things in order: may this app install at all, what does
           the router say, and then - only if the person asked - install it. */
        @JavascriptInterface
        public String updateState() {
            return Update.needsUnknownSources(MainActivity.this) ? "needsource" : "ready";
        }

        @JavascriptInterface
        public void openUpdateSettings() {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() { Update.openUnknownSources(MainActivity.this); }
            });
        }

        @JavascriptInterface
        public void checkUpdate(final String feedUrl) {
            new Thread(new Runnable() {
                @Override public void run() { Update.check(MainActivity.this, feedUrl); }
            }).start();
        }

        @JavascriptInterface
        public void installUpdate(final String url, final String sha, final long size, final String name) {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override public void run() { Update.request(MainActivity.this, url, sha, size, name); }
            });
        }

        /* Where the page's own controls are, in device pixels, logged so the gate can press them
         * instead of guessing. WebView content is not in the accessibility tree, so a gate that
         * presses coordinates read off an earlier frame is measuring the layout it remembers, not
         * the one on screen - and the layout mirrors and re-wraps when the app is switched to
         * Arabic, which the gate does before it presses anything. */
        @JavascriptInterface
        public void mark(String json) {
            try { android.util.Log.i("FERRY", "MARK " + json); } catch (Throwable t) {}
        }

        /* the arrival notification is the one setting a person can switch off; serving keeps its
         * own notification whatever they choose */
        @JavascriptInterface
        public boolean notifyArrivals() { return FerryService.arrivalsWanted(MainActivity.this); }

        @JavascriptInterface
        public void setNotifyArrivals(boolean on) { FerryService.setArrivalsWanted(MainActivity.this, on); }

        /* The settings file a person can keep. It goes where they can find it - Downloads - because
         * a backup only the app can reach is not a backup. MediaStore on 29 and later; the plain
         * public folder below that, which needs a permission this app does not ask for, so it
         * returns empty and the page says so rather than claiming a file it did not write. */
        @JavascriptInterface
        public String saveSettings(String json) {
            String name = "FERRY-settings.json";
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    android.content.ContentValues cv = new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                    cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                    android.net.Uri uri = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) return "";
                    java.io.OutputStream os = getContentResolver().openOutputStream(uri);
                    if (os == null) return "";
                    os.write(json.getBytes("UTF-8"));
                    os.close();
                    return "Download/" + name;
                }
                java.io.File dir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS);
                if (!dir.exists() && !dir.mkdirs()) return "";
                java.io.FileOutputStream fos = new java.io.FileOutputStream(new java.io.File(dir, name));
                fos.write(json.getBytes("UTF-8"));
                fos.close();
                return "Download/" + name;
            } catch (Throwable t) {
                android.util.Log.w("FERRY", "settings export failed: " + t);
                return "";
            }
        }
    }
}
