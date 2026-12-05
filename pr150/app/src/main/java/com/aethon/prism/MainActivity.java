package com.aethon.prism;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.app.AppOpsManager;
import android.content.Context;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.view.View;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/**
 * PRISM Android host.
 * Exposes window.AndroidPerm to the web app:
 *   AndroidPerm.get(kind)      -> "granted" | "denied" | "prompt"
 *   AndroidPerm.request(kind)  -> opens the real system runtime prompt
 *   AndroidPerm.settings(kind) -> opens the OS screen for that permission
 * and answers WebChromeClient.onPermissionRequest for camera/mic/screen.
 */
public class MainActivity extends Activity {

    private WebView web;
    private PermissionRequest pendingWeb;
    private ValueCallback<Uri[]> fileCb;
    private static final int REQ_PERM = 4101;
    private static final int REQ_FILE = 4102;
    private String pendingKind;

    private static final Map<String, String[]> PERMS = new HashMap<>();
    static {
        PERMS.put("cam", new String[]{Manifest.permission.CAMERA});
        PERMS.put("mic", new String[]{Manifest.permission.RECORD_AUDIO});
        PERMS.put("notif", Build.VERSION.SDK_INT >= 33
                ? new String[]{Manifest.permission.POST_NOTIFICATIONS}
                : new String[]{});
        PERMS.put("store", Build.VERSION.SDK_INT >= 33
                ? new String[]{
                    Manifest.permission.READ_MEDIA_IMAGES,
                    Manifest.permission.READ_MEDIA_VIDEO,
                    Manifest.permission.READ_MEDIA_AUDIO}
                : new String[]{
                    Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE});
        PERMS.put("loc", new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION});
        PERMS.put("contacts", new String[]{Manifest.permission.READ_CONTACTS});
        PERMS.put("scr", new String[]{}); // screen capture: system dialog per session, no runtime perm
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        if (BuildConfig.GATE_DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        web.addJavascriptInterface(new Bridge(), "AndroidPerm");
        web.addJavascriptInterface(new AethonUpdate(this), "AethonUpdate");
        immersive();
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(() -> {
                    pendingWeb = req;
                    ArrayList<String> need = new ArrayList<>();
                    for (String r : req.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)
                                && !granted(Manifest.permission.CAMERA)) need.add(Manifest.permission.CAMERA);
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)
                                && !granted(Manifest.permission.RECORD_AUDIO)) need.add(Manifest.permission.RECORD_AUDIO);
                    }
                    if (need.isEmpty()) {
                        req.grant(req.getResources());
                        pendingWeb = null;
                    } else {
                        pendingKind = null;
                        requestPermissions(need.toArray(new String[0]), REQ_PERM);
                    }
                });
            }
            @Override
            public void onPermissionRequestCanceled(PermissionRequest req) {
                pendingWeb = null;
            }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                fileCb = cb;
                try {
                    Intent i = params.createIntent();
                    startActivityForResult(i, REQ_FILE);
                    return true;
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
            }
        });
        web.loadUrl("file:///android_asset/index.html");
    }

    private boolean granted(String p) {
        return checkCallingOrSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isSpecial(String k) {
        return "allfiles".equals(k) || "overlay".equals(k) || "battery".equals(k) || "usage".equals(k) || "notifa".equals(k);
    }

    private String specialState(String k) {
        try {
            if ("allfiles".equals(k)) {
                if (Build.VERSION.SDK_INT < 30) return granted(Manifest.permission.READ_EXTERNAL_STORAGE) ? "granted" : "denied";
                return Environment.isExternalStorageManager() ? "granted" : "denied";
            }
            if ("overlay".equals(k)) {
                if (Build.VERSION.SDK_INT < 23) return "granted";
                return Settings.canDrawOverlays(this) ? "granted" : "denied";
            }
            if ("battery".equals(k)) {
                if (Build.VERSION.SDK_INT < 23) return "granted";
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                return pm != null && pm.isIgnoringBatteryOptimizations(getPackageName()) ? "granted" : "denied";
            }
            if ("usage".equals(k)) {
                AppOpsManager ao = (AppOpsManager) getSystemService(Context.APP_OPS_SERVICE);
                int mode = ao.checkOpNoThrow("android:get_usage_stats", android.os.Process.myUid(), getPackageName());
                return mode == AppOpsManager.MODE_ALLOWED ? "granted" : "denied";
            }
            if ("notifa".equals(k)) {
                String l = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
                return l != null && l.contains(getPackageName()) ? "granted" : "denied";
            }
        } catch (Exception e) {}
        return "unknown";
    }

    private Intent specialIntent(String k) {
        String pkg = "package:" + getPackageName();
        if ("allfiles".equals(k) && Build.VERSION.SDK_INT >= 30) return new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse(pkg));
        if ("overlay".equals(k)) return new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(pkg));
        if ("battery".equals(k) && Build.VERSION.SDK_INT >= 23) return new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(pkg));
        if ("usage".equals(k)) return new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        if ("notifa".equals(k)) return new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
        return null;
    }

    private String state(String kind) {
        if (isSpecial(kind)) return specialState(kind);
        String[] list = PERMS.get(kind);
        if (list == null || list.length == 0) return "prompt";
        boolean all = true, asked = false;
        for (String p : list) {
            if (granted(p)) continue;
            all = false;
            if (Build.VERSION.SDK_INT >= 23 && shouldShowRequestPermissionRationale(p)) asked = true;
        }
        if (all) return "granted";
        return asked ? "prompt" : "denied";
    }

    /** Full screen: the app draws edge to edge and the bars stay hidden (swipe from an edge shows them briefly). */
    private void immersive() {
        View v = getWindow().getDecorView();
        v.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    private class Bridge {
        @JavascriptInterface
        public String get(String kind) {
            return state(kind);
        }

        @JavascriptInterface
        public void request(final String kind) {
            runOnUiThread(() -> {
                if (isSpecial(kind)) {
                    try { Intent si = specialIntent(kind); if (si != null) { startActivity(si); return; } } catch (Exception e) {}
                    try {
                        Intent d = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        d.setData(Uri.parse("package:" + getPackageName()));
                        startActivity(d);
                    } catch (Exception ignored) {}
                    return;
                }
                String[] list = PERMS.get(kind);
                if (list == null || list.length == 0) {
                    // notifications on Android < 13 or screen capture: nothing to ask
                    callBack(kind, true);
                    return;
                }
                if (Build.VERSION.SDK_INT < 23) { callBack(kind, true); return; }
                pendingKind = kind;
                requestPermissions(list, REQ_PERM);
            });
        }

        @JavascriptInterface
        public void settings(final String kind) {
            runOnUiThread(() -> {
                try {
                    Intent i;
                    Intent sp = isSpecial(kind) ? specialIntent(kind) : null;
                    if (sp != null) {
                        i = sp;
                    } else if ("notif".equals(kind)) {
                        i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    } else if ("store".equals(kind)) {
                        i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        i.setData(Uri.parse("package:" + getPackageName()));
                    } else {
                        i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        i.setData(Uri.parse("package:" + getPackageName()));
                    }
                    startActivity(i);
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Settings.ACTION_SETTINGS));
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public String platform() {
            return "android-" + Build.VERSION.SDK_INT;
        }
    }

    private void callBack(String kind, boolean ok) {
        if (web == null) return;
        web.evaluateJavascript(
            "window.onNativePermResult&&window.onNativePermResult('" + kind + "'," + ok + ")", null);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code != REQ_PERM) return;
        if (pendingWeb != null) {
            boolean ok = true;
            for (int r : res) if (r != PackageManager.PERMISSION_GRANTED) ok = false;
            if (ok) pendingWeb.grant(pendingWeb.getResources());
            else pendingWeb.deny();
            pendingWeb = null;
        }
        if (pendingKind != null) {
            callBack(pendingKind, "granted".equals(state(pendingKind)));
            pendingKind = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int res, Intent data) {
        super.onActivityResult(code, res, data);
        if (code == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
