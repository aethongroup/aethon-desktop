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
import android.util.Log;
import android.view.View;
import android.webkit.WebView;
import android.webkit.JavascriptInterface;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "EON";

    /**
     * Bring the page back to the front after another activity has covered it.
     *
     * A WebView behind the camera or a file chooser is told its view is not
     * visible, and the browser freezes the page: timers stop, paint stops, and
     * the page cannot bring itself back. The framework's own pause/resume pair
     * is not enough for that, because the view never became visible again from
     * the page's point of view. Toggling the view's visibility in one message
     * tells the view hierarchy it is visible, which releases the frozen page,
     * and no frame is drawn between the two calls.
     *
     * The page reports its own state 1.5 s later: this line, not the absence of
     * a crash, is what says the page is alive.
     */
    private void bringPageBack(String why) {
        final WebView web = getBridge() == null ? null : getBridge().getWebView();
        if (web == null) {
            return;
        }
        try {
            web.onResume();
            web.resumeTimers();
            Log.i(TAG, "lifecycle web resumed (" + why + ")");
            web.setVisibility(View.INVISIBLE);
            web.setVisibility(View.VISIBLE);
            web.requestFocus();
            Log.i(TAG, "lifecycle page brought back (" + why + ")");
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    web.evaluateJavascript(
                            "(function(){try{return 'vis='+document.visibilityState"
                          + "+' hidden='+document.hidden}catch(e){return 'err '+e}})()",
                            new android.webkit.ValueCallback<String>() {
                                @Override
                                public void onReceiveValue(String v) {
                                    Log.i(TAG, "after " + why + " " + v);
                                }
                            });
                }
            }, 1500);
        } catch (Throwable t) {
            Log.i(TAG, "lifecycle bring back failed: " + t);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        Log.i(TAG, "lifecycle resume");
        bringPageBack("resume");
    }

    @Override
    protected void onPause() {
        Log.i(TAG, "lifecycle pause");
        super.onPause();
    }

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

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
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
        }, "eonAndroid");
    }
}
