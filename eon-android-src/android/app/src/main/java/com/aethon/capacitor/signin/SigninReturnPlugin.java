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
 *   2. The registered redirect is a web URL on a host that is NOT the app's own (the app is a bundled
 *      tree on its local origin). It must never be loaded: this plugin catches that navigation before it
 *      leaves, hands the code and state to the page's own handler, and blocks the load. The page then
 *      exchanges the code itself with the PKCE verifier it stored when it started the flow, so the
 *      redirect_uri string is the registered one and no second registered URI is needed.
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

    /**
     * Configure the component. Call before the bridge is created, e.g. from Application.onCreate or a
     * static initialiser in MainActivity, with the host and path of the app's registered redirect URI:
     * https://example.pages.dev/auth becomes ("example.pages.dev", "/auth").
     */
    public static void configure(String host, String path) {
        redirectHost = host == null ? "" : host;
        redirectPath = path == null || path.isEmpty() ? "/" : path;
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (redirectHost.isEmpty() || url == null) return null;
        if (!"https".equals(url.getScheme())) return null;
        if (!redirectHost.equals(url.getHost())) return null;
        String path = url.getPath() == null ? "/" : url.getPath();
        if (!path.equals(redirectPath)) return null;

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

        final Bridge b = getBridge();
        if (b == null || b.getWebView() == null) return null;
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
