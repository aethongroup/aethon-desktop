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
 WebView web;
 // The user rule (2026-12-07): nothing may be drawn under the phone status bar and nothing may be
 // clipped by the navigation or gesture bar. This app used to go full immersive
 // (SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | HIDE_NAVIGATION | IMMERSIVE_STICKY), which drew the whole UI
 // under the status bar and the gesture bar. The window now fits the system bars, and the listener
 // below pads by the real insets as well, so a device or OS version that forces edge-to-edge still
 // keeps the content clear of the bars, the display cutout and the keyboard.
 private void fitSystemBars(){
  try{
   web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){
    @Override public WindowInsets onApplyWindowInsets(View v,WindowInsets insets){
     int l,t,r,b;
     if(android.os.Build.VERSION.SDK_INT>=30){android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());l=i.left;t=i.top;r=i.right;b=i.bottom;}
     else{l=insets.getSystemWindowInsetLeft();t=insets.getSystemWindowInsetTop();r=insets.getSystemWindowInsetRight();b=insets.getSystemWindowInsetBottom();}
     v.setPadding(l,t,r,b);
     return insets;
    }
   });
   web.setFitsSystemWindows(true);
  }catch(Exception e){}
 }
 static final String HOME="https://appassets.androidplatform.net/index.html";
 @Override public void onCreate(Bundle b){super.onCreate(b);if(getIntent()!=null&&getIntent().getBooleanExtra("webdebug",false)){try{android.webkit.WebView.setWebContentsDebuggingEnabled(true);}catch(Throwable t){}}applyLaunchMark();web=new WebView(this);web.setBackgroundColor(0xFF090D17);setContentView(web);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);web.addJavascriptInterface(new Store(),"SentrixStore");web.addJavascriptInterface(new AethonUpdate(this),"AethonUpdate");web.setWebViewClient(new WebViewClient(){
 public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){Uri u=r.getUrl();if(!"appassets.androidplatform.net".equals(u.getHost()))return null;String p=u.getPath();if(p==null||p.equals("/"))p="/index.html";if(p.contains(".."))return null;String mime=p.endsWith(".js")?"application/javascript":p.endsWith(".png")?"image/png":"text/html";try{return new WebResourceResponse(mime,"utf-8",getAssets().open(p.substring(1)));}catch(Exception e){return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));}}
 public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){if("appassets.androidplatform.net".equals(r.getUrl().getHost()))return false;try{startActivity(new Intent(Intent.ACTION_VIEW,r.getUrl()));}catch(Exception e){}return true;}
 public void onPageFinished(WebView w,String u){Log.i("SentrixLocal","Bundled local UI ready");}
 });web.loadUrl(HOME);fitSystemBars();}
 class Store {
 @JavascriptInterface public synchronized String load(){try{File f=new File(getFilesDir(),"sentrix-local.json");byte[] b=new byte[(int)f.length()];try(FileInputStream in=new FileInputStream(f)){int n=0,x;while(n<b.length&&(x=in.read(b,n,b.length-n))>0)n+=x;}return new String(b,"UTF-8");}catch(Exception e){return "null";}}
 @JavascriptInterface public synchronized void save(String data){try{if(data.length()>20000000)return;new JSONObject(data);File f=new File(getFilesDir(),"sentrix-local.json"),t=new File(getFilesDir(),"sentrix-local.tmp");try(FileOutputStream out=new FileOutputStream(t)){out.write(data.getBytes("UTF-8"));out.getFD().sync();}if(!t.renameTo(f))throw new IOException();}catch(Exception e){Log.e("SentrixLocal","Local save failed");}}
 @JavascriptInterface public void sync(String token,String data){new Thread(new Runnable(){ public void run(){JSONObject out=new JSONObject();try{JSONArray local=new JSONArray(data),mappings=new JSONArray();for(int i=0;i<local.length();i++){JSONObject w=local.getJSONObject(i);String rid=w.optString("remoteId","");if("null".equals(rid))rid="";JSONObject body=new JSONObject();body.put("name",w.getString("name"));body.put("graph",w.getJSONObject("graph"));JSONObject reply=request(token,rid.isEmpty()?"POST":"PUT","/api/workflows"+(rid.isEmpty()?"":"/"+URLEncoder.encode(rid,"UTF-8")),body);JSONObject m=new JSONObject();m.put("localId",w.getString("id"));m.put("remoteId",reply.getString("id"));mappings.put(m);}JSONObject list=request(token,"GET","/api/workflows",null);JSONArray downloaded=new JSONArray(),items=list.getJSONArray("workflows");for(int i=0;i<items.length();i++){String rid=items.getJSONObject(i).getString("id");boolean known=false;for(int k=0;k<mappings.length();k++)if(mappings.getJSONObject(k).getString("remoteId").equals(rid))known=true;if(!known)downloaded.put(request(token,"GET","/api/workflows/"+URLEncoder.encode(rid,"UTF-8"),null));}out.put("mappings",mappings);out.put("downloaded",downloaded);}catch(Exception e){try{out.put("error","Sync could not finish. Check your connection and existing account token. Local data was kept.");}catch(Exception ignored){}}final String js="window.syncDone&&window.syncDone("+JSONObject.quote(out.toString())+")";runOnUiThread(new Runnable(){public void run(){web.evaluateJavascript(js,null);}});}}).start();}
 }
 JSONObject request(String token,String method,String route,JSONObject body)throws Exception{HttpURLConnection c=(HttpURLConnection)new URL("https://sentrix.aethongroup.workers.dev"+route).openConnection();c.setRequestMethod(method);c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setRequestProperty("Authorization","Bearer "+token);if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");try(OutputStream o=c.getOutputStream()){o.write(body.toString().getBytes("UTF-8"));}}int code=c.getResponseCode();if(code<200||code>=300)throw new IOException("API error");ByteArrayOutputStream b=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))>0){b.write(buf,0,n);if(b.size()>10000000)throw new IOException();}}c.disconnect();return new JSONObject(b.toString("UTF-8"));}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}

/** The window Android draws before onCreate is fixed dp; this makes our own window exact for the
 *  screen we are actually on: the mark at a 0.296 box of the short side, mark contained, on #06070d. */
private void applyLaunchMark(){
 try{
  android.util.DisplayMetrics dm=getResources().getDisplayMetrics();
  int shortSide=Math.min(dm.widthPixels,dm.heightPixels);
  int w=Math.round(shortSide*0.296f), h=w;  /* square box, the mark is contained inside it */
  int id=getResources().getIdentifier("splash_mark","drawable",getPackageName());
  if(id==0) return;
  android.graphics.drawable.Drawable d=getResources().getDrawable(id,getTheme());
  android.graphics.Bitmap bm=((android.graphics.drawable.BitmapDrawable)d).getBitmap();
  android.graphics.drawable.BitmapDrawable mark=new android.graphics.drawable.BitmapDrawable(getResources(),android.graphics.Bitmap.createScaledBitmap(bm,w,h,true));
  android.graphics.drawable.LayerDrawable bg=new android.graphics.drawable.LayerDrawable(new android.graphics.drawable.Drawable[]{new android.graphics.drawable.ColorDrawable(android.graphics.Color.parseColor("#06070d")),mark});
  bg.setLayerGravity(1,android.view.Gravity.CENTER);
  getWindow().setBackgroundDrawable(bg);
 }catch(Throwable t){}
}
}
