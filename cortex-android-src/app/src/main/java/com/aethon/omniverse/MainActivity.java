package com.aethon.omniverse;

import android.app.Activity;
import android.app.UiModeManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/* loaded from: classes.dex */
public class MainActivity extends Activity {
    static final String HOME = "https://appassets.androidplatform.net/index.html";
    static final String HOOK = "(function(){if(window.__pz)return;window.__pz=1;var oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){var a=this;if(a.download&&/^(blob|data):/.test(a.href)){fetch(a.href).then(function(r){return r.blob()}).then(function(b){var fr=new FileReader();fr.onload=function(){var s=String(fr.result),i=s.indexOf(',')+1,d=s.slice(i);OmniApp.begin(a.download,b.type);for(var p=0;p<d.length;p+=786432)OmniApp.chunk(d.slice(p,p+786432));OmniApp.end()};fr.readAsDataURL(b)});return}return oc.apply(this,arguments)}})();";
    static final String HOST = "appassets.androidplatform.net";
    static final int PERM = 8;
    static final int PICK = 7;
    /* Geolocation gets its own request code: the callback it has to answer is a
       GeolocationPermissions.Callback, not a PermissionRequest, so sharing PERM
       would deliver the answer to the wrong object. */
    static final int GEO = 12;
    ValueCallback<Uri[]> chooser;
    Object nativeRef;
    PermissionRequest pendingPerm;
    String pendingGeoOrigin;
    android.webkit.GeolocationPermissions.Callback pendingGeoCallback;
    WebView web;
    /* The opening. The window background is the same layer-list Android's own splash draws - the mark at
       83 dp of ink on the app's fill - and this cover holds it over the page until the page has painted, so
       the mark never disappears and comes back. Run 48018233237 measured the old code: twelve frames of flat
       fill with no mark at all, because onCreate replaced the themed window background with a ColorDrawable. */
    View cover;
    boolean pageShown;
    BroadcastReceiver pkgRx = new BroadcastReceiver() { // from class: com.aethon.omniverse.MainActivity.1
        @Override // android.content.BroadcastReceiver
        public void onReceive(Context context, Intent intent) {
            if (MainActivity.this.web == null || intent.getData() == null) {
                return;
            }
            final String str = "window.dispatchEvent(new CustomEvent('omni-apps-changed',{detail:{action:'" + (intent.getAction() == null ? "" : intent.getAction().replace("android.intent.action.PACKAGE_", "").toLowerCase()) + "',package:'" + intent.getData().getSchemeSpecificPart().replace("'", "") + "'}}))";
            MainActivity.this.web.post(new Runnable() { // from class: com.aethon.omniverse.MainActivity.1.1
                @Override // java.lang.Runnable
                public void run() {
                    MainActivity.this.web.evaluateJavascript(str, null);
                }
            });
        }
    };
    boolean immersive = true;
    boolean torch = false;
    String pendingShare = null;

    /* loaded from: classes.dex */
    /**
     * Keep Android 12's splash on screen until the page has drawn, so there is one opening and not two.
     *
     * Below Android 12 there is no platform splash to hold, so the wrapper's own first
     * frame is the opening there.
     */
    private void holdSplashUntilPageDraws() {
        android.util.Log.i("CORTEX", "splash hold: SDK_INT=" + android.os.Build.VERSION.SDK_INT);
        if (android.os.Build.VERSION.SDK_INT < 31) {
            return;
        }
        try {
            holdSplash();
            android.util.Log.i("CORTEX", "splash held until the page draws");
        } catch (Throwable t) {
            android.util.Log.i("CORTEX", "splash could not be held: " + t.getClass().getName()
                    + ": " + t.getMessage());
        }
    }

    /* androidx.core.splashscreen, not android.window.SplashScreen: the nested KeepOnScreenCondition
       interface is not in the public SDK (the direct call does not compile, and reflection fails at
       runtime with ClassNotFoundException on an API 34 image), which is why every wrapper so far
       logged "splash could not be held" and no opening was ever actually held. The library is the
       documented way to reach that platform API and it is only used on API 31+, where a platform
       splash exists at all. */
    private void holdSplash() {
        androidx.core.splashscreen.SplashScreen splash =
                androidx.core.splashscreen.SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(
                new androidx.core.splashscreen.SplashScreen.KeepOnScreenCondition() {
                    @Override
                    public boolean shouldKeepOnScreen() {
                        return !pageShown;
                    }
                });
    }

    /** The page has painted: take the opening away, once, and let the splash go with it. */
    private void revealPage() {
        if (this.pageShown) {
            return;
        }
        this.pageShown = true;
        if (this.cover != null) {
            this.cover.setVisibility(View.GONE);
            this.cover = null;
        }
        android.util.Log.i("CORTEX", "page shown, opening removed");
    }

    class Bridge {
        File file;
        String mime;
        String name;
        OutputStream out;
        Uri uri;

        Bridge() {
        }

