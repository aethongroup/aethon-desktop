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

    @Override
    public void onCreate(Bundle savedInstanceState) {
        mark("onCreate");
        super.onCreate(savedInstanceState);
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

        mark("bridge-ready");
        /* the WebView's own first drawn frame: a one-shot OnDrawListener, which needs no API level
           (postVisualStateCallback does not resolve against this compileSdk) */
        try {
            final WebView wv = getBridge().getWebView();
            /* A listener cannot name itself inside its own initializer ("variable dl might not have
               been initialized"), so it removes itself through a one-element holder filled on the
               next line. This is the fault that killed the APK build; java-check compiles it now. */
            final android.view.ViewTreeObserver.OnDrawListener[] holder = new android.view.ViewTreeObserver.OnDrawListener[1];
            final android.view.ViewTreeObserver.OnDrawListener dl = new android.view.ViewTreeObserver.OnDrawListener() {
                private boolean once = false;
                @Override public void onDraw() {
                    if (once) return;
                    once = true;
                    mark("webview-first-frame");
                    wv.post(new Runnable() {
                        public void run() {
                            try { wv.getViewTreeObserver().removeOnDrawListener(holder[0]); } catch (Throwable t) {}
                        }
                    });
                }
            };
            holder[0] = dl;
            wv.getViewTreeObserver().addOnDrawListener(dl);
        } catch (Throwable t) { mark("no-first-frame-hook"); }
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
            /* The page's own answer, printed where the gate reads it. The resume check used to
               grep for a line nothing in this tree emitted, so it could never pass and proved
               nothing; this is the line it reads now. */
            @JavascriptInterface
            public void log(final String text) { Log.i("EONSTART", String.valueOf(text)); }
        }, "eonAndroid");
        mark("onCreate-done");
    }

    /* Coming back from the background is its own path, and the gate now exercises it: HOME, then
       start again. The page answers for itself - what it thinks its visibility is, whether the
       cover is still up, and whether the app has reported its first paint - and if the app is not
       painted the cover goes back up rather than leaving a half-drawn screen. The cover is the
       page's own node, so the page is what puts it back: EONOpen.recover() is the hook, and the
       wrapper only asks for it. */
    @Override
    public void onResume() {
        super.onResume();
        mark("onResume");
        try {
            getBridge().getWebView().evaluateJavascript(
                "(function(){try{"
                + "var vis=(document.visibilityState||'unknown');"
                + "var cover=document.getElementById('eon-open')||document.querySelector('.eon-open');"
                + "var up=!!(window.__eonAppUpAt);"
                + "var showing=!!cover&&cover.style.display!=='none'&&!cover.classList.contains('gone');"
                + "var line='after resume vis='+vis+' hidden='+(up?'false':'true')"
                + "  +' cover='+(showing?'up':'gone')+' painted='+(up?'1':'0');"
                + "if(window.eonAndroid&&eonAndroid.log)eonAndroid.log(line);"
                + "if(!up&&window.EONOpen&&typeof EONOpen.recover==='function')EONOpen.recover();"
                + "}catch(e){if(window.eonAndroid&&eonAndroid.log)eonAndroid.log('after resume vis=unknown hidden=true error='+e);}})()",
                null);
        } catch (Throwable t) {
            mark("no-resume-probe");
        }
    }
}
