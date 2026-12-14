package com.aethon.omniverse;

/** One place for evaluating JavaScript in the page, so the bridge does not reach into the WebView. */
final class WebViewScript {

    private WebViewScript() {
    }

    static void run(MainActivity act, String script) {
        if (act == null || act.web == null || script == null) return;
        try {
            act.web.evaluateJavascript(script, null);
        } catch (Throwable t) {
            android.util.Log.i("CORTEX", "script could not be evaluated: " + t);
        }
    }
}