        /* The web layer calls these three when the shell has them, and otherwise falls back to asking
           the browser directly - which in a WebView is a refusal with no dialog. permState answers "on",
           "off" or "denied", where "denied" means denied for good and the only cure is App info; that is
           the only case the user should ever be sent to Settings. */
        private String permFor(String id) {
            if ("camera".equals(id)) {
                return "android.permission.CAMERA";
            }
            if ("microphone".equals(id)) {
                return "android.permission.RECORD_AUDIO";
            }
            if ("location".equals(id)) {
                return "android.permission.ACCESS_FINE_LOCATION";
            }
            return null;
        }

        @JavascriptInterface
        public String permState(String id) {
            String p = permFor(id);
            if (p == null) {
                return "na";
            }
            if (MainActivity.this.checkSelfPermission(p) == 0) {
                return "on";
            }
            return MainActivity.this.shouldShowRequestPermissionRationale(p) ? "off" : "denied";
        }

        @JavascriptInterface
        public void requestPerm(String id) {
            String p = permFor(id);
            if (p == null || MainActivity.this.checkSelfPermission(p) == 0) {
                return;
            }
            MainActivity.this.requestPermissions(new String[]{p}, MainActivity.PERM);
        }

        @JavascriptInterface
        public void openPermSettings(String id) {
            try {
                Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        android.net.Uri.parse("package:" + MainActivity.this.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                MainActivity.this.startActivity(i);
            } catch (Exception ignored) {
            }
        }

        private void closeQuietly() {
            try {
                if (this.out != null) {
                    this.out.close();
                }
            } catch (Exception e) {
            }
            this.out = null;
        }

        private void toast(final String str) {
            MainActivity.this.runOnUiThread(new Runnable() {
                @Override // java.lang.Runnable
                public void run() {
                    Toast.makeText(MainActivity.this, str, 1).show();
                }
            });
        }

        @JavascriptInterface
        public synchronized void begin(String str, String str2) {
            closeQuietly();
            try {
                beginUnsafe(str, str2);
            } catch (Exception e) {
                closeQuietly();
                toast("Save failed");
            }
        }

        @JavascriptInterface
        public synchronized void chunk(String str) {
            if (this.out == null) {
                return;
            }
            try {
                this.out.write(Base64.decode(str, 0));
            } catch (Exception e) {
                closeQuietly();
                toast("Save failed");
            }
        }

        private void beginUnsafe(String str, String str2) throws Exception {
            this.name = (str == null || str.isEmpty()) ? "OMNIVERSE-export" : str.replaceAll("[\\\\/:*?\"<>|]", "_");
            if (str2 == null || str2.isEmpty()) {
                str2 = "application/octet-stream";
            }
            this.mime = str2;
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues contentValues = new ContentValues();
                contentValues.put("_display_name", this.name);
                contentValues.put("mime_type", this.mime);
                contentValues.put("relative_path", Environment.DIRECTORY_DOWNLOADS);
                this.uri = MainActivity.this.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, contentValues);
                this.out = MainActivity.this.getContentResolver().openOutputStream(this.uri);
                return;
            }
            File externalFilesDir = MainActivity.this.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            externalFilesDir.mkdirs();
            this.file = new File(externalFilesDir, this.name);
            this.out = new FileOutputStream(this.file);
        }

