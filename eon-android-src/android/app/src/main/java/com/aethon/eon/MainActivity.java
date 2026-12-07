package com.aethon.eon;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.role.RoleManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private String[] runtimeFor(String id) {
        switch (id) {
            case "camera": return new String[]{Manifest.permission.CAMERA};
            case "mic": return new String[]{Manifest.permission.RECORD_AUDIO};
            case "geo": return new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
            case "contacts": return new String[]{Manifest.permission.READ_CONTACTS};
            case "media":
                return Build.VERSION.SDK_INT >= 33
                    ? new String[]{Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_AUDIO}
                    : new String[]{Manifest.permission.READ_EXTERNAL_STORAGE};
            default: return null;
        }
    }
    private boolean granted(String[] p) {
        for (String s : p) if (ContextCompat.checkSelfPermission(this, s) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }
    private boolean usageGranted() {
        try {
            AppOpsManager a = (AppOpsManager) getSystemService(Context.APP_OPS_SERVICE);
            int m = a.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), getPackageName());
            return m == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) { return false; }
    }
    private boolean listenerGranted() {
        String s = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(getPackageName());
    }
    private boolean homeGranted() {
        try {
            Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
            android.content.pm.ResolveInfo r = getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
            return r != null && r.activityInfo != null && getPackageName().equals(r.activityInfo.packageName);
        } catch (Exception e) { return false; }
    }
    private Intent settingsFor(String id) {
        Uri pkg = Uri.parse("package:" + getPackageName());
        switch (id) {
            case "allfiles": return Build.VERSION.SDK_INT >= 30 ? new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, pkg) : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg);
            case "notifaccess": return new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
            case "overlay": return new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg);
            case "battery": return new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            case "usage": return new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            case "home": return new Intent(Settings.ACTION_HOME_SETTINGS);
            case "notif": return new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            default: return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg);
        }
    }
    private void launch(Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(i); } catch (Exception e) {
            try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e2) {}
        }
    }

    /* Startup timing, so a slow first paint can be attributed instead of guessed at: every line below
       prints EONSTART and the milliseconds since the process started. The page adds its own marks
       (app-first-paint) through eonAndroid.mark(). Read with: adb logcat -s EONSTART */
    private static final long T0 = SystemClock.elapsedRealtime();
    private static void mark(String name) { Log.i("EONSTART", name + " " + (SystemClock.elapsedRealtime() - T0) + "ms"); }
    private boolean firstFrameLogged = false;

    /* The cold start's own clock, in the shape the gate reads. EON 1.12.8 was gated and came back
       NOT MEASURED with zero clock lines in the whole logcat dump: no webviewfirstframe, no appup,
       no overlay start/hide. A console.log from the WebView does not reach logcat here, so the page
       cannot report its own clock that way. These are carried out of the page on the same bridge the
       app already uses for its permissions, and logged from the activity - which is why they survive
       where a console line does not. */
    private static final String CLOCK_TAG = "EON";
    private long createdMs, createdWall;
    private boolean pageLogged = false, ovStartLogged = false, ovHideLogged = false, appUpLogged = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        createdMs = SystemClock.uptimeMillis();
        createdWall = System.currentTimeMillis();
        Log.i(CLOCK_TAG, "oncreate start wall=" + createdWall + " elapsed=" + createdMs);
        mark("onCreate");
        super.onCreate(savedInstanceState);
        mark("bridge-ready");
        /* The WebView's first drawn frame, as its own mark. postVisualStateCallback is not in this
           compileSdk (WebView.VisualStateCallback is the API's own name and the nested
           PostVisualStateCallback the earlier build used does not exist), and a one-shot draw
           listener measures the same thing on every API level this app supports. */
        try {
            final WebView wv = getBridge().getWebView();
            wv.post(new Runnable() {
                @Override public void run() {
                    try {
                        wv.getViewTreeObserver().addOnDrawListener(new android.view.ViewTreeObserver.OnDrawListener() {
                            @Override public void onDraw() {
                                if (firstFrameLogged) return;
                                firstFrameLogged = true;
                                mark("webview-first-frame");
                                Log.i(CLOCK_TAG, "webviewfirstframe ms="
                                        + (SystemClock.uptimeMillis() - createdMs)
                                        + " wall=" + System.currentTimeMillis());
                                try { pollPagePaint(wv, 0); } catch (Throwable ignored) {}
                                try { wv.getViewTreeObserver().removeOnDrawListener(this); } catch (Throwable ignored) {}
                            }
                        });
                    } catch (Throwable t) { mark("no-draw-listener"); }
                }
            });
        } catch (Throwable t) { mark("no-draw-listener"); }
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @JavascriptInterface
            public String status() {
                JSONObject o = new JSONObject();
                try {
                    for (String id : new String[]{"camera", "mic", "geo", "contacts", "media"}) {
                        String[] p = runtimeFor(id);
                        boolean g = id.equals("geo") ? (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED || ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) : granted(p);
                        boolean asked = getSharedPreferences("eonperm", MODE_PRIVATE).getBoolean(id, false);
                        o.put(id, g ? "granted" : (asked && !ActivityCompat.shouldShowRequestPermissionRationale(MainActivity.this, p[0]) ? "denied" : (asked ? "denied" : "default")));
                    }
                    o.put("allfiles", Build.VERSION.SDK_INT >= 30 ? (Environment.isExternalStorageManager() ? "granted" : "default") : "default");
                    o.put("notifaccess", listenerGranted() ? "granted" : "default");
                    o.put("overlay", Settings.canDrawOverlays(MainActivity.this) ? "granted" : "default");
                    PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                    o.put("battery", pm.isIgnoringBatteryOptimizations(getPackageName()) ? "granted" : "default");
                    o.put("usage", usageGranted() ? "granted" : "default");
                    o.put("home", homeGranted() ? "granted" : "default");
                } catch (Exception e) {}
                return o.toString();
            }
            @JavascriptInterface
            public void request(final String id) {
                final String[] p = runtimeFor(id);
                runOnUiThread(new Runnable() { public void run() {
                    if (p != null) {
                        getSharedPreferences("eonperm", MODE_PRIVATE).edit().putBoolean(id, true).apply();
                        ActivityCompat.requestPermissions(MainActivity.this, p, 4242);
                    } else launch(settingsFor(id));
                }});
            }
            @JavascriptInterface
            public void open(final String id) {
                runOnUiThread(new Runnable() { public void run() { launch(settingsFor(id)); } });
            }
            @JavascriptInterface
            public void openSettings() { open("notif"); }
            @JavascriptInterface
            public void mark(final String name) { MainActivity.mark("js-" + name); }
        }, "eonAndroid");
        mark("onCreate-done");
    }

    /**
     * A WebView that sat behind another activity comes back with its page
     * frozen: resumeTimers on its own does not release it, a visibility toggle
     * in the same message does. The page then reports its own
     * document.visibilityState, which is what the gate reads - not the absence
     * of a crash.
     */

    /* The page's own clock, read out of the page: its first paint, its own report that it is up
       (`window.__eonAppUp`, written after the app's second animation frame), and the opening
       overlay's start and hide (`window.__eonOverlay`, written by eon-open.js). All three are the
       numbers the rule is measured on; none of them can be inferred from a frame strip at 1.2-1.5 s
       a frame. Polled, because a page that has painted may still be running its first script. */
    private void pollPagePaint(final WebView web, final int attempt) {
        final String js = "(function(){try{"
                + "var e=performance.getEntriesByType?performance.getEntriesByType('paint'):[];"
                + "var fp=-1,fcp=-1;for(var i=0;i<e.length;i++){"
                + "if(e[i].name==='first-paint')fp=Math.round(e[i].startTime);"
                + "if(e[i].name==='first-contentful-paint')fcp=Math.round(e[i].startTime);}"
                + "var o=(typeof performance.timeOrigin==='number')?performance.timeOrigin:"
                + "((performance.timing&&performance.timing.navigationStart)||0);"
                + "var ov=window.__eonOverlay||{};"
                + "return 'fp='+fp+' fcp='+fcp+' navwall='+Math.round(o)"
                + "+' now='+Math.round(performance.now())"
                + "+' appup='+(typeof window.__eonAppUp==='number'?window.__eonAppUp:-1)"
                + "+' ovstart='+(typeof ov.start==='number'?ov.start:-1)"
                + "+' ovhide='+(typeof ov.hide==='number'?ov.hide:-1);"
                + "}catch(x){return 'fp=-1 fcp=-1 navwall=0 now=0 appup=-1 ovstart=-1 ovhide=-1 err='+x}})()";
        web.evaluateJavascript(js, value -> {
            String v = value == null ? "" : value.replace("\"", "");
            boolean painted = v.matches(".*fp=\\d+.*") || v.matches(".*fcp=\\d+.*");
            if (painted && !pageLogged) {
                pageLogged = true;
                Log.i(CLOCK_TAG, "pagepaint ms=" + (SystemClock.uptimeMillis() - createdMs)
                        + " wall=" + System.currentTimeMillis() + " " + v);
            }
            long appUp = clockNum(v, "appup");
            if (!appUpLogged && appUp >= 0) {
                appUpLogged = true;
                Log.i(CLOCK_TAG, "appup nav=" + appUp);
            }
            long ovStart = clockNum(v, "ovstart"), ovHide = clockNum(v, "ovhide");
            if (!ovStartLogged && ovStart >= 0) {
                ovStartLogged = true;
                Log.i(CLOCK_TAG, "overlay start nav=" + ovStart);
            }
            if (!ovHideLogged && ovHide >= 0) {
                ovHideLogged = true;
                Log.i(CLOCK_TAG, "overlay hide nav=" + ovHide);
            }
            if (!(pageLogged && ovStartLogged && ovHideLogged && appUpLogged) && attempt < 80) {
                web.postDelayed(() -> pollPagePaint(web, attempt + 1), 250);
            } else if (!pageLogged) {
                Log.i(CLOCK_TAG, "pagepaint ms=-1 wall=0 none " + v);
            }
        });
    }

    private static long clockNum(String v, String key) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(key + "=(-?\\d+)").matcher(v);
        return m.find() ? Long.parseLong(m.group(1)) : -1;
    }

    @Override
    public void onResume() {
        super.onResume();
        try {
            final WebView w = getBridge().getWebView();
            w.onResume();
            w.resumeTimers();
            w.setVisibility(android.view.View.INVISIBLE);
            w.setVisibility(android.view.View.VISIBLE);
            w.postDelayed(new Runnable() {
                public void run() {
                    try {
                        w.evaluateJavascript(
                                "(function(){return 'vis='+document.visibilityState+' hidden='+document.hidden;})()",
                                new android.webkit.ValueCallback<String>() {
                                    public void onReceiveValue(String v) {
                                        Log.i("EON", "after resume " + v);
                                    }
                                });
                    } catch (Exception e) {
                        Log.i("EON", "after resume could not be asked " + e);
                    }
                }
            }, 1200);
        } catch (Exception e) {
            Log.i("EON", "after resume failed " + e);
        }
    }

    @Override
    public void onPause() {
        try { getBridge().getWebView().onPause(); } catch (Exception e) {}
        super.onPause();
    }
}
