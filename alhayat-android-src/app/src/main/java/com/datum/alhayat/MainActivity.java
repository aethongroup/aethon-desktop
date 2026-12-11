package com.datum.alhayat;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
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
   room, and a tapped notification does the same.

   Notifications: the page keeps the room's socket, so the page is what knows a message arrived.
   When the app is in the background the page hands the room name and the text to AlHayatNative
   below, and this side posts it as a real Android notification. KeepAlive holds the process up
   so that socket is not frozen while the person is in a room. */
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
        Intent it = getIntent();
        if (it != null && it.getData() != null) {
            String p = it.getData().getPath();
            if (p != null && p.startsWith("/r/")) path = p;
        }
        if (it != null && it.getStringExtra("room") != null) {
            room = it.getStringExtra("room");
            if (room.length() >= 4) path = "/r/" + room;
        }
        KeepAlive.channels(this);
        /* no permission is asked here on purpose: each one is asked at the moment it is used, with
           the app's own reason first. The notification permission is asked when a room is joined,
           because that is the moment a notification can actually happen. */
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
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient());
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
        web.loadUrl("http://127.0.0.1:" + port + path);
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
        if (hasFocus) goImmersive();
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
        public void keepAlive(String roomName, String roomId) {
            room = roomId == null ? "" : roomId;
            /* No notification request here. Starting a room is not a moment the person can see a
               reason for: the dialog used to land in front of a teacher who had just typed their
               name. The page asks through requestPermission("notify") when somebody else joins the
               room, and the room works with the answer "no". */
            Intent svc = new Intent(MainActivity.this, KeepAlive.class);
            svc.putExtra("roomName", roomName == null ? "" : roomName);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);
            else startService(svc);
        }

        @JavascriptInterface
        public void sleep() {
            stopService(new Intent(MainActivity.this, KeepAlive.class));
        }

        @JavascriptInterface
        public void notify(String title, String body) {
            post(title, body);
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
                    requestPermissions(new String[]{perm}, "mic".equals(kind) ? REQ_MIC : REQ_NOTIFY);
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
                        askedBefore("notify");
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

        @JavascriptInterface
        public String token() {
            try {
                Class<?> c = Class.forName("com.datum.alhayat.Push");
                Object v = c.getMethod("token", Context.class).invoke(null, MainActivity.this);
                return v == null ? "" : (String) v;
            } catch (Throwable e) {
                return "";
            }
        }
    }

    /* ---- permissions, one at a time, at the moment of use -------------------- */
    private static final int REQ_NOTIFY = 9, REQ_MIC = 11, REQ_FILE = 501;

    private SharedPreferences prefs() { return getSharedPreferences("alhayat.perms", MODE_PRIVATE); }
    private void askedBefore(String kind) { prefs().edit().putBoolean("asked." + kind, true).apply(); }
    private boolean wasAsked(String kind) { return prefs().getBoolean("asked." + kind, false); }

    private String androidPermission(String kind) {
        if ("mic".equals(kind)) return Manifest.permission.RECORD_AUDIO;
        if ("notify".equals(kind)) return "android.permission.POST_NOTIFICATIONS";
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
        String kind = code == REQ_MIC ? "mic" : code == REQ_NOTIFY ? "notify" : null;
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

    private void post(String title, String body) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Intent open = new Intent(this, MainActivity.class);
        open.putExtra("room", room);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent pi = PendingIntent.getActivity(this, (int) System.currentTimeMillis(), open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, KeepAlive.CHANNEL_CHAT)
                : new Notification.Builder(this);
        b.setContentTitle(title == null || title.isEmpty() ? "الحياة" : title)
                .setContentText(body == null ? "" : body)
                .setStyle(new Notification.BigTextStyle().bigText(body == null ? "" : body))
                .setSmallIcon(R.mipmap.ic_launcher_monochrome)
                .setAutoCancel(true)
                .setContentIntent(pi);
        nm.notify((int) (System.currentTimeMillis() & 0xffff), b.build());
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
