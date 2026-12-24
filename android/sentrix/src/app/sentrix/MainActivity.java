package app.sentrix;
import android.app.Activity;
import android.view.View;
import android.view.WindowInsets;
import android.os.Bundle;
import android.webkit.*;
import android.net.Uri;
import android.content.Intent;
import android.util.Log;
import java.io.*;
import java.net.*;
import org.json.*;
public class MainActivity extends Activity {
    // The app is the new version after a replacement; this is where the person finds out. Android
    // refuses the start a receiver asks for (measured 2026-12-15), so the app says it itself.
    @Override public void onResume() {
        super.onResume();
        UpdateAnnouncer.announce(this);
    }

 WebView web;
 // Injected into index.html before </head>. The page calls fetch('/api/...'); on this origin there is no
 // server, so the call is handed to SentrixNet, which runs it against the live site and returns what the
 // site answered. Anything that is not an /api/ call falls through to the browser's own fetch untouched.
 static final String SHIM = "<script>(function(){var n=window.SentrixNet;if(!n||window.__sxNet)return;window.__sxNet=1;try{document.documentElement.setAttribute('data-inapp','1')}catch(e){}var f=window.fetch;window.fetch=function(i,init){try{var u=typeof i==='string'?i:(i&&i.url)||'';if(u.indexOf('/api/')===0){var m=(init&&init.method)||(i&&i.method)||'GET';var hd={};var h=(init&&init.headers)||{};if(h.forEach){h.forEach(function(v,k){hd[k]=v});}else{for(var k in h){hd[k]=h[k];}}var b=(init&&init.body)||null;var r=JSON.parse(n.request(m,u,JSON.stringify(hd),typeof b==='string'?b:null));return Promise.resolve(new Response(r.body||'',{status:r.status||502,headers:{'content-type':r.type||'application/json'}}));}}catch(e){}return f.apply(this,arguments);};})();</script>";
 String readAsset(String name) throws IOException { java.io.ByteArrayOutputStream bo=new java.io.ByteArrayOutputStream(); java.io.InputStream in=getAssets().open(name); byte[] b=new byte[8192]; int n; while((n=in.read(b))>0)bo.write(b,0,n); in.close(); return new String(bo.toByteArray(),"utf-8"); }
 // The user rule (2026-12-07): nothing may be drawn under the phone status bar and nothing may be
 // clipped by the navigation or gesture bar. The window itself fits the system bars (no immersive
 // flags, no layout-in-fullscreen), and this listener pads the root by what the window still cannot
 // give it: the display cutout at the top and the sides, and at the bottom the largest of the
 // keyboard, the navigation bar and the system gesture area. The one log line below is the gate's
 // evidence: it reports every input and the padding that came out of it, so a wrong number is
 // visible instead of being inferred from a screenshot.
 private boolean insetsLogged=false;
 private void logInsets(WindowInsets insets){
  if(insetsLogged||insets==null)return;
  boolean status=false,nav=false;
  int ime=0,navBottom=0,gesture=0,cutTop=0,cutL=0,cutR=0,padBottom=0,statusTop=0,padTop=0;
  try{
   if(android.os.Build.VERSION.SDK_INT>=30){
    status=insets.isVisible(WindowInsets.Type.statusBars());
    nav=insets.isVisible(WindowInsets.Type.navigationBars());
    ime=insets.getInsets(WindowInsets.Type.ime()).bottom;
    navBottom=insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
    gesture=insets.getInsets(WindowInsets.Type.systemGestures()).bottom;
    android.graphics.Insets c=insets.getInsets(WindowInsets.Type.displayCutout());
    cutTop=c.top;cutL=c.left;cutR=c.right;
    // This window fits the system bars, so the status bar is outside it and this number is 0 - which
    // is the proof that the top is handled by the window and not by luck. It is logged so a reader
    // does not have to assume it.
    statusTop=insets.getInsets(WindowInsets.Type.statusBars()).top;
   }else{
    status=insets.getSystemWindowInsetTop()>0;
    nav=insets.getSystemWindowInsetBottom()>0;
    ime=insets.getSystemWindowInsetBottom();
    navBottom=insets.getSystemWindowInsetBottom();
    android.view.DisplayCutout dc=insets.getDisplayCutout();
    if(dc!=null){cutTop=dc.getSafeInsetTop();cutL=dc.getSafeInsetLeft();cutR=dc.getSafeInsetRight();}
   }
  }catch(Throwable t){}
  padBottom=Math.max(ime,Math.max(navBottom,gesture));
  padTop=Math.max(statusTop,cutTop);
  insetsLogged=true;
  Log.i("SentrixInsets","insets status="+status+" nav="+nav+" ime="+ime+" navBottom="+navBottom+" gesture="+gesture+" cutoutTop="+cutTop+" cutoutLeft="+cutL+" cutoutRight="+cutR+" statusTop="+statusTop+" padTop="+padTop+" padBottom="+padBottom);
 }
 private void fitSystemBars(){
  try{
   web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){
    @Override public WindowInsets onApplyWindowInsets(View v,WindowInsets insets){
     int cutTop=0,cutL=0,cutR=0,padBottom=0,statusTop=0;
     try{
      if(android.os.Build.VERSION.SDK_INT>=30){
       android.graphics.Insets c=insets.getInsets(WindowInsets.Type.displayCutout());
       cutTop=c.top;cutL=c.left;cutR=c.right;
       statusTop=insets.getInsets(WindowInsets.Type.statusBars()).top;
       padBottom=Math.max(insets.getInsets(WindowInsets.Type.ime()).bottom,Math.max(insets.getInsets(WindowInsets.Type.navigationBars()).bottom,insets.getInsets(WindowInsets.Type.systemGestures()).bottom));
      }else{
       android.view.DisplayCutout dc=insets.getDisplayCutout();
       if(dc!=null){cutTop=dc.getSafeInsetTop();cutL=dc.getSafeInsetLeft();cutR=dc.getSafeInsetRight();}
       padBottom=insets.getSystemWindowInsetBottom();
      }
     }catch(Throwable t){}
     // The larger of the status bar and the cutout, one rule for the whole family. On this window the
     // status bar is outside it, so the number is 0 and the cutout wins, exactly as before.
     v.setPadding(cutL,Math.max(statusTop,cutTop),cutR,padBottom);
     logInsets(insets);
     return insets;
    }
   });
   web.setFitsSystemWindows(true);
   // The listener is the normal path. This is the second one: some WebView builds never dispatch
   // insets to a content view that already fits system windows, and then the app would pad nothing
   // and log nothing, which is exactly the silent case the gate must not call a pass. If the window
   // has root insets, log them; if it does not, log nothing and let the gate say NOT MEASURED.
   web.postDelayed(new Runnable(){public void run(){try{web.requestApplyInsets();}catch(Throwable t){}try{logInsets(web.getRootWindowInsets());}catch(Throwable t){}}},1200);
  }catch(Exception e){}
 }
 static final String HOME="https://appassets.androidplatform.net/index.html";
 @Override public void onCreate(Bundle b){super.onCreate(b);if(getIntent()!=null&&getIntent().getBooleanExtra("webdebug",false)){try{android.webkit.WebView.setWebContentsDebuggingEnabled(true);}catch(Throwable t){}}web=new WebView(this);/* THE PAGE'S OWN NODES, ASKED FOR: a WebView exposes its page to the accessibility tree only when asked, and on the default the dump carries one WebView node and no text (measured 2026-12-23 on CORTEX, run 51389705804). */web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);web.setBackgroundColor(0xFF090D17);web.setWebChromeClient(new android.webkit.WebChromeClient(){
  @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m){ Log.i("SENTRIX", "console " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")"); return true; }
});setContentView(web);ownLaunchMark();Log.i("SENTRIX","payload " + new Build().stamp().replace('\n',' '));WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);web.addJavascriptInterface(new Store(),"SentrixStore");web.addJavascriptInterface(new SentrixNet(),"SentrixNet");web.addJavascriptInterface(new AethonUpdate(this),"AethonUpdate");web.addJavascriptInterface(new Build(),"AethonBuild");web.setWebViewClient(new WebViewClient(){
 public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){Uri u=r.getUrl();if(!"appassets.androidplatform.net".equals(u.getHost()))return null;String p=u.getPath();if(p==null||p.equals("/"))p="/index.html";if(p.contains(".."))return null;
  // index.html is served with the fetch shim in it, so the page's /api/... calls reach the live site
  // through SentrixNet instead of hitting this origin, which has no server and used to answer them with
  // an empty body and a 200.
  if(p.equals("/index.html")){try{String html=readAsset("index.html");int at=html.indexOf("</head>");if(at<0)at=html.indexOf("<body");if(at<0)at=0;html=html.substring(0,at)+SHIM+html.substring(at);return new WebResourceResponse("text/html","utf-8",new ByteArrayInputStream(html.getBytes("utf-8")));}catch(Exception e){Log.w("SENTRIX","shim injection failed: "+e);}}
  String mime=p.endsWith(".js")?"application/javascript":p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":p.endsWith(".json")?"application/json":"text/html";
  try{return new WebResourceResponse(mime,"utf-8",getAssets().open(p.substring(1)));}catch(Exception e){
    // A path that is not in the package is an API call: hand it to the live site rather than an empty 200.
    try{String body=null;String m=r.getMethod();if(m!=null&&!"GET".equalsIgnoreCase(m)&&!"HEAD".equalsIgnoreCase(m))return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));
      String q=u.getQuery();String res=new SentrixNet().request(m==null?"GET":m,p+(q==null?"":"?"+q),"{}",body);
      org.json.JSONObject o=new org.json.JSONObject(res);String text=o.optString("body","");
      String ct=o.optString("type","application/json");int code=o.optInt("status",200);
      java.util.Map<String,String> hs=new java.util.HashMap<String,String>();hs.put("content-type",ct);
      return new WebResourceResponse(ct.split(";")[0].trim(),"utf-8",code,code==200?"OK":"Error",hs,new ByteArrayInputStream(text.getBytes("utf-8")));
    }catch(Exception e2){return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));}
  }}
 public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
  Uri u=r.getUrl();
  if("appassets.androidplatform.net".equals(u.getHost())){
   // The bundled page asks for "/auth/github" as a relative URL, which resolves against this asset
   // origin and has no server behind it. Point it at the console and say an app started it.
   String p=u.getPath();
   if(p!=null&&p.startsWith("/auth/")){openSignIn(SentrixNet.SITE+p+(u.getQuery()==null?"?app=1":"?"+u.getQuery()+"&app=1"));return true;}
   return false;
  }
  try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){}return true;}

 public void onPageFinished(WebView w,String u){Log.i("SentrixLocal","Bundled local UI ready");}
 });web.loadUrl(HOME);authReturn(getIntent());
  if(getIntent()!=null&&getIntent().getBooleanExtra("aethon_console_probe",false)){final WebView pv=web;pv.postDelayed(new Runnable(){public void run(){pv.evaluateJavascript("console.log('console-gate probe: this line came from the page')",null);}},3000);}
  fitSystemBars();}
 // The web build this APK carries, written into the payload by tools/release/gate/web-parity.sh at
 // build time. The app can show it and the log always carries it, so "which build is on this phone"
 // is answered by the phone rather than by a guess. A payload without it is a build that skipped the
 // parity check.
 class Build {
 @JavascriptInterface public String stamp(){try{InputStream in=getAssets().open("build.txt");ByteArrayOutputStream b=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;while((n=in.read(buf))>0)b.write(buf,0,n);in.close();return b.toString("UTF-8").trim();}catch(Exception e){return "no build line";}}
 }
 class Store {
 @JavascriptInterface public synchronized String load(){try{File f=new File(getFilesDir(),"sentrix-local.json");byte[] b=new byte[(int)f.length()];try(FileInputStream in=new FileInputStream(f)){int n=0,x;while(n<b.length&&(x=in.read(b,n,b.length-n))>0)n+=x;}return new String(b,"UTF-8");}catch(Exception e){return "null";}}
 @JavascriptInterface public synchronized void save(String data){try{if(data.length()>20000000)return;new JSONObject(data);File f=new File(getFilesDir(),"sentrix-local.json"),t=new File(getFilesDir(),"sentrix-local.tmp");try(FileOutputStream out=new FileOutputStream(t)){out.write(data.getBytes("UTF-8"));out.getFD().sync();}if(!t.renameTo(f))throw new IOException();}catch(Exception e){Log.e("SentrixLocal","Local save failed");}}
 @JavascriptInterface public void sync(String token,String data){new Thread(new Runnable(){ public void run(){JSONObject out=new JSONObject();try{JSONArray local=new JSONArray(data),mappings=new JSONArray();for(int i=0;i<local.length();i++){JSONObject w=local.getJSONObject(i);String rid=w.optString("remoteId","");if("null".equals(rid))rid="";JSONObject body=new JSONObject();body.put("name",w.getString("name"));body.put("graph",w.getJSONObject("graph"));JSONObject reply=request(token,rid.isEmpty()?"POST":"PUT","/api/workflows"+(rid.isEmpty()?"":"/"+URLEncoder.encode(rid,"UTF-8")),body);JSONObject m=new JSONObject();m.put("localId",w.getString("id"));m.put("remoteId",reply.getString("id"));mappings.put(m);}JSONObject list=request(token,"GET","/api/workflows",null);JSONArray downloaded=new JSONArray(),items=list.getJSONArray("workflows");for(int i=0;i<items.length();i++){String rid=items.getJSONObject(i).getString("id");boolean known=false;for(int k=0;k<mappings.length();k++)if(mappings.getJSONObject(k).getString("remoteId").equals(rid))known=true;if(!known)downloaded.put(request(token,"GET","/api/workflows/"+URLEncoder.encode(rid,"UTF-8"),null));}out.put("mappings",mappings);out.put("downloaded",downloaded);}catch(Exception e){try{out.put("error","Sync could not finish. Check your connection and existing account token. Local data was kept.");}catch(Exception ignored){}}final String js="window.syncDone&&window.syncDone("+JSONObject.quote(out.toString())+")";runOnUiThread(new Runnable(){public void run(){web.evaluateJavascript(js,null);}});}}).start();}
 }
 JSONObject request(String token,String method,String route,JSONObject body)throws Exception{HttpURLConnection c=(HttpURLConnection)new URL("https://sentrix.aethongroup.workers.dev"+route).openConnection();c.setRequestMethod(method);c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setRequestProperty("Authorization","Bearer "+token);if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");try(OutputStream o=c.getOutputStream()){o.write(body.toString().getBytes("UTF-8"));}}int code=c.getResponseCode();if(code<200||code>=300)throw new IOException("API error");ByteArrayOutputStream b=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))>0){b.write(buf,0,n);if(b.size()>10000000)throw new IOException();}}c.disconnect();return new JSONObject(b.toString("UTF-8"));}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}


/** The starting window itself is the theme's static layer-list: a <drawable class> there is built in
 *  the system's process, which cannot load this app's classes (InflateException, no mark, and the app
 *  still launches). This replaces the activity's own background afterwards, inflated in-process, so
 *  the mark sits in a square box of round(0.296 x the short side), contained, as the page draws it. */
private void ownLaunchMark(){
 try{
  if(android.os.Build.VERSION.SDK_INT<31){
   int id=getResources().getIdentifier("splash_mark","drawable",getPackageName());
   if(id==0)return;
   getWindow().setBackgroundDrawable(new SplashMarkDrawable(this,id,0xFF06070d,0.296f));
  }
 }catch(Throwable t){}
}
  /* A sign-in leaves for the browser and comes back on aethon-ident://auth?token=... The token goes into the
     page's own storage under the key it reads, so a restart is signed in without another round trip. */
  @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);authReturn(i);}
  private void authReturn(Intent i){
   try{
    Uri d=i==null?null:i.getData();
    if(d==null||!"aethon-ident".equals(d.getScheme())||!"auth".equals(d.getHost()))return;
    String t=d.getQueryParameter("token");
    if(t==null||t.isEmpty())return;
    final String js="try{localStorage.setItem('sx-key',"+org.json.JSONObject.quote(t)+");}catch(e){}";
    web.post(new Runnable(){public void run(){web.evaluateJavascript(js,null);web.postDelayed(new Runnable(){public void run(){web.loadUrl(HOME);}},250);}});
    Log.i("SENTRIX","sign-in returned to the app");
    /* Read it back out of the page instead of trusting the write: the gate fires a synthetic
       aethon-ident://auth?token=test at the installed app and needs a line to grep. Length, never the token. */
    web.postDelayed(new Runnable(){public void run(){web.evaluateJavascript("(function(){try{var v=localStorage.getItem('sx-key')||'';return 'len='+v.length}catch(e){return 'err'}})()",new android.webkit.ValueCallback<String>(){public void onReceiveValue(String v){Log.i("SENTRIX","sign-in return: sx-key "+v);}});}},700);
   }catch(Throwable e){Log.w("SENTRIX","sign-in return failed: "+e);}
  }
  /* Chrome Custom Tabs where Chrome is present, the default browser otherwise: Google refuses an embedded
     WebView for sign-in, so the page has to leave the app. */
  private void openSignIn(String url){
   try{
    Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse(url));
    i.putExtra("android.support.customtabs.extra.EXTRA_ENABLE_INSTANT_APPS",true);
     i.setPackage("com.android.chrome");
    startActivity(i);
   }catch(Exception e){
    try{Intent i2=new Intent(Intent.ACTION_VIEW,Uri.parse(url));i2.setPackage(null);startActivity(i2);}catch(Exception e2){Log.w("SENTRIX","no browser for sign-in: "+e2);}
   }
  }
}