        @JavascriptInterface
        public synchronized void end() {
            if (this.out == null) {
                return;
            }
            try {
                this.out.close();
            } catch (Exception e) {
                closeQuietly();
                toast("Save failed");
                return;
            }
            this.out = null;
            final String absolutePath = Build.VERSION.SDK_INT >= 29 ? "Downloads/" + this.name : this.file.getAbsolutePath();
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.Bridge.1
                @Override // java.lang.Runnable
                public void run() {
                    Toast.makeText(MainActivity.this, "Saved: " + absolutePath, 1).show();
                }
            });
        }
    }

    /* loaded from: classes.dex */
    class Native {
        Native() {
        }

        /**
         * Whether this build has a notification centre at all. The plain build
         * answers false, and its bridge has no notification methods, so the page
         * can say what it is instead of showing a panel that can never fill.
         */
        @JavascriptInterface
        public boolean hasNotificationCentre() {
            return false;
        }

        @JavascriptInterface
        public boolean isTv() {
            return MainActivity.this.isTvDevice();
        }

        @JavascriptInterface
        public boolean hasTouch() {
            return MainActivity.this.getPackageManager().hasSystemFeature("android.hardware.touchscreen");
        }

        @JavascriptInterface
        public String version() {
            try {
                return MainActivity.this.getPackageManager().getPackageInfo(MainActivity.this.getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "2.9.0";
            }
        }

        @JavascriptInterface
        public boolean isLauncher() {
            ResolveInfo resolveActivity = MainActivity.this.getPackageManager().resolveActivity(new Intent("android.intent.action.MAIN").addCategory("android.intent.category.HOME"), 65536);
            return (resolveActivity == null || resolveActivity.activityInfo == null || !MainActivity.this.getPackageName().equals(resolveActivity.activityInfo.packageName)) ? false : true;
        }

        @JavascriptInterface
        public String listApps() throws Exception {
            PackageManager packageManager = MainActivity.this.getPackageManager();
            ArrayList<ResolveInfo> arrayList = new ArrayList(packageManager.queryIntentActivities(new Intent("android.intent.action.MAIN").addCategory("android.intent.category.LAUNCHER"), 0));
            arrayList.addAll(packageManager.queryIntentActivities(new Intent("android.intent.action.MAIN").addCategory("android.intent.category.LEANBACK_LAUNCHER"), 0));
            JSONArray jSONArray = new JSONArray();
            HashSet hashSet = new HashSet();
            for (ResolveInfo resolveInfo : arrayList) {
                String str = resolveInfo.activityInfo.packageName;
                if (!str.equals(MainActivity.this.getPackageName()) && hashSet.add(str)) {
                    JSONObject jSONObject = new JSONObject();
                    jSONObject.put("package", str);
                    jSONObject.put("label", String.valueOf(resolveInfo.loadLabel(packageManager)));
                    jSONObject.put("system", (resolveInfo.activityInfo.applicationInfo.flags & 1) != 0);
                    jSONArray.put(jSONObject);
                }
            }
            ArrayList arrayList2 = new ArrayList();
            for (int i = 0; i < jSONArray.length(); i++) {
                arrayList2.add(jSONArray.getJSONObject(i));
            }
            Collections.sort(arrayList2, new Comparator<JSONObject>() { // from class: com.aethon.omniverse.MainActivity.Native.1
                @Override // java.util.Comparator
                public int compare(JSONObject jSONObject2, JSONObject jSONObject3) {
                    return jSONObject2.optString("label").compareToIgnoreCase(jSONObject3.optString("label"));
                }
            });
            return new JSONArray((Collection) arrayList2).toString();
        }

        @JavascriptInterface
        public String getIcon(String str, int i) {
            if (i < 24 || i > 256) {
                i = 96;
            }
            try {
                Drawable applicationIcon = MainActivity.this.getPackageManager().getApplicationIcon(str);
                Bitmap createBitmap = Bitmap.createBitmap(i, i, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(createBitmap);
                applicationIcon.setBounds(0, 0, i, i);
                applicationIcon.draw(canvas);
                ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
                createBitmap.compress(Bitmap.CompressFormat.PNG, 100, byteArrayOutputStream);
                return "data:image/png;base64," + Base64.encodeToString(byteArrayOutputStream.toByteArray(), 2);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean launch(String str) {
            try {
                Intent launchIntentForPackage = MainActivity.this.getPackageManager().getLaunchIntentForPackage(str);
                if (launchIntentForPackage == null) {
                    launchIntentForPackage = MainActivity.this.getPackageManager().getLeanbackLaunchIntentForPackage(str);
                }
                if (launchIntentForPackage == null) {
                    return false;
                }
                launchIntentForPackage.addFlags(268435456);
                MainActivity.this.startActivity(launchIntentForPackage);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openBrowser(String str) {
            try {
                if (!BrowserActivity.isWebUrl(str)) {
                    return false;
                }
                Intent intent = new Intent(MainActivity.this, BrowserActivity.class);
                intent.putExtra(BrowserActivity.EXTRA_URL, str);
                MainActivity.this.startActivity(intent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean appInfo(String str) {
            try {
                // The page names the package it was built for. The Full build has
                // its own id, so the page's hardcoded name would open the other
                // app's info screen; the running package always wins.
                String pkg = (str == null || str.isEmpty() || str.equals("com.aethon.omniverse"))
                        ? MainActivity.this.getPackageName() : str;
                MainActivity.this.startActivity(new Intent("android.settings.APPLICATION_DETAILS_SETTINGS", Uri.parse("package:" + pkg)).addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean uninstall(String str) {
            try {
                MainActivity.this.startActivity(new Intent("android.intent.action.DELETE", Uri.parse("package:" + str)).addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openHomeSettings() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.HOME_SETTINGS").addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean hasAllFilesAccess() {
            return Build.VERSION.SDK_INT >= 30 ? Environment.isExternalStorageManager() : MainActivity.this.checkSelfPermission("android.permission.READ_EXTERNAL_STORAGE") == 0;
        }

        @JavascriptInterface
        public boolean requestAllFilesAccess() {
            return MainActivity.this.askFiles();
        }

        @JavascriptInterface
        public String storageRoot() {
            return Environment.getExternalStorageDirectory().getAbsolutePath();
        }

        @JavascriptInterface
        public String listDir(String str) {
            try {
                if (!hasAllFilesAccess()) {
                    return "";
                }
                if (str == null || str.isEmpty()) {
                    str = storageRoot();
                }
                File[] listFiles = new File(str).listFiles();
                JSONArray jSONArray = new JSONArray();
                if (listFiles == null) {
                    return jSONArray.toString();
                }
                Arrays.sort(listFiles, new Comparator<File>() { // from class: com.aethon.omniverse.MainActivity.Native.2
                    @Override // java.util.Comparator
                    public int compare(File file, File file2) {
                        return file.isDirectory() != file2.isDirectory() ? file.isDirectory() ? -1 : 1 : file.getName().compareToIgnoreCase(file2.getName());
                    }
                });
                for (File file : listFiles) {
                    JSONObject jSONObject = new JSONObject();
                    jSONObject.put("name", file.getName());
                    jSONObject.put("dir", file.isDirectory());
                    jSONObject.put("size", file.length());
                    jSONObject.put("modified", file.lastModified());
                    jSONArray.put(jSONObject);
                }
                return jSONArray.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void setImmersive(final boolean z) {
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.Native.3
                @Override // java.lang.Runnable
                public void run() {
                    MainActivity.this.immersive = z;
                    MainActivity.this.applyImmersive();
                }
            });
        }

        @JavascriptInterface
        public String getVolume(String str) {
            return MainActivity.this.volJson(MainActivity.streamOf(str), str);
        }

        @JavascriptInterface
        public boolean setVolume(String str, int i) {
            try {
                AudioManager audioManager = (AudioManager) MainActivity.this.getSystemService("audio");
                int stream = MainActivity.streamOf(str);
                audioManager.setStreamVolume(stream, Math.round((Math.max(0, Math.min(100, i)) * audioManager.getStreamMaxVolume(stream)) / 100.0f), 0);
                MainActivity.this.emitVolume(str);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean canWriteSettings() {
            return Settings.System.canWrite(MainActivity.this);
        }

        @JavascriptInterface
        public boolean requestWriteSettings() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.action.MANAGE_WRITE_SETTINGS", Uri.parse("package:" + MainActivity.this.getPackageName())).addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public int getBrightness() {
            try {
                return Math.round((Settings.System.getInt(MainActivity.this.getContentResolver(), "screen_brightness") * 100.0f) / 255.0f);
            } catch (Exception e) {
                return 50;
            }
        }

        @JavascriptInterface
        public String setBrightness(int i) {
            final int max = Math.max(1, Math.min(100, i));
            try {
                if (canWriteSettings()) {
                    Settings.System.putInt(MainActivity.this.getContentResolver(), "screen_brightness_mode", 0);
                    Settings.System.putInt(MainActivity.this.getContentResolver(), "screen_brightness", Math.round((max * 255.0f) / 100.0f));
                    return "system";
                }
            } catch (Exception e) {
            }
            try {
                MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.Native.4
                    @Override // java.lang.Runnable
                    public void run() {
                        WindowManager.LayoutParams attributes = MainActivity.this.getWindow().getAttributes();
                        attributes.screenBrightness = max / 100.0f;
                        MainActivity.this.getWindow().setAttributes(attributes);
                    }
                });
                return "window";
            } catch (Exception e2) {
                return "error";
            }
        }

        @JavascriptInterface
        public boolean setFlashlight(boolean z) {
            try {
                CameraManager cameraManager = (CameraManager) MainActivity.this.getSystemService("camera");
                for (String str : cameraManager.getCameraIdList()) {
                    Boolean bool = (Boolean) cameraManager.getCameraCharacteristics(str).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                    if (bool != null && bool.booleanValue()) {
                        cameraManager.setTorchMode(str, z);
                        MainActivity.this.torch = z;
                        return true;
                    }
                }
            } catch (Exception e) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean isFlashlightOn() {
            return MainActivity.this.torch;
        }

        @JavascriptInterface
        public boolean isWifiEnabled() {
            try {
                return ((WifiManager) MainActivity.this.getApplicationContext().getSystemService("wifi")).isWifiEnabled();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String getBattery() {
            boolean z;
            try {
                Intent registerReceiver = MainActivity.this.registerReceiver(null, new IntentFilter("android.intent.action.BATTERY_CHANGED"));
                int intExtra = registerReceiver.getIntExtra("level", -1);
                int intExtra2 = registerReceiver.getIntExtra("scale", 100);
                int intExtra3 = registerReceiver.getIntExtra("status", -1);
                StringBuilder append = new StringBuilder().append("{\"percent\":").append(Math.round((intExtra * 100.0f) / intExtra2)).append(",\"charging\":");
                if (intExtra3 != 2 && intExtra3 != 5) {
                    z = false;
                    return append.append(z).append("}").toString();
                }
                z = true;
                return append.append(z).append("}").toString();
            } catch (Exception e) {
                return "{\"percent\":-1,\"charging\":false}";
            }
        }

        @JavascriptInterface
        public boolean openPanel(String str) {
            Intent intent;
            try {
                if ("internet".equals(str) && Build.VERSION.SDK_INT >= 29) {
                    intent = new Intent("android.settings.panel.action.INTERNET_CONNECTIVITY");
                } else if ("volume".equals(str) && Build.VERSION.SDK_INT >= 29) {
                    intent = new Intent("android.settings.panel.action.VOLUME");
                } else if (!"nfc".equals(str) || Build.VERSION.SDK_INT < 29) {
                    if (!"wifi".equals(str) && !"internet".equals(str)) {
                        if ("bluetooth".equals(str)) {
                            intent = new Intent("android.settings.BLUETOOTH_SETTINGS");
                        } else if ("airplane".equals(str)) {
                            intent = new Intent("android.settings.AIRPLANE_MODE_SETTINGS");
                        } else if ("dnd".equals(str)) {
                            intent = new Intent("android.settings.ZEN_MODE_PRIORITY_SETTINGS");
                        } else if ("display".equals(str)) {
                            intent = new Intent("android.settings.DISPLAY_SETTINGS");
                        } else if ("battery".equals(str)) {
                            intent = new Intent("android.intent.action.POWER_USAGE_SUMMARY");
                        } else if ("location".equals(str)) {
                            intent = new Intent("android.settings.LOCATION_SOURCE_SETTINGS");
                        } else if ("storage".equals(str)) {
                            intent = new Intent("android.settings.INTERNAL_STORAGE_SETTINGS");
                        } else if ("apps".equals(str)) {
                            intent = new Intent("android.settings.APPLICATION_SETTINGS");
                        } else if ("accessibility".equals(str)) {
                            intent = new Intent("android.settings.ACCESSIBILITY_SETTINGS");
                        } else {
                            if (!"hotspot".equals(str)) {
                                return false;
                            }
                            intent = new Intent().setClassName("com.android.settings", "com.android.settings.TetherSettings");
                        }
                    }
                    intent = new Intent("android.settings.WIFI_SETTINGS");
                } else {
                    intent = new Intent("android.settings.panel.action.NFC");
                }
                MainActivity.this.startActivity(intent.addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean expandNotifications() {
            try {
                Class.forName("android.app.StatusBarManager").getMethod("expandNotificationsPanel", new Class[0]).invoke(MainActivity.this.getSystemService("statusbar"), new Object[0]);
                return true;
            } catch (Throwable th) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openSettings() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.SETTINGS").addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    boolean askFiles() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                try {
                    startActivity(new Intent("android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION", Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    startActivity(new Intent("android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION"));
                }
            } else {
                requestPermissions(new String[]{"android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"}, 9);
            }
            return true;
        } catch (Exception e2) {
            return false;
        }
    }

    void applyImmersive() {
        if (this.web == null) {
            return;
        }
        /* Both bars, not just the status bar: hiding only statusBars() left the navigation bar taking a
           strip off the bottom of every screen, which is the thing he sees. The page keeps its own
           padding from the safe-area insets, so this stops the bars taking space without running content
           under them, and BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE is the swipe Android expects. */
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController insetsController = getWindow().getInsetsController();
            if (insetsController == null) {
                return;
            }
            if (!this.immersive) {
                insetsController.show(WindowInsets.Type.systemBars());
                return;
            } else {
                insetsController.hide(WindowInsets.Type.systemBars());
                insetsController.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                return;
            }
        }
        /* 5894 = HIDE_NAVIGATION(2) | FULLSCREEN(4) | LAYOUT_STABLE(256) | LAYOUT_HIDE_NAVIGATION(512)
           | LAYOUT_FULLSCREEN(1024) | IMMERSIVE_STICKY(4096). The old 4356 left the navigation bar up. */
        getWindow().getDecorView().setSystemUiVisibility(this.immersive ? 5894 : 0);
    }

    @Override // android.app.Activity, android.view.Window.Callback
    public void onWindowFocusChanged(boolean z) {
        super.onWindowFocusChanged(z);
        if (z) {
            applyImmersive();
            WebView webView = this.web;
            if (webView != null) {
                webView.requestFocus();
            }
        }
    }

    boolean isTvDevice() {
        UiModeManager uiModeManager = (UiModeManager) getSystemService("uimode");
        return (uiModeManager != null && uiModeManager.getCurrentModeType() == 4) || getPackageManager().hasSystemFeature("android.software.leanback");
    }

    static int streamOf(String str) {
        if ("ring".equals(str)) {
            return 2;
        }
        if ("alarm".equals(str)) {
            return 4;
        }
        if ("notification".equals(str)) {
            return 5;
        }
        if ("call".equals(str)) {
            return 0;
        }
        return "system".equals(str) ? 1 : 3;
    }

    String volJson(int i, String str) {
        AudioManager audioManager = (AudioManager) getSystemService("audio");
        int streamVolume = audioManager.getStreamVolume(i);
        int streamMaxVolume = audioManager.getStreamMaxVolume(i);
        return "{\"stream\":\"" + (str == null ? "music" : str.replace("\"", "")) + "\",\"level\":" + streamVolume + ",\"max\":" + streamMaxVolume + ",\"percent\":" + (streamMaxVolume == 0 ? 0 : Math.round((streamVolume * 100.0f) / streamMaxVolume)) + "}";
    }

    void emitVolume(String str) {
        final String str2 = "window.dispatchEvent(new CustomEvent('omni-volume',{detail:" + volJson(streamOf(str), str) + "}))";
        this.web.post(new Runnable() { // from class: com.aethon.omniverse.MainActivity.2
            @Override // java.lang.Runnable
            public void run() {
                MainActivity.this.web.evaluateJavascript(str2, null);
            }
        });
    }

    @Override // android.app.Activity, android.view.KeyEvent.Callback
    public boolean onKeyDown(int i, KeyEvent keyEvent) {
        if (!isTvDevice() && (i == 24 || i == 25)) {
            ((AudioManager) getSystemService("audio")).adjustStreamVolume(3, i == 24 ? 1 : -1, 0);
            emitVolume("music");
            return true;
        }
        return super.onKeyDown(i, keyEvent);
    }

    @Override // android.app.Activity, android.view.KeyEvent.Callback
    public boolean onKeyUp(int i, KeyEvent keyEvent) {
        if (isTvDevice() || !(i == 24 || i == 25)) {
            return super.onKeyUp(i, keyEvent);
        }
        return true;
    }

    @Override // android.app.Activity
    protected void onStart() {
        super.onStart();
        IntentFilter intentFilter = new IntentFilter();
        intentFilter.addAction("android.intent.action.PACKAGE_ADDED");
        intentFilter.addAction("android.intent.action.PACKAGE_REMOVED");
        intentFilter.addAction("android.intent.action.PACKAGE_REPLACED");
        intentFilter.addDataScheme("package");
        registerReceiver(this.pkgRx, intentFilter);
    }

    @Override // android.app.Activity
    protected void onStop() {
        super.onStop();
        try {
            unregisterReceiver(this.pkgRx);
        } catch (Exception e) {
        }
    }

    String shareJs(Intent intent) {
        String stringExtra;
        if (intent != null) {
            try {
                if (!"android.intent.action.SEND".equals(intent.getAction()) || (stringExtra = intent.getStringExtra("android.intent.extra.TEXT")) == null) {
                    return null;
                }
                Matcher matcher = Pattern.compile("https?://\\S+").matcher(stringExtra);
                String group = matcher.find() ? matcher.group() : stringExtra;
                String stringExtra2 = intent.getStringExtra("android.intent.extra.SUBJECT");
                if (stringExtra2 == null) {
                    stringExtra2 = "";
                }
                return "(function(){var d={url:" + JSONObject.quote(group) + ",text:" + JSONObject.quote(stringExtra) + ",title:" + JSONObject.quote(stringExtra2) + "};window.__omniSharePending=d;window.dispatchEvent(new CustomEvent('omni-share',{detail:d}))})()";
            } catch (Exception e) {
                return null;
            }
        }
        return null;
    }

    @Override // android.app.Activity
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (this.web == null) {
            return;
        }
        String shareJs = shareJs(intent);
        if (shareJs != null) {
            this.web.evaluateJavascript(shareJs, null);
        } else {
            this.web.evaluateJavascript("window.dispatchEvent(new CustomEvent('omni-home'))", null);
        }
    }

    @Override // android.app.Activity
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        /* With the bars hidden the display cutout is the only thing left at the top edge; letting the
           window use it is what makes the page's own safe-area padding the thing that decides, rather
           than a black band. */
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        this.web = new WebView(this);
        OmniNotifications.ui = this;
        FrameLayout frameLayout = new FrameLayout(this);
        frameLayout.addView(this.web, new FrameLayout.LayoutParams(-1, -1));
        this.cover = new View(this);
        this.cover.setBackgroundResource(R.drawable.launch_background);
        frameLayout.addView(this.cover, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frameLayout);
        holdSplashUntilPageDraws();
        this.web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (!MainActivity.this.pageShown) {
                    android.util.Log.i("CORTEX", "page shown without a commit signal, after 2.5 s");
                    MainActivity.this.revealPage();
                }
            }
        }, 2500);
        this.web.setBackgroundColor(-16315626);
        this.web.setFocusable(true);
        this.web.setFocusableInTouchMode(true);
        this.web.requestFocus();
        /* Not a flat colour: the window background IS the opening screen, the same layer-list the platform
           splash draws, so the hand-over from the splash to this window changes nothing a person can see. */
        getWindow().setBackgroundDrawable(getResources().getDrawable(R.drawable.launch_background));
        WebSettings settings = this.web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(0);
        settings.setUserAgentString(settings.getUserAgentString() + " OmniApp/1.0");
        this.web.addJavascriptInterface(new Bridge(), "OmniApp");
        Native r0 = "full".equals(BuildConfig.FLAVOR) ? new NativeFull() : new Native();
        this.nativeRef = r0;
        this.web.addJavascriptInterface(r0, "OmniNative");
        this.web.setWebViewClient(new WebViewClient() { // from class: com.aethon.omniverse.MainActivity.3
            @Override // android.webkit.WebViewClient
            public void onPageCommitVisible(WebView webView, String url) {
                MainActivity.this.revealPage();
            }

            @Override // android.webkit.WebViewClient
            public WebResourceResponse shouldInterceptRequest(WebView webView, WebResourceRequest webResourceRequest) {
                Uri url = webResourceRequest.getUrl();
                if (!MainActivity.HOST.equals(url.getHost())) {
                    return null;
                }
                String path = url.getPath();
                if (path == null || path.equals("/") || path.isEmpty()) {
                    path = "/index.html";
                }
                try {
                    return new WebResourceResponse(MainActivity.mime(path), "utf-8", MainActivity.this.getAssets().open(path.substring(1)));
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest webResourceRequest) {
                Uri url = webResourceRequest.getUrl();
                if (MainActivity.HOST.equals(url.getHost())) {
                    return false;
                }
                try {
                    MainActivity.this.startActivity(new Intent("android.intent.action.VIEW", url));
                    return true;
                } catch (ActivityNotFoundException e) {
                    return true;
                }
            }

            @Override // android.webkit.WebViewClient
            public void onPageStarted(WebView webView, String str, Bitmap bitmap) {
                webView.evaluateJavascript(MainActivity.HOOK, null);
            }

            @Override // android.webkit.WebViewClient
            public void onPageFinished(WebView webView, String str) {
                MainActivity.this.revealPage();
                webView.evaluateJavascript(MainActivity.HOOK, null);
                MainActivity mainActivity = MainActivity.this;
                String shareJs = mainActivity.shareJs(mainActivity.getIntent());
                if (shareJs == null || MainActivity.this.pendingShare != null) {
                    return;
                }
                MainActivity.this.pendingShare = "1";
                webView.evaluateJavascript(shareJs, null);
            }
        });
        this.web.setWebChromeClient(new WebChromeClient() { // from class: com.aethon.omniverse.MainActivity.4
            @Override // android.webkit.WebChromeClient
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                // Every line the page prints, in the log. A wrapper that hides its
                // page's console cannot be debugged on a device: the shell reports
                // its errors, its timings and its insets to the console, and none
                // of it existed in logcat until this override.
                android.util.Log.i("CORTEX", "console " + m.message()
                        + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }

            @Override // android.webkit.WebChromeClient
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> valueCallback, WebChromeClient.FileChooserParams fileChooserParams) {
                if (MainActivity.this.chooser != null) {
                    MainActivity.this.chooser.onReceiveValue(null);
                }
                MainActivity.this.chooser = valueCallback;
                try {
                    MainActivity.this.startActivityForResult(fileChooserParams.createIntent(), MainActivity.PICK);
                    return true;
                } catch (ActivityNotFoundException e) {
                    MainActivity.this.chooser = null;
                    return false;
                }
            }

            @Override // android.webkit.WebChromeClient
            public void onPermissionRequest(final PermissionRequest permissionRequest) {
                MainActivity.this.runOnUiThread(new Runnable() { // from class: com.aethon.omniverse.MainActivity.4.1
                    @Override // java.lang.Runnable
                    public void run() {
                        /* The old body allowed audio only, so a camera request from the page was refused
                           before Android was ever asked - the user saw the app's own card and no system
                           sheet. Both captures are allowed here; anything else stays refused, and the
                           request is held until Android answers it (pendingPerm, one at a time). */
                        String[] resources = permissionRequest.getResources();
                        if (!MainActivity.HOST.equals(permissionRequest.getOrigin().getHost())) {
                            permissionRequest.deny();
                            return;
                        }
                        boolean audio = false;
                        boolean video = false;
                        for (String r : resources) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) {
                                audio = true;
                            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) {
                                video = true;
                            } else {
                                permissionRequest.deny();
                                return;
                            }
                        }
                        java.util.ArrayList<String> need = new java.util.ArrayList<String>();
                        if (audio && MainActivity.this.checkSelfPermission("android.permission.RECORD_AUDIO") != 0) {
                            need.add("android.permission.RECORD_AUDIO");
                        }
                        if (video && MainActivity.this.checkSelfPermission("android.permission.CAMERA") != 0) {
                            need.add("android.permission.CAMERA");
                        }
                        if (need.isEmpty()) {
                            permissionRequest.grant(permissionRequest.getResources());
                            return;
                        }
                        if (MainActivity.this.pendingPerm != null) {
                            permissionRequest.deny();
                            return;
                        }
                        MainActivity.this.pendingPerm = permissionRequest;
                        MainActivity.this.requestPermissions(need.toArray(new String[0]), MainActivity.PERM);
                    }
                });
            }

            @Override // android.webkit.WebChromeClient
            public void onGeolocationPermissionsShowPrompt(final String origin,
                    final android.webkit.GeolocationPermissions.Callback callback) {
                /* Without this override the default refuses geolocation outright: navigator.geolocation
                   never raises a sheet, so a page that asks for location looks like a page that was
                   refused. Only our own origin is answered, and Android is asked first. */
                if (!MainActivity.HOST.equals(android.net.Uri.parse(origin).getHost())) {
                    callback.invoke(origin, false, false);
                    return;
                }
                final String[] perms = {"android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"};
                if (MainActivity.this.checkSelfPermission(perms[0]) == 0
                        || MainActivity.this.checkSelfPermission(perms[1]) == 0) {
                    callback.invoke(origin, true, false);
                    return;
                }
                MainActivity.this.pendingGeoOrigin = origin;
                MainActivity.this.pendingGeoCallback = callback;
                MainActivity.this.requestPermissions(perms, MainActivity.GEO);
            }
        });
        if (bundle != null) {
            this.web.restoreState(bundle);
        } else {
            this.web.loadUrl(HOME);
            /* The gate's console probe: `am start ... --ez aethon_console_probe true` makes the wrapper
               call console.log inside the page's own JS context. A page that prints nothing on its own
               cannot tell a wrapper that forwards console from one that swallows it - both leave an
               empty log. Inert unless the extra is set. */
            if (getIntent() != null && getIntent().getBooleanExtra("aethon_console_probe", false)) {
                web.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        web.evaluateJavascript("console.log('console-gate probe: this line came from the page')", null);
                    }
                }, 3000);
            }

        }
        applyImmersive();
    }

    @Override // android.app.Activity
    protected void onDestroy() {
        if (OmniNotifications.ui == this) {
            OmniNotifications.ui = null;
        }
        if (this.web != null) {
            this.web.destroy();
            this.web = null;
        }
        super.onDestroy();
    }

    static String mime(String str) {
        if (str.endsWith(".html")) {
            return "text/html";
        }
        if (str.endsWith(".js")) {
            return "application/javascript";
        }
        if (str.endsWith(".json") || str.endsWith(".webmanifest")) {
            return "application/json";
        }
        return str.endsWith(".png") ? "image/png" : str.endsWith(".css") ? "text/css" : str.endsWith(".svg") ? "image/svg+xml" : str.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
    }

    @Override // android.app.Activity
    public void onRequestPermissionsResult(int i, String[] strArr, int[] iArr) {
        PermissionRequest permissionRequest;
        if (i == PERM && (permissionRequest = this.pendingPerm) != null) {
            if (iArr.length <= 0 || iArr[0] != 0) {
                permissionRequest.deny();
            } else {
                permissionRequest.grant(permissionRequest.getResources());
            }
            this.pendingPerm = null;
        } else if (i == GEO && this.pendingGeoCallback != null) {
            this.pendingGeoCallback.invoke(this.pendingGeoOrigin,
                    iArr.length > 0 && iArr[0] == PackageManager.PERMISSION_GRANTED, false);
            this.pendingGeoOrigin = null;
            this.pendingGeoCallback = null;
        }
    }

    @Override // android.app.Activity
    protected void onActivityResult(int i, int i2, Intent intent) {
        ValueCallback<Uri[]> valueCallback;
        if (i != PICK || (valueCallback = this.chooser) == null) {
            super.onActivityResult(i, i2, intent);
        } else {
            valueCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(i2, intent));
            this.chooser = null;
        }
    }

    @Override // android.app.Activity
    protected void onSaveInstanceState(Bundle bundle) {
        super.onSaveInstanceState(bundle);
        this.web.saveState(bundle);
    }

    @Override // android.app.Activity
    public void onBackPressed() {
        if (this.web.canGoBack()) {
            this.web.goBack();
        } else {
            if (((Native) this.nativeRef).isLauncher()) {
                return;
            }
            moveTaskToBack(true);
        }
    }
    /**
     * The notification-centre half of the bridge. It lives in its own class so
     * the plain build can register a bridge that does not answer for it at all:
     * the page decides what to show from whether these methods exist, and a
     * method that exists but cannot work is a control that leads nowhere.
     */
    class NativeFull extends Native {
        NativeFull() {
        }

        @Override
        @JavascriptInterface
        public boolean hasNotificationCentre() {
            return true;
        }

        @JavascriptInterface
        public boolean hasNotificationAccess() {
            String string = Settings.Secure.getString(MainActivity.this.getContentResolver(), "enabled_notification_listeners");
            return string != null && string.contains(MainActivity.this.getPackageName());
        }

        @JavascriptInterface
        public boolean requestNotificationAccess() {
            try {
                MainActivity.this.startActivity(new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS").addFlags(268435456));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String listNotifications() {
            return OmniNotifications.list(MainActivity.this.getPackageManager(), MainActivity.this.getPackageName());
        }

        @JavascriptInterface
        public boolean openNotification(String str) {
            return OmniNotifications.open(str);
        }

        @JavascriptInterface
        public boolean dismissNotification(String str) {
            return OmniNotifications.dismiss(str);
        }

        @JavascriptInterface
        public boolean dismissAllNotifications() {
            return OmniNotifications.dismissAll();
        }

    }

}
