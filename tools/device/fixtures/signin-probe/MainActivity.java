package com.aethon.eon;

import android.os.Bundle;
import android.util.Log;
import android.webkit.JavascriptInterface;
import com.aethon.capacitor.signin.SigninReturnPlugin;
import com.getcapacitor.BridgeActivity;

/**
 * The harness activity, copied over EON's own MainActivity in a throwaway copy of the Android project
 * by tools/device/signin_return_harness.sh. It is never built into a product: the copy is made under a
 * temporary directory, its applicationId is changed, and nothing from it is published.
 *
 * It exists for one question a JVM test cannot answer: does Capacitor's own dispatch - Bridge.launchIntent
 * asking every registered plugin before it decides where a navigation goes - hand the callback to the
 * page's handler inside a packaged app, and block the load.
 */
public class MainActivity extends BridgeActivity {
    static final String TAG = "signin-probe";
    /* Fixed fixture: a host that resolves nowhere, a synthetic code and state, no server involved. */
    static final String FIXTURE_HOST = "fixture.invalid";
    static final String FIXTURE_PATH = "/auth";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SigninReturnPlugin.configure(FIXTURE_HOST, FIXTURE_PATH);
        registerPlugin(SigninReturnPlugin.class);
        super.onCreate(savedInstanceState);
        getBridge().getWebView().addJavascriptInterface(new Probe(), "AethonProbe");
    }

    /** Synthetic values only. Nothing here is a real code, token or account. */
    public static class Probe {
        @JavascriptInterface
        public void record(String code, String state) {
            Log.i(TAG, "SIGNIN-DELIVERED code=" + code + " state=" + state);
        }
        @JavascriptInterface
        public void failed(String detail) {
            Log.i(TAG, "SIGNIN-FAILED " + detail);
        }
    }
}
