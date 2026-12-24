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
    // The app is the new version after a replacement; this is where the person finds out. Android
    // refuses the start a receiver asks for (measured 2026-12-15), so the app says it itself.
    @Override public void onResume() {
        super.onResume();
        UpdateAnnouncer.announce(this);
    }

  static final String HOST = "appassets.androidplatform.net";
  static final String HOME = "https://" + HOST + "/index.html";
  static final String BACKEND = "https://aethonforge.pages.dev";
  static final boolean DBG = true; // build.sh flips to true only for the gate APK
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

  // 2026-12-15: the camera, microphone, notification and location rows are gone from the page (see
  // public/index.html, the device-access card), and their permissions are gone from the manifest with them.
  // A row mapped here to a permission the manifest does not declare is a row that can never be granted, so
  // the mappings went in the same change. The page's two remaining rows - clipboard and persistent storage -
  // are browser capabilities and never reach this class.
  boolean hasKey(String k) {
    return false;
  }

  String runtimePerm(String k) {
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
    // 2026-12-15: no row the page offers needs a runtime permission any more - clipboard and persistent
    // storage are browser capabilities - so this asks for nothing. It stays because the page still calls
    // window.ForgeNative.request(key), and a feature added back would arrive through runtimePerm().
    String p = runtimePerm(k);
    if (p != null) requestPermissions(new String[]{p}, PERMREQ);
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
          // 2026-12-15: the notifications row is gone with its permission, so this app's own settings page
          // is the only destination left. (386bf01 removed the notifaccess branch and left its `else if`
          // standing, which stopped this file compiling; that is why this is one plain call again.)
          openScreen(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true);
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

  /* The last insets the window reported, kept so they can be handed over again once the page can take
     them: the first ones arrive during the first layout, before the document exists. */
  private int lastInsetT = -1, lastInsetR = -1, lastInsetB = -1, lastInsetL = -1;

  private void pushInsetsToPage(int t, int r, int b, int l) {
    lastInsetT = t; lastInsetR = r; lastInsetB = b; lastInsetL = l;
    pushLastInsets();
  }

  private void pushLastInsets() {
    try {
      if (web == null || lastInsetT < 0) return;
      final String js = "window.__aethonInsets&&window.__aethonInsets({top:" + lastInsetT
          + ",right:" + lastInsetR + ",bottom:" + lastInsetB + ",left:" + lastInsetL + "})";
      web.post(new Runnable() { public void run() {
        try { web.evaluateJavascript(js, null); } catch (Throwable t) {}
      } });
    } catch (Throwable t) {}
  }

  private void immersive(){try{View v=getWindow().getDecorView();v.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);}catch(Exception e){}}
  @Override public void onWindowFocusChanged(boolean f){super.onWindowFocusChanged(f);if(f)immersive();}
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    sp = getSharedPreferences("forge", MODE_PRIVATE);
    if (DBG) WebView.setWebContentsDebuggingEnabled(true);
    web = new WebView(this);

    /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
       asked to; on the default the dump of this app carries one WebView node and no text at all (measured
       2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
       a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
       and it is the app's, not the gate's. */
    web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
    android.widget.FrameLayout root = new android.widget.FrameLayout(this); root.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1)); setContentView(root);
    immersive();
    /* THE NUMBERS GO TO THE PAGE. This window is immersive, so the bars overlap the page, and until now
       the page had only env(safe-area-inset-*) to keep out from under them - which on Android is the
       display cutout and nothing else: 0 on a phone without a notch, whatever the status bar takes. The
       listener measures the window's real insets and hands them over; the page takes the larger of them
       and env() at each edge. Device pixels leave here; the page divides by devicePixelRatio. */
    root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
      @Override public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets in) {
        try {
          int t, r, bo, l;
          if (Build.VERSION.SDK_INT >= 30) {
            android.graphics.Insets sb = in.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout());
            t = sb.top; r = sb.right; bo = sb.bottom; l = sb.left;
          } else {
            t = in.getSystemWindowInsetTop(); r = in.getSystemWindowInsetRight();
            bo = in.getSystemWindowInsetBottom(); l = in.getSystemWindowInsetLeft();
          }
          pushInsetsToPage(t, r, bo, l);
        } catch (Throwable t) { }
        return in;
      }
    });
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
      @Override public void onPageFinished(WebView v, String url) {
        v.evaluateJavascript(HOOK, null);
        /* The insets usually arrive before this point, and a call into a page that is still loading is
           dropped - PRISM measured exactly that on its own shell. Now that the page takes the numbers, the
           last ones are handed over once it can take them. */
        pushLastInsets();
        // What the page is actually laid out against, read from the running app:
        // the CSS viewport it got, and the four safe-area insets it can see. The
        // window is immersive, so the bars overlap the page and env() is the only
        // thing that keeps content out from under them. A gate that cannot read
        // these numbers cannot claim the layout is clear of the bars.
        final float d = getResources().getDisplayMetrics().density;
        android.util.Log.i("FORGE", "viewport w=" + v.getWidth() + " h=" + v.getHeight()
          + " dp=" + d + " vw_dp=" + Math.round(v.getWidth() / d) + " vh_dp=" + Math.round(v.getHeight() / d));
        v.evaluateJavascript(
          "(function(){function m(side){var d=document.createElement('div');"
          + "d.style.cssText='position:fixed;top:0;left:0;visibility:hidden;'+(side=='top'||side=='bottom'"
          + "?'width:1px;height:env(safe-area-inset-'+side+')':'height:1px;width:env(safe-area-inset-'+side+')');"
          + "document.body.appendChild(d);var r=d.getBoundingClientRect();"
          + "var n=Math.round(side=='top'||side=='bottom'?r.height:r.width);d.remove();return n;}"
          + "return 'insets top='+m('top')+' left='+m('left')+' bottom='+m('bottom')+' right='+m('right')"
          + "+' iw='+innerWidth+' ih='+innerHeight;})()",
          new android.webkit.ValueCallback<String>() {
            public void onReceiveValue(String val) { android.util.Log.i("FORGE", "probe " + val); }
          });
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      // Every line the page prints, in the log. Without this the wrapper hid the
      // page's console completely, and a page error on a device was invisible.
      @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
        android.util.Log.i("FORGE", "console " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
        return true;
      }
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
