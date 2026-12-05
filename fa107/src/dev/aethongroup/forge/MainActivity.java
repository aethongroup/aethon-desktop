package dev.aethongroup.forge;

import android.Manifest;
import android.app.Activity;
import android.view.View;
import android.app.AppOpsManager;
import android.app.role.RoleManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends Activity {
  static final String HOST = "appassets.androidplatform.net";
  static final String HOME = "https://" + HOST + "/index.html";
  static final String BACKEND = "https://aethonforge.pages.dev";
  static final boolean DBG = false; // build.sh flips to true only for the gate APK
  static final int PICK = 7;
  static final int PERMREQ = 21;
  WebView web;
  ValueCallback<Uri[]> chooser;
  PermissionRequest pendingPerm;
  GeolocationPermissions.Callback pendingGeo;
  String pendingGeoOrigin;
  SharedPreferences sp;

  // Saves a file the page exports (blob downloads) into the phone's Downloads folder.
  class Bridge {
    String name, mime; OutputStream out; Uri uri; File file;
    @JavascriptInterface public void begin(String n, String m) throws Exception {
      name = n == null || n.isEmpty() ? "FORGE-export" : n.replaceAll("[\\\\/:*?\"<>|]", "_"); mime = m == null || m.isEmpty() ? "application/octet-stream" : m;
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name); v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        out = getContentResolver().openOutputStream(uri);
      } else {
        File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS); dir.mkdirs();
        file = new File(dir, name); out = new FileOutputStream(file);
      }
    }
    @JavascriptInterface public void chunk(String b64) throws Exception { out.write(Base64.decode(b64, Base64.DEFAULT)); }
    @JavascriptInterface public void end() throws Exception {
      out.close();
      final String where = Build.VERSION.SDK_INT >= 29 ? "Downloads/" + name : file.getAbsolutePath();
      runOnUiThread(new Runnable() { public void run() { Toast.makeText(MainActivity.this, "Saved: " + where, Toast.LENGTH_LONG).show(); } });
    }
  }

  // The Forge AI endpoint lives on the Forge backend; this bridge answers the page's
  // same-origin /api/* fetches with the live backend, so the bundled app stays current.
  // Language files ship inside the app and load straight from assets.
  class Api {
    @JavascriptInterface public void request(final int id, final String method, final String path, final String body, final String headersJson) {
      new Thread(new Runnable() { public void run() {
        int status = 0; String b64 = ""; String ctype = "application/json";
        HttpURLConnection c = null;
        try {
          c = (HttpURLConnection) new URL(BACKEND + path).openConnection();
          c.setRequestMethod(method.toUpperCase(Locale.US));
          c.setConnectTimeout(20000); c.setReadTimeout(180000);
          if (headersJson != null && headersJson.length() > 2) {
            JSONObject h = new JSONObject(headersJson);
            for (Iterator<String> it = h.keys(); it.hasNext();) { String k = it.next(); c.setRequestProperty(k, h.getString(k)); }
          }
          if (body != null && body.length() > 0 && !method.equalsIgnoreCase("GET") && !method.equalsIgnoreCase("HEAD")) {
            c.setDoOutput(true);
            byte[] bytes = body.getBytes("UTF-8");
            c.setFixedLengthStreamingMode(bytes.length);
            OutputStream os = c.getOutputStream(); os.write(bytes); os.close();
          }
          status = c.getResponseCode();
          InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
          ByteArrayOutputStream bos = new ByteArrayOutputStream();
          if (in != null) { byte[] buf = new byte[16384]; int n; while ((n = in.read(buf)) != -1) bos.write(buf, 0, n); in.close(); }
          String ct = c.getContentType(); if (ct != null) ctype = ct;
          b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) { status = 0; b64 = ""; }
        final int fstatus = status; final String fb64 = b64; final String fct = ctype;
        web.post(new Runnable() { public void run() {
          web.evaluateJavascript("window.__forgeDeliver(" + id + "," + fstatus + ",'" + fb64 + "'," + JSONObject.quote(fct) + ")", null);
        } });
      } }).start();
    }
  }

  // ---------------------------------------------------------------------------
  // Device access: the page's "Device access" rows call window.ForgeNative
  // (has / request / openSettings / state). Everything below maps one row key to
  // the real Android permission or special-access screen.
  boolean granted(String perm) { return checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED; }

  boolean hasKey(String k) {
    if ("allfiles".equals(k)) return Build.VERSION.SDK_INT >= 30 ? Environment.isExternalStorageManager() : true;
    if ("contacts".equals(k)) return granted(Manifest.permission.READ_CONTACTS);
    if ("notifaccess".equals(k)) {
      String flat = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
      return flat != null && flat.contains(getPackageName());
    }
    if ("overlay".equals(k)) return Settings.canDrawOverlays(this);
    if ("battery".equals(k)) { PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE); return pm.isIgnoringBatteryOptimizations(getPackageName()); }
    if ("usage".equals(k)) {
      AppOpsManager ao = (AppOpsManager) getSystemService(Context.APP_OPS_SERVICE);
      int mode = Build.VERSION.SDK_INT >= 29 ? ao.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), getPackageName())
        : ao.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), getPackageName());
      return mode == AppOpsManager.MODE_ALLOWED;
    }
    if ("home".equals(k)) {
      if (Build.VERSION.SDK_INT >= 29) { RoleManager rm = (RoleManager) getSystemService(Context.ROLE_SERVICE); return rm.isRoleAvailable(RoleManager.ROLE_HOME) && rm.isRoleHeld(RoleManager.ROLE_HOME); }
      Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
      android.content.pm.ResolveInfo r = getPackageManager().resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
      return r != null && r.activityInfo != null && getPackageName().equals(r.activityInfo.packageName);
    }
    if ("notifications".equals(k)) return Build.VERSION.SDK_INT >= 33 ? granted(Manifest.permission.POST_NOTIFICATIONS) : ((android.app.NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).areNotificationsEnabled();
    if ("camera".equals(k)) return granted(Manifest.permission.CAMERA);
    if ("microphone".equals(k)) return granted(Manifest.permission.RECORD_AUDIO);
    if ("location".equals(k)) return granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION);
    return false;
  }

  String runtimePerm(String k) {
    if ("contacts".equals(k)) return Manifest.permission.READ_CONTACTS;
    if ("notifications".equals(k)) return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.POST_NOTIFICATIONS : null;
    if ("camera".equals(k)) return Manifest.permission.CAMERA;
    if ("microphone".equals(k)) return Manifest.permission.RECORD_AUDIO;
    if ("location".equals(k)) return Manifest.permission.ACCESS_FINE_LOCATION;
    return null;
  }

  // "on" / "off" (can ask) / "blocked" (asked and permanently denied -> settings only)
  String stateKey(String k) {
    if (hasKey(k)) return "on";
    String p = runtimePerm(k);
    if (p == null) return "off"; // special-access rows are always re-askable via their screen
    boolean asked = sp.getBoolean("asked_" + p, false);
    if (!asked) return "off";
    if (Build.VERSION.SDK_INT >= 23 && shouldShowRequestPermissionRationale(p)) return "off";
    return "blocked";
  }

  void openScreen(String action, boolean withPkg) {
    try {
      Intent i = new Intent(action);
      if (withPkg) i.setData(Uri.parse("package:" + getPackageName()));
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(i);
    } catch (Exception e) {
      try { Intent i2 = new Intent(action); i2.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i2); }
      catch (Exception e2) { openScreen(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true); }
    }
  }

  void requestKey(String k) {
    String p = runtimePerm(k);
    if (p != null && !("notifications".equals(k) && Build.VERSION.SDK_INT < 33)) {
      requestPermissions(new String[]{p}, PERMREQ);
      return;
    }
    // special-access rows: only the OS screens can grant these
    if ("allfiles".equals(k)) { if (Build.VERSION.SDK_INT >= 30) openScreen(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, true); }
    else if ("notifaccess".equals(k)) openScreen("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS", false);
    else if ("overlay".equals(k)) openScreen(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true);
    else if ("battery".equals(k)) openScreen(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, true);
    else if ("usage".equals(k)) openScreen(Settings.ACTION_USAGE_ACCESS_SETTINGS, true);
    else if ("home".equals(k)) {
      if (Build.VERSION.SDK_INT >= 29) {
        try {
          RoleManager rm = (RoleManager) getSystemService(Context.ROLE_SERVICE);
          if (rm.isRoleAvailable(RoleManager.ROLE_HOME)) { startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_HOME), 31); return; }
        } catch (Exception e) { }
      }
      openScreen(Settings.ACTION_HOME_SETTINGS, false);
    }
    else if ("notifications".equals(k)) {
      try {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(i);
      } catch (Exception e) { openScreen(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true); }
    }
  }

  class Native {
    @JavascriptInterface public boolean has(String k) { try { return hasKey(k); } catch (Exception e) { return false; } }
    @JavascriptInterface public String state(String k) { try { return stateKey(k); } catch (Exception e) { return "off"; } }
    @JavascriptInterface public void request(final String k) {
      runOnUiThread(new Runnable() { public void run() { try { requestKey(k); } catch (Exception e) { } } });
    }
    @JavascriptInterface public void openSettings(final String k) {
      runOnUiThread(new Runnable() { public void run() {
        try {
          if ("notifaccess".equals(k)) openScreen("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS", false);
          else if ("overlay".equals(k)) openScreen(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true);
          else if ("battery".equals(k)) openScreen(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS, false);
          else if ("usage".equals(k)) openScreen(Settings.ACTION_USAGE_ACCESS_SETTINGS, true);
          else if ("home".equals(k)) openScreen(Settings.ACTION_HOME_SETTINGS, false);
          else if ("allfiles".equals(k) && Build.VERSION.SDK_INT >= 30) openScreen(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, true);
          else if ("notifications".equals(k)) {
            try {
              Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
              i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
              i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
              startActivity(i);
            } catch (Exception e2) { openScreen(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true); }
          }
          else openScreen(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true);
        } catch (Exception e) { }
      } });
    }
  }

  static final String HOOK = "(function(){if(window.__forge)return;window.__forge=1;"
    + "var oc=HTMLAnchorElement.prototype.click;"
    + "HTMLAnchorElement.prototype.click=function(){var a=this;if(a.download&&/^(blob|data):/.test(a.href)){fetch(a.href).then(function(r){return r.blob()}).then(function(b){"
    + "var fr=new FileReader();fr.onload=function(){var s=String(fr.result),i=s.indexOf(',')+1,d=s.slice(i);ForgeApp.begin(a.download,b.type);"
    + "for(var p=0;p<d.length;p+=786432)ForgeApp.chunk(d.slice(p,p+786432));ForgeApp.end()};fr.readAsDataURL(b)});return}return oc.apply(this,arguments)};"
    + "var of=window.fetch;"
    + "window.fetch=function(input,init){"
    + "var url=typeof input==='string'?input:(input&&input.url)||'';"
    + "try{var u=new URL(url,location.href);"
    + "if(u.host===location.host&&u.pathname.indexOf('/api/')===0){"
    + "var method=(init&&init.method)||(typeof input!=='string'&&input&&input.method)||'GET';"
    + "var body=(init&&init.body!=null)?String(init.body):'';"
    + "var h={};var hs=init&&init.headers;"
    + "if(hs){if(typeof hs.forEach==='function'){hs.forEach(function(v,k){h[k]=v})}else if(typeof hs==='object'){for(var k in hs){h[k]=hs[k]}}}"
    + "return new Promise(function(resolve,reject){var id=(window.__forgeSeq=(window.__forgeSeq||0)+1);"
    + "window.__forgeCb=window.__forgeCb||{};window.__forgeCb[id]={resolve:resolve,reject:reject};"
    + "ForgeApi.request(id,String(method).toUpperCase(),u.pathname+u.search,body,JSON.stringify(h))})}"
    + "}catch(e){}"
    + "return of.apply(this,arguments)};"
    + "window.__forgeDeliver=function(id,status,b64,ctype){var cb=window.__forgeCb&&window.__forgeCb[id];if(!cb)return;delete window.__forgeCb[id];"
    + "try{var bin=atob(b64);var bytes=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++){bytes[i]=bin.charCodeAt(i)}"
    + "cb.resolve(new Response(bytes,{status:status,headers:{'content-type':ctype||'application/json'}}))}catch(e){cb.reject(e)}};"
    // Device-access rows: route the OS-backed rows through the native bridge so the
    // page shows the real phone state (on/off/blocked) and Allow asks Android.
    + "if(window.ForgeNative){"
    + "var K2P={notifications:'notifications',camera:'camera',microphone:'microphone',location:'geolocation'};"
    + "if(!navigator.permissions){try{Object.defineProperty(navigator,'permissions',{configurable:true,value:{query:function(){return Promise.reject(new Error('unsupported'))}}})}catch(e){}}"
    + "if(!window.Notification){window.Notification=function(){};Notification.requestPermission=function(){return Promise.resolve('default')};}"
    + "if(navigator.permissions&&navigator.permissions.query){var oq=navigator.permissions.query.bind(navigator.permissions);"
    + "navigator.permissions.query=function(d){var n=d&&d.name;"
    + "for(var k in K2P){if(K2P[k]===n||(n==='geolocation'&&k==='location')){var st=ForgeNative.state(k);"
    + "return Promise.resolve({state:st==='on'?'granted':st==='blocked'?'denied':'prompt',onchange:null,addEventListener:function(){},removeEventListener:function(){}})}}"
    + "return oq(d).catch(function(){return {state:'prompt',onchange:null,addEventListener:function(){},removeEventListener:function(){}}})};}"
    + "if(window.Notification){Notification.requestPermission=function(){"
    + "return new Promise(function(res){ForgeNative.request('notifications');var n=0;var t=setInterval(function(){"
    + "var st=ForgeNative.state('notifications');if(st==='on'){clearInterval(t);res('granted')}else if(st==='blocked'||++n>40){clearInterval(t);res(st==='blocked'?'denied':'default')}},300)})};"
    + "try{Object.defineProperty(Notification,'permission',{get:function(){var st=ForgeNative.state('notifications');return st==='on'?'granted':st==='blocked'?'denied':'default'}})}catch(e){}}"
    + "}})();";

  void openExternal(Uri u) {
    android.util.Log.i("ForgeOpen", "handoff " + u.getHost()); try { startActivity(new Intent(Intent.ACTION_VIEW, u)); android.util.Log.i("ForgeOpen", "started"); } catch (ActivityNotFoundException e) { android.util.Log.i("ForgeOpen", "no-handler"); }
  }

  private void immersive(){try{View v=getWindow().getDecorView();v.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);}catch(Exception e){}}
  @Override public void onWindowFocusChanged(boolean f){super.onWindowFocusChanged(f);if(f)immersive();}
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    sp = getSharedPreferences("forge", MODE_PRIVATE);
    if (DBG) WebView.setWebContentsDebuggingEnabled(true);
    web = new WebView(this);
    android.widget.FrameLayout root = new android.widget.FrameLayout(this); root.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1)); setContentView(root);
    immersive();
    web.setBackgroundColor(0xFF0B0D12);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setGeolocationEnabled(true);
    s.setJavaScriptCanOpenWindowsAutomatically(true);
    s.setSupportMultipleWindows(true);
    s.setUserAgentString(s.getUserAgentString() + " ForgeApp/1.0");
    web.addJavascriptInterface(new Bridge(), "ForgeApp");
    web.addJavascriptInterface(new Api(), "ForgeApi");
    web.addJavascriptInterface(new Native(), "ForgeNative");
    web.addJavascriptInterface(new AethonUpdate(this), "AethonUpdate");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String p = u.getPath(); if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
        try {
          InputStream in = getAssets().open(p.substring(1));
          return new WebResourceResponse(mime(p), "utf-8", in);
        } catch (Exception e) {
          return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new java.io.ByteArrayInputStream(new byte[0]));
        }
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (HOST.equals(u.getHost())) return false;
        openExternal(u);
        return true;
      }
      @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap f) { v.evaluateJavascript(HOOK, null); }
      @Override public void onPageFinished(WebView v, String url) { v.evaluateJavascript(HOOK, null); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (chooser != null) chooser.onReceiveValue(null);
        chooser = cb;
        try { startActivityForResult(p.createIntent(), PICK); } catch (ActivityNotFoundException e) { chooser = null; return false; }
        return true;
      }
      // window.open (Publish result "Open", generated-app "Open full page"): hand the
      // link to the phone's browser and keep the app where it is.
      @Override public boolean onCreateWindow(WebView v, boolean isDialog, boolean isUserGesture, Message resultMsg) {
        final WebView t = new WebView(MainActivity.this);
        t.setWebViewClient(new WebViewClient() {
          boolean done = false;
          void go(String url) { if (done || url == null || !url.startsWith("http")) return; done = true; openExternal(Uri.parse(url)); }
          @Override public boolean shouldOverrideUrlLoading(WebView vv, WebResourceRequest r) { go(r.getUrl().toString()); return true; }
          @Override public void onPageStarted(WebView vv, String url, android.graphics.Bitmap f) { go(url); vv.stopLoading(); }
        });
        WebView.WebViewTransport tr = (WebView.WebViewTransport) resultMsg.obj;
        tr.setWebView(t);
        resultMsg.sendToTarget();
        return true;
      }
      // Camera / microphone / any other web permission request: run the real
      // Android runtime permission flow first, then answer the page.
      @Override public void onPermissionRequest(final PermissionRequest req) {
        List<String> need = new ArrayList<String>();
        List<String> grantWeb = new ArrayList<String>();
        for (String res : req.getResources()) {
          String perm = null;
          if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) perm = Manifest.permission.CAMERA;
          else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) perm = Manifest.permission.RECORD_AUDIO;
          if (perm == null) { grantWeb.add(res); continue; }
          if (granted(perm)) grantWeb.add(res); else need.add(perm);
        }
        if (need.isEmpty()) { req.grant(grantWeb.toArray(new String[0])); return; }
        if (pendingPerm != null) { req.deny(); return; }
        pendingPerm = req;
        sp.edit().putBoolean("pending_cam", need.contains(Manifest.permission.CAMERA)).putBoolean("pending_mic", need.contains(Manifest.permission.RECORD_AUDIO)).apply();
        requestPermissions(need.toArray(new String[0]), PERMREQ);
      }
      @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
        if (granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION)) { callback.invoke(origin, true, false); return; }
        if (pendingGeo != null) { callback.invoke(origin, false, false); return; }
        pendingGeo = callback; pendingGeoOrigin = origin;
        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, PERMREQ);
      }
    });
    if (b != null) web.restoreState(b); else web.loadUrl(HOME);
  }

  static String mime(String p) {
    if (p.endsWith(".html")) return "text/html"; if (p.endsWith(".js")) return "application/javascript";
    if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json"; if (p.endsWith(".png")) return "image/png";
    if (p.endsWith(".css")) return "text/css"; if (p.endsWith(".svg")) return "image/svg+xml"; if (p.endsWith(".woff2")) return "font/woff2";
    return "application/octet-stream";
  }
  @Override public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
    super.onRequestPermissionsResult(code, perms, results);
    if (code != PERMREQ) return;
    for (int i = 0; i < perms.length; i++) sp.edit().putBoolean("asked_" + perms[i], true).apply();
    if (pendingPerm != null) {
      List<String> ok = new ArrayList<String>();
      boolean cam = granted(Manifest.permission.CAMERA), mic = granted(Manifest.permission.RECORD_AUDIO);
      for (String res : pendingPerm.getResources()) {
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) && cam) ok.add(res);
        else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) && mic) ok.add(res);
      }
      if (ok.isEmpty()) pendingPerm.deny(); else pendingPerm.grant(ok.toArray(new String[0]));
      pendingPerm = null;
    }
    if (pendingGeo != null) {
      boolean loc = granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION);
      pendingGeo.invoke(pendingGeoOrigin, loc, false);
      pendingGeo = null; pendingGeoOrigin = null;
    }
  }
  @Override protected void onActivityResult(int code, int res, Intent data) {
    if (code == PICK && chooser != null) { chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); chooser = null; }
    else super.onActivityResult(code, res, data);
  }
  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
