package com.aethon.omniverse;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * DATUM TV: one WebView over the site this repository builds, and CORTEX's updater behind it.
 *
 * This is the shell decision 2 in datum-tv/LANE.md asks for - CORTEX's shell, cut down to what a TV app
 * needs and nothing else. No notifications, no flavours, no splash of our own: the page has its own splash
 * and drawing a second one over it would show two.
 *
 * The page has no update panel (measured 2026-12-19: datum-tv/web/app.js names no AethonUpdater and no
 * updateCheck), so the app does the checking itself, on resume, and applies what it finds. That is the rule
 * every product here has to meet - an app that cannot update itself from inside is an app that needs a
 * person with a cable - and it must not depend on the page asking.
 *
 * What is deliberately NOT here: the 1876-line CORTEX MainActivity, which is a launcher in its own right
 * with notification-listener plumbing, a native splash and a bridge surface for a page that has none of
 * that. Copying it would have been a second app inside this one. Updater, UpdateBridge and
 * AfterUpdateReceiver are taken from CORTEX as they are, because the updater is the one component that can
 * brick a phone or lie about being current, and it is already measured on a phone and in the gate.
 */
public class MainActivity extends Activity {

    /** Package-visible: UpdateBridge and Updater reach the page through it. */
    WebView web;

    private FrameLayout root;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = new FrameLayout(this);
        web = new WebView(this);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        /* The streams a TV app plays are not all https, and a WebView that refuses cleartext shows an empty
           player with no error the person can act on. The page itself is local (file:///android_asset). */
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setAllowFileAccess(true);

        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                root.removeView(customView);
                customView = null;
                web.setVisibility(View.VISIBLE);
                if (customCallback != null) customCallback.onCustomViewHidden();
                customCallback = null;
            }
        });

        /* The page is bundled, so it opens with no network at all. A shell that fetched its own UI would show
           an empty screen on a TV with no connection, which is the defect this app exists to avoid. */
        web.loadUrl("file:///android_asset/www/index.html");
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
    }

    @Override
    protected void onResume() {
        super.onResume();
        Updater.onResume();
        /* A yes that was interrupted by the "install unknown apps" switch is finished here, before anything
           new is asked: the person already said yes and the download is on disk. */
        Updater.resumePending(this);
        checkForUpdate();
    }

    @Override
    protected void onPause() {
        Updater.onPause();
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        if (customView != null) {
            if (customCallback != null) customCallback.onCustomViewHidden();
            root.removeView(customView);
            customView = null;
            customCallback = null;
            web.setVisibility(View.VISIBLE);
            return;
        }
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }

    /** One check per resume. A failure says nothing on screen: an updater that reports "up to date" because
        its read failed is worse than one that stays quiet, and the page has nowhere to show it anyway. */
    private void checkForUpdate() {
        Updater.check(this, new Updater.Sink() {
            @Override
            public void send(String json) {
                if (json == null || !json.contains("\"available\":true")) return;
                Updater.apply(MainActivity.this, new Updater.Sink() {
                    @Override
                    public void send(String ignored) {
                    }
                });
            }
        });
    }
}
