package com.aethon.lucid;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import com.getcapacitor.Bridge;

import org.json.JSONObject;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/**
 * The return-leg probe, copied into a throwaway copy of the LUCID Android project by
 * tools/device/signin_stub/harness.sh. It is never built into a product: the copy gets its own
 * applicationId, nothing from it is published, and it talks to a stub on this machine only.
 *
 * It exists for one question no JVM test can answer: with the shipped shared handler and the
 * shipped Capacitor component, does a code that comes back to the app's own origin end up as a
 * stored session and an email on the account control?
 *
 * It changes nothing in the product's page, handler or component. Two things are added, both of
 * them only in this copy:
 *
 *   1. A WebViewClient that answers exactly two URLs - the shared scripts, from the pinned bytes,
 *      and the authorize navigation, from the local stub. Everything else is Capacitor's own.
 *      The authorize navigation has to be answered here rather than by the page: start() sets
 *      location.href, and a top-level navigation cannot be rewritten from script.
 *   2. Nothing else. The token and userinfo calls carry request bodies, which a WebViewClient
 *      cannot see, so the page's own fetch is pointed at the stub by a one-line shim that the
 *      harness inserts into the copy's index.html and prints in its log.
 *
 * The probe also starts the flow itself, because the subject here is the return leg: the sign-in
 * sheet is gated by the sign-in gate, and driving a menu path would add a second, unrelated way
 * for this gate to go red.
 */
public class ProbeApp extends Application {
    static final String TAG = "signin-stub";
    /** The local stub. Fixed so the runner's `adb reverse` and this constant cannot disagree. */
    static final String STUB = "http://127.0.0.1:8787";
    static final String PRODUCT_HOST = "datumhq.pages.dev";
    static final String APP_HOST = "lucid-aethon.pages.dev";
    private static final int ARM_TRIES = 20;
    private static final int WATCH_TRIES = 60;

    private boolean installed = false;

    @Override
    public void onCreate() {
        super.onCreate();
        registerActivityLifecycleCallbacks(new ActivityLifecycleCallbacks() {
            @Override public void onActivityCreated(Activity a, Bundle b) {}
            @Override public void onActivityStarted(Activity a) {}
            @Override public void onActivityStopped(Activity a) {}
            @Override public void onActivitySaveInstanceState(Activity a, Bundle b) {}
            @Override public void onActivityDestroyed(Activity a) {}
            @Override public void onActivityPaused(Activity a) {}
            @Override public void onActivityResumed(Activity a) {
                if (!installed && a instanceof BridgeActivity) install((BridgeActivity) a);
            }
        });
    }

