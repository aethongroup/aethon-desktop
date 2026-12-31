package com.aethon.capacitor.signin;

import android.net.Uri;

import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Keeps a web sign-in inside the app.
 *
 * The problem this exists for, once, for every Capacitor app we ship: the provider's sign-in page is on
 * another host, so Capacitor sends the navigation out to the system browser (Bridge.launchIntent opens an
 * external ACTION_VIEW for any host that is neither the app's own nor in server.allowNavigation). The user
 * signs in inside Chrome, the provider redirects to the app's registered web callback, and the browser
 * keeps the code and the token. The app is never signed in.
 *
 * Two halves, both needed:
 *   1. server.allowNavigation lists the provider's host, so the sign-in page loads inside the WebView.
 *      This plugin does not do that; it is a line in capacitor.config.json.
 *   2. The registered redirect is a web URL. The app is a bundled tree with no edge behind it, so that
 *      path has no file unless the app ships one - and if it does not, the navigation has to be caught.
 *
 * There are therefore two ways to answer the redirect, and which one an app gets is decided by its own
 * bundle, not by a setting:
 *
 *   The app ships the callback page (/auth/index.html in the web tree). This is the path that runs in
 *   production and the only one LUCID takes. The navigation is blocked and the app's own page is loaded
 *   at the app's own origin with the query intact, so the page's handler runs where the PKCE verifier was
 *   stored, compares state, spends the code and stores the token. Google, GitHub and Facebook all answer
 *   the authorize request with a 302 to the registered redirect, so this - a real navigation arriving at
 *   the app's own address - is the shape that actually happens.
 *
 *   The app ships no such page. The code is pushed into the page that happens to be showing
 *   (evaluateJavascript). In a real sign-in that page is the provider's own document on another host,
 *   where window.DatumOAuth does not exist: the guarded call is a silent no-op that still reports success
 *   and the code is thrown away with the page. This branch is a migration aid for apps that have not
 *   shipped the page yet. It is not proved and must not be read as working; LUCID stopped taking it in
 *   1.10.53 after the direct build was found to have lost every code this way.
 *
 * Capacitor asks every registered plugin about a navigation before it decides where it goes
 * (Bridge.launchIntent calls Plugin.shouldOverrideLoad first), which is why this is a plugin and not a
 * WebViewClient subclass: no surgery on Capacitor's own client, no per-app copy of it.
 *
 * The page's handler is window.DatumOAuth.finishCode(code, state). It is the same entry the desktop shell
 * calls from its lucid:// return, so a fix to the exchange is a fix for both. state is compared there
 * against the value the page stored when it started, so a navigation carrying someone else's code is
 * refused rather than exchanged.
 */
@CapacitorPlugin(name = "SigninReturn")
public class SigninReturnPlugin extends Plugin {

    /** The host and path the provider redirects to. Set once per app from the registered redirect URI. */
    private static String redirectHost = "";
    private static String redirectPath = "/";

    /** The app's own callback page inside the bundle, relative to the web root. */
    private static String callbackAsset = "/auth/index.html";

    /** Whether this bundle carries that page. Null until the first navigation asks. */
    private static Boolean callbackShipped = null;

    /**
     * Configure the component. Call before the bridge is created, e.g. from Application.onCreate or a
     * static initialiser in MainActivity, with the host and path of the app's registered redirect URI:
     * https://example.pages.dev/auth becomes ("example.pages.dev", "/auth").
     */
    public static void configure(String host, String path) {
        redirectHost = host == null ? "" : host;
        redirectPath = path == null || path.isEmpty() ? "/" : path;
    }

    /** Capacitor copies the web root into the APK's assets under public/, so that is where to look. */
    private boolean hasCallbackPage(Bridge b) {
        if (callbackShipped != null) return callbackShipped.booleanValue();
        java.io.InputStream in = null;
        try {
            in = b.getContext().getAssets().open("public" + callbackAsset);
            callbackShipped = Boolean.TRUE;
        } catch (Exception e) {
            callbackShipped = Boolean.FALSE;
        } finally {
            if (in != null) { try { in.close(); } catch (Exception ignored) { } }
        }
        return callbackShipped.booleanValue();
    }

    /** The app's own auth schemes. lucid://auth and aethonlucid://auth are declared for VIEW in the
     *  manifest, so the OS hands them to MainActivity; before 31 Dec 2026 nothing read them.
     */
    public static boolean isAuthUri(Uri url) {
        if (url == null) return false;
        String scheme = url.getScheme();
        String host = url.getHost();
        if (scheme == null || host == null) return false;
        boolean schemeOk = "lucid".equals(scheme) || "aethonlucid".equals(scheme);
        return schemeOk && "auth".equals(host);
    }

    /** Hand a custom-scheme URI to the page's own handler - the same entry the https callback uses, so
     *  both arrivals end in window.DatumOAuth and the page keeps one story about what happened.
     *
     *  A URI with neither a code nor an error is delivered as a REFUSAL, not dropped: a person who taps a
     *  stale sign-in link must see that it did not work. Measured on 1.10.184 (run 52968079348): both
     *  schemes reached the running app and the screen was byte-identical afterwards - delivered and
     *  silently dropped. That is the defect this method closes.
     */
    public static boolean deliverSchemeUri(com.getcapacitor.Bridge b, Uri url) {
        if (b == null || b.getWebView() == null || url == null) return false;
        String code = url.getQueryParameter("code");
        String state = url.getQueryParameter("state");
        String error = url.getQueryParameter("error");
        final String js;
        if (error != null && !error.isEmpty()) {
            JSObject detail = new JSObject();
            detail.put("error", error);
            js = "window.DatumOAuth&&window.DatumOAuth.finishFailed&&window.DatumOAuth.finishFailed(" + detail.toString() + ")";
        } else if (code != null && !code.isEmpty()) {
            js = "window.DatumOAuth&&window.DatumOAuth.finishCode(" + JSObject.quote(code) + "," + JSObject.quote(state == null ? "" : state) + ")";
        } else {
            JSObject detail = new JSObject();
            detail.put("error", "nothing_to_finish");
            js = "window.DatumOAuth&&window.DatumOAuth.finishFailed&&window.DatumOAuth.finishFailed(" + detail.toString() + ")";
        }
        final android.webkit.WebView web = b.getWebView();
        web.post(new Runnable() {
            @Override public void run() { web.evaluateJavascript(js, null); }
        });
        return true;
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (redirectHost.isEmpty() || url == null) return null;
        if (!"https".equals(url.getScheme())) return null;
        if (!redirectHost.equals(url.getHost())) return null;
        String path = url.getPath() == null ? "/" : url.getPath();
        if (!path.equals(redirectPath)) return null;

        final Bridge b = getBridge();
        if (b == null || b.getWebView() == null) return null;

        /* The app's own page, at the app's own origin, with the provider's query untouched. A callback
           with no code and no error is sent here too, so a person who lands on /auth directly reads that
           there is nothing to finish instead of a 404 inside the app. */
        if (hasCallbackPage(b)) {
            String base = b.getLocalUrl();
            if (base != null && !base.isEmpty()) {
                if (base.endsWith("/")) base = base.substring(0, base.length() - 1);
                final String query = url.getEncodedQuery();
                final String target = base + callbackAsset + (query == null || query.isEmpty() ? "" : "?" + query);
                /* Posted, not called inline: this runs inside the navigation callback, and loading from
                   there re-enters the same client while it is deciding where the first navigation goes. */
                b.getWebView().post(new Runnable() {
                    @Override
                    public void run() {
                        b.getWebView().loadUrl(target);
                    }
                });
                /* Blocked: the provider's callback address is never fetched as a page. */
                return true;
            }
        }

        String code = url.getQueryParameter("code");
        String state = url.getQueryParameter("state");
        String error = url.getQueryParameter("error");

        final String js;
        if (error != null) {
            // A refusal is the provider answering, not a failure of this component: tell the page so it can
            // show the reason instead of a spinner, and block the navigation either way.
            JSObject detail = new JSObject();
            detail.put("error", error);
            js = "window.DatumOAuth&&window.DatumOAuth.finishFailed&&window.DatumOAuth.finishFailed(" + detail.toString() + ")";
        } else if (code != null && !code.isEmpty()) {
            js = "window.DatumOAuth&&window.DatumOAuth.finishCode(" + JSObject.quote(code) + "," + JSObject.quote(state == null ? "" : state) + ")";
        } else {
            return null;
        }

        b.getWebView().post(new Runnable() {
            @Override
            public void run() {
                b.getWebView().evaluateJavascript(js, null);
            }
        });
        // Blocked: the callback page is never loaded, so the code stays in the app's own origin.
        return true;
    }
}