    private void install(BridgeActivity activity) {
        Bridge bridge = activity.getBridge();
        if (bridge == null || bridge.getWebView() == null) return;
        installed = true;
        final WebView web = bridge.getWebView();
        web.setWebViewClient(new StubClient(bridge));
        Log.i(TAG, "SIGNIN-STUB webview client installed; only " + PRODUCT_HOST + " is touched");
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() { arm(web, 0); }
        }, 2500);
    }

    /** Wait for the shipped handler and the account control to be on the page, then start the flow. */
    private void arm(final WebView web, final int attempt) {
        if (attempt >= ARM_TRIES) {
            Log.i(TAG, "SIGNIN-STUB NOT ARMED: the handler or the account control never appeared");
            return;
        }
        final String probe = "(function(){var o=window.DATUM_OAUTH,a=document.querySelector('#datumAccountBtn');"
                + "return (o&&typeof o.start==='function'?'oauth':'no-oauth')+','+(a?'control':'no-control');})()";
        web.evaluateJavascript(probe, value -> {
            String v = value == null ? "" : value.replace("\"", "");
            if (v.startsWith("oauth,control")) {
                Log.i(TAG, "SIGNIN-STUB armed: the shipped handler and the account control are on the page");
                web.evaluateJavascript("window.DATUM_OAUTH.start()", r -> {
                    Log.i(TAG, "SIGNIN-STUB start() returned " + r);
                    new Handler(Looper.getMainLooper()).postDelayed(() -> watch(web, 0), 1500);
                });
            } else {
                new Handler(Looper.getMainLooper()).postDelayed(
                        () -> arm(web, attempt + 1), 700);
            }
        });
    }

    /**
     * Read the account control and the stored session until the control stops saying "Sign in".
     * The label is the shared script's own render of the session, so this reads the product's
     * control rather than a value this probe wrote.
     */
    private void watch(final WebView web, final int attempt) {
        if (attempt >= WATCH_TRIES) {
            Log.i(TAG, "SIGNIN-STUB watch ended without a signed-in control");
            return;
        }
        final String js = "(function(){var b=document.querySelector('#datumAccountBtn'),"
                + "l=b&&b.querySelector('.lbl'),t=null;try{t=localStorage.getItem('aethon_token');}catch(e){}"
                + ";return [l?l.textContent:'(no control)',t?'token':'no-token',"
                + "window.__finishResult||'(finishCode not answered yet)'].join('|');})()";
        web.evaluateJavascript(js, value -> {
            String v = value == null ? "" : value.replace("\"", "");
            Log.i(TAG, "SIGNIN-STUB state " + v);
            String label = v.split("\\|")[0];
            boolean signedOut = label.isEmpty() || label.equals("Sign in") || label.equals("(no control)");
            if (!signedOut) {
                Log.i(TAG, "SIGNIN-STUB the account control is signed in: " + v);
                return;
            }
            new Handler(Looper.getMainLooper()).postDelayed(() -> watch(web, attempt + 1), 900);
        });
    }

    /** Capacitor's client, with two URLs answered here and every other one left alone. */
    static class StubClient extends BridgeWebViewClient {
        private final Application app;

        StubClient(Bridge bridge) {
            super(bridge);
            this.app = (Application) bridge.getContext().getApplicationContext();
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            try {
                if (request == null || request.getUrl() == null) return super.shouldInterceptRequest(view, request);
                String host = request.getUrl().getHost();
                String path = request.getUrl().getPath();
                // Every request the WebView makes passes here, so this is where the run can COUNT what
                // leaves for somewhere else instead of asserting that nothing did. A harness that says
                // "no production request was made" because it saw none is the defect this counter
                // exists to remove: on 2026-12-15 the exchange went to the real provider and the run
                // still printed that sentence.
                // The app's own origin is not egress: the page is loaded from it and so are its
                // stylesheets, scripts and fonts. Counting those made the first version of this guard
                // fire on the app itself (run 49559357303), which would have been a guard that reports
                // a defect every time it runs - as useless as one that never fires.
                // The provider host is only local for the paths this client answers itself: the two
                // shared scripts and the authorize leg. Any other path on it is a request to the real
                // provider, and that is exactly the leak the count exists to catch - excluding the host
                // outright hid it, and the run then printed "0" while the exchange went to production
                // (runs 49554881390 and 49563784070).
                boolean servedHere = PRODUCT_HOST.equals(host) && path != null
                        && ("/datum-oauth.v1.js".equals(path) || "/datum-account.js".equals(path)
                            || "/auth-modal.v1.js".equals(path) || "/favicon.ico".equals(path)
                            || "/api/auth/providers".equals(path)
                            || path.startsWith("/api/auth/me")
                            || path.startsWith("/api/auth/oauth/datum/userinfo")
                            || path.startsWith("/api/auth/oauth/datum/authorize"));
                if (host != null && !servedHere && !APP_HOST.equals(host) && !"127.0.0.1".equals(host)) {
                    Log.i(TAG, "SIGNIN-STUB EGRESS to " + host + (path == null ? "" : path));
                }
                if (!PRODUCT_HOST.equals(host) || path == null) return super.shouldInterceptRequest(view, request);

                if ("/favicon.ico".equals(path)) {
                    return new WebResourceResponse("image/x-icon", null, 204, "no content",
                            new HashMap<>(), new ByteArrayInputStream(new byte[0]));
                }
                if ("/api/auth/providers".equals(path)) {
                    // What the modal asks before it draws: answered here, so the modal is local too.
                    String body = "{\"ok\":true,\"password\":true,\"google\":false,\"github\":false,"
                            + "\"facebook\":false,\"discord\":false,\"microsoft\":false,"
                            + "\"configured\":{\"google\":false,\"github\":false,\"facebook\":false}}";
                    Log.i(TAG, "SIGNIN-STUB served /api/auth/providers from the probe");
                    return new WebResourceResponse("application/json", "UTF-8",
                            new ByteArrayInputStream(body.getBytes("UTF-8")));
                }
                if ("/datum-oauth.v1.js".equals(path) || "/datum-account.js".equals(path)
                        || "/auth-modal.v1.js".equals(path)) {
                    // The pinned bytes, served from this APK. The page is not edited and no request
                    // leaves the device for them.
                    Log.i(TAG, "SIGNIN-STUB served " + path + " from the packaged copy");
                    return new WebResourceResponse("application/javascript", "UTF-8",
                            app.getAssets().open("shared" + path));
                }
                if (path.startsWith("/api/auth/oauth/datum/authorize")) {
                    // The provider answers with a redirect and commits no page of its own, so the app's
                    // document is still the current one when the callback arrives - which is the only
                    // shape the component's handler can work in, and the shape a provider with an
                    // existing session actually takes. WebResourceResponse refuses a 3xx, so the
                    // redirect is followed here and the code and state are handed to the page exactly
                    // where the component would hand them.
                    String location = authorizeLocation(request.getUrl().toString());
                    if (location == null) {
                        Log.i(TAG, "SIGNIN-STUB the stub did not answer the authorize leg with a redirect");
                        return null;
                    }
                    String code = queryParam(location, "code");
                    String state = queryParam(location, "state");
                    Log.i(TAG, "SIGNIN-STUB the provider redirected without a page; handing code and state "
                            + "to the page's own handler (code " + (code == null ? "MISSING" : "present") + ")");
                    final WebView w = view;
                    // The handler answers with a promise, and evaluateJavascript serialises that promise as
                    // {}. So the probe stores what it resolved to and the watch loop reads it back: without
                    // that, a refusal of any kind is silent, which is how "finishCode returned {}" and no
                    // token request went unexplained on 2026-12-15. The value is the handler's own object -
                    // no_code, no_verifier, state_mismatch, unknown_origin, network, or a provider error.
                    w.post(() -> w.evaluateJavascript(
                            "(function(){try{var p=window.DatumOAuth&&window.DatumOAuth.finishCode("
                                    + JSONObject.quote(code == null ? "" : code) + ","
                                    + JSONObject.quote(state == null ? "" : state) + ");"
                                    + "if(!p||!p.then){window.__finishResult='no promise returned';return;}"
                                    + "p.then(function(r){window.__finishResult=JSON.stringify(r);},"
                                    + "function(e){window.__finishResult='threw '+(e&&e.message||e);});"
                                    + "}catch(e){window.__finishResult='threw '+(e&&e.message||e);}})()",
                            r -> Log.i(TAG, "SIGNIN-STUB finishCode called; its answer is read back by the watch loop")));
                    return new WebResourceResponse("text/plain", "UTF-8", 204, "no content",
                            new HashMap<>(), new ByteArrayInputStream(new byte[0]));
                }
                if (path.startsWith("/api/auth/me") || path.startsWith("/api/auth/oauth/datum/userinfo")) {
                    // Who the token belongs to. The handler asks this after storing a token, and until
                    // this branch existed the call went to the real provider, answered 401, and the run
                    // reported a successful sign-in with an empty email (run 49573764117). Same rule as
                    // everywhere else here: the stub answers, or the run says it could not measure.
                    Log.i(TAG, "SIGNIN-STUB serving " + path + " from the stub");
                    return stubResponse(request, view);
                }
                return super.shouldInterceptRequest(view, request);
            } catch (Exception e) {
                Log.i(TAG, "SIGNIN-STUB could not answer " + request.getUrl() + ": " + e);
                return super.shouldInterceptRequest(view, request);
            }
        }


        /** Pass one request through to the stub and hand its answer back unchanged. */
        private WebResourceResponse stubResponse(WebResourceRequest request, WebView view) throws Exception {
            String url = request.getUrl().toString();
            String rest = url.substring(url.indexOf(PRODUCT_HOST) + PRODUCT_HOST.length());
            HttpURLConnection c = (HttpURLConnection) new URL(STUB + rest).openConnection();
            c.setRequestMethod(request.getMethod() == null ? "GET" : request.getMethod());
            String auth = request.getRequestHeaders() == null ? null
                    : request.getRequestHeaders().get("Authorization");
            if (auth != null) c.setRequestProperty("Authorization", auth);
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            int status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            if (in != null) {
                byte[] chunk = new byte[4096];
                int n;
                while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
                in.close();
            }
            Log.i(TAG, "SIGNIN-STUB " + rest + " answered " + status + " by the stub");
            return new WebResourceResponse("application/json", "UTF-8", status, "stub",
                    new HashMap<>(), new ByteArrayInputStream(buf.toByteArray()));
        }

        /** Ask the stub for the authorize leg and read the Location it answers with, following nothing. */
        private String authorizeLocation(String absolute) throws Exception {
            String rest = absolute.substring(absolute.indexOf(PRODUCT_HOST) + PRODUCT_HOST.length());
            HttpURLConnection c = (HttpURLConnection) new URL(STUB + rest).openConnection();
            c.setRequestMethod("GET");
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            int status = c.getResponseCode();
            String loc = c.getHeaderField("Location");
            Log.i(TAG, "SIGNIN-STUB authorize leg: stub answered " + status
                    + (loc == null ? " with no Location" : " with a Location"));
            return (status >= 300 && status < 400) ? loc : null;
        }

        private static String queryParam(String url, String name) {
            try {
                java.net.URI u = java.net.URI.create(url);
                String q = u.getQuery();
                if (q == null) return null;
                for (String part : q.split("&")) {
                    int eq = part.indexOf('=');
                    if (eq > 0 && part.substring(0, eq).equals(name)) {
                        return java.net.URLDecoder.decode(part.substring(eq + 1), "UTF-8");
                    }
                }
            } catch (Exception ignored) {
            }
            return null;
        }

        /** A GET with no body, so the stub's own status and Location reach the WebView unchanged. */
        private WebResourceResponse forward(String absolute) throws Exception {
            String rest = absolute.substring(absolute.indexOf(PRODUCT_HOST) + PRODUCT_HOST.length());
            HttpURLConnection c = (HttpURLConnection) new URL(STUB + rest).openConnection();
            c.setRequestMethod("GET");
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            int status = c.getResponseCode();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            if (in != null) {
                byte[] chunk = new byte[8192];
                int n;
                while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
                in.close();
            }
            Map<String, String> headers = new HashMap<>();
            String loc = c.getHeaderField("Location");
            if (loc != null) headers.put("Location", loc);
            String type = c.getHeaderField("Content-Type");
            String mime = type == null ? "text/html" : type.split(";")[0].trim();
            return new WebResourceResponse(mime, "UTF-8", status, "stub", headers,
                    new ByteArrayInputStream(buf.toByteArray()));
        }
    }
}
