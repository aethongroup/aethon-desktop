package com.aethon.almahdy;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * المهدي: the store at almahdy-store.pages.dev as an app. It opens straight
 * into the site with no browser bar, the back button walks the site's own
 * history, and the app updates itself in place.
 *
 * The microphone and the camera are part of that: the store's pages use them
 * for voice input and for photo uploads. A WebView refuses getUserMedia
 * outright unless the app answers WebChromeClient.onPermissionRequest, and it
 * cannot answer honestly unless it holds the matching Android permission. So
 * the page's request is what triggers the Android dialog, at the moment the
 * page asks, and the page is granted only once that permission is really held.
 * Nothing is sent to Settings.
 *
 * Cold start: the window is put up and painted before the WebView is built, so
 * the app answers the launcher immediately and never shows an unresponsive
 * window while the store's own page is still coming up.
 */
public class MainActivity extends Activity {

    static final String TAG = "ALMAHDY";
    static final String SITE = "https://almahdy-store.pages.dev/";

    private static final int REQ_PAGE_PERMISSIONS = 4001;
    private static final int REQ_FILE_CHOOSER = 4002;

    private FrameLayout root;
    private WebView web;
    private PermissionRequest pendingPageRequest;
    private ValueCallback<Uri[]> pendingFileCallback;
    private String[] pendingAndroidPermissions = new String[0];
    private boolean backProbePushed;
    private android.widget.EditText probeField;

    /** Gate hook: reports back from the page's own JavaScript, for the emulator proof. */
    public class Probe {
        @JavascriptInterface
        public void report(String line) {
            Log.i(TAG, "probe=" + line);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Log.i(TAG, "oncreate start, cold=" + (savedInstanceState == null));

        // Edge to edge for real: the window is laid out over the system bars,
        // and the store's own background runs under the status bar, the
        // gesture bar and a notch.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0f3b8c"));
        setContentView(root);
        goFullScreen();

        // The bars are hidden, so the page gets the whole screen. The one inset
        // that must still be respected is the keyboard: it takes the bottom of
        // the screen, so the page is lifted above it instead of being covered.
        ViewCompat.setOnApplyWindowInsetsListener(root, new androidx.core.view.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsetsCompat onApplyWindowInsets(View v, WindowInsetsCompat insets) {
                boolean status = insets.isVisible(WindowInsetsCompat.Type.statusBars());
                boolean nav = insets.isVisible(WindowInsetsCompat.Type.navigationBars());
                int ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
                int cutoutTop = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).top;
                Log.i(TAG, "insets status=" + status + " nav=" + nav
                        + " ime=" + ime + " cutoutTop=" + cutoutTop);
                v.setPadding(0, 0, 0, ime);
                if (status || nav) {
                    v.post(new Runnable() {
                        @Override
                        public void run() {
                            goFullScreen();
                        }
                    });
                }
                return insets;
            }
        });

        // First frame first. Building a WebView on the launch path is what makes
        // a cold start feel stuck; the window is already up and painted here.
        root.postDelayed(new Runnable() {
            @Override
            public void run() {
                createWeb();
            }
        }, 32);
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWeb() {
        Log.i(TAG, "first frame painted, creating the WebView");
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0f3b8c"));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " Almahdy-Android/" + BuildConfig.VERSION_NAME);

        web.addJavascriptInterface(new Probe(), "AlmahdyProbe");
        web.setWebChromeClient(new Chrome());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                Log.i(TAG, "loaded=" + url + " innerWidth=" + view.getWidth());
                runGateProbe();
                runBackProbe(url);
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                Log.i(TAG, "history=" + url + " canBack=" + view.canGoBack());
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(SITE);

        // The release check is a network call; it waits until the store is on
        // screen instead of competing with the first paint.
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                Updater.checkQuietly(MainActivity.this);
            }
        }, 4000);
    }

    private class Chrome extends WebChromeClient {

        /**
         * The page asked for the microphone or the camera. Grant it only when
         * the app already holds the Android permission; otherwise ask for that
         * permission now, so the Android dialog appears here and the page gets
         * its answer as soon as the person answers it.
         */
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                  try {
                    List<String> needed = new ArrayList<>();
                    List<String> grantable = new ArrayList<>();
                    for (String res : request.getResources()) {
                        String perm = null;
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                            perm = Manifest.permission.RECORD_AUDIO;
                        } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                            perm = Manifest.permission.CAMERA;
                        }
                        if (perm == null) {
                            continue;
                        }
                        grantable.add(res);
                        if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) {
                            needed.add(perm);
                        }
                    }
                    if (grantable.isEmpty()) {
                        Log.i(TAG, "page permission request not supported, denying");
                        request.deny();
                        return;
                    }
                    if (needed.isEmpty()) {
                        Log.i(TAG, "page permission granted: " + grantable);
                        request.grant(grantable.toArray(new String[0]));
                        return;
                    }
                    Log.i(TAG, "page permission needs the Android dialog: " + needed);
                    if (pendingPageRequest != null) {
                        pendingPageRequest.deny();
                    }
                    pendingPageRequest = request;
                    pendingAndroidPermissions = needed.toArray(new String[0]);
                    requestPermissions(pendingAndroidPermissions, REQ_PAGE_PERMISSIONS);
                  } catch (Throwable t) {
                    // Never let the permission plumbing take the app down with it:
                    // a denied page is a bad page, a dead app is a dead store.
                    Log.i(TAG, "page permission request failed: " + t);
                    try {
                        request.deny();
                    } catch (Throwable ignored) {
                    }
                  }
                }
            });
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (pendingFileCallback != null) {
                pendingFileCallback.onReceiveValue(null);
            }
            pendingFileCallback = callback;
            try {
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                        params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                String[] accept = params.getAcceptTypes();
                if (accept != null && accept.length > 0 && accept[0] != null && !accept[0].isEmpty()) {
                    pick.putExtra(Intent.EXTRA_MIME_TYPES, accept);
                }
                startActivityForResult(Intent.createChooser(pick, "اختيار ملف"), REQ_FILE_CHOOSER);
                return true;
            } catch (Exception e) {
                Log.i(TAG, "file chooser failed: " + e);
                pendingFileCallback = null;
                callback.onReceiveValue(null);
                return false;
            }
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            Log.i(TAG, "console " + m.message());
            return true;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        goFullScreen();
        if (requestCode != REQ_PAGE_PERMISSIONS) {
            return;
        }
        PermissionRequest page = pendingPageRequest;
        pendingPageRequest = null;
        if (page == null) {
            return;
        }
        List<String> granted = new ArrayList<>();
        for (int i = 0; i < permissions.length; i++) {
            boolean ok = i < results.length && results[i] == PackageManager.PERMISSION_GRANTED;
            Log.i(TAG, "android permission " + permissions[i] + " granted=" + ok);
            if (!ok) {
                continue;
            }
            if (Manifest.permission.RECORD_AUDIO.equals(permissions[i])) {
                granted.add(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
            } else if (Manifest.permission.CAMERA.equals(permissions[i])) {
                granted.add(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
            }
        }
        if (granted.isEmpty()) {
            Log.i(TAG, "page permission denied by the person");
            page.deny();
        } else {
            Log.i(TAG, "page permission granted after the dialog: " + granted);
            page.grant(granted.toArray(new String[0]));
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            ValueCallback<Uri[]> callback = pendingFileCallback;
            pendingFileCallback = null;
            if (callback == null) {
                return;
            }
            if (resultCode != RESULT_OK || data == null) {
                callback.onReceiveValue(null);
                return;
            }
            Uri single = data.getData();
            if (single != null) {
                callback.onReceiveValue(new Uri[]{single});
                return;
            }
            if (data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                Uri[] many = new Uri[n];
                for (int i = 0; i < n; i++) {
                    many[i] = data.getClipData().getItemAt(i).getUri();
                }
                callback.onReceiveValue(many);
                return;
            }
            callback.onReceiveValue(null);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /**
     * The emulator proof: with --ez almahdy_mic_probe true the page itself asks
     * for the microphone exactly as it would when someone taps its microphone,
     * and reports what came back. The Android dialog is a real one; the gate
     * screenshots it, allows it, and reads the report.
     */
    private void runGateProbe() {
        Intent intent = getIntent();
        if (intent == null) {
            return;
        }
        final boolean mic = intent.getBooleanExtra("almahdy_mic_probe", false);
        final boolean cam = intent.getBooleanExtra("almahdy_cam_probe", false);
        final boolean ime = intent.getBooleanExtra("almahdy_ime_probe", false);
        if (ime) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // The keyboard proof: focus whatever field the store has, so
                    // the keyboard comes up over the page for the gate to see.
                    web.evaluateJavascript(
                            "(function(){var e=document.querySelector("
                          + "'input:not([type=file]),textarea,[contenteditable=true]');"
                          + "if(!e){AlmahdyProbe.report('ime=no-text-field');return 'none';}"
                          + "e.focus();AlmahdyProbe.report('ime=focused ' + (e.name||e.type||e.tagName));"
                          + "return 'ok';})()", null);
                    // The store's own fields are not always text fields (its
                    // login is a keypad), so if the page has none, raise the
                    // keyboard with a field of the app's own: what is being
                    // proven here is that the page moves above the keyboard.
                    web.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                if (probeField != null) {
                                    return;
                                }
                                android.widget.EditText f = new android.widget.EditText(MainActivity.this);
                                f.setAlpha(0f);
                                probeField = f;
                                root.addView(f, new FrameLayout.LayoutParams(1, 1));
                                f.requestFocus();
                                android.view.inputmethod.InputMethodManager imm =
                                        (android.view.inputmethod.InputMethodManager)
                                                getSystemService(INPUT_METHOD_SERVICE);
                                if (imm != null) {
                                    imm.showSoftInput(f, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT);
                                }
                                Log.i(TAG, "ime=probe-field raised");
                            } catch (Throwable t) {
                                Log.i(TAG, "ime=probe-field failed: " + t);
                            }
                        }
                    }, 3000);
                }
            }, 6000);
        }
        if (!mic && !cam) {
            return;
        }
        final String constraints = mic && cam ? "{audio:true,video:true}"
                : mic ? "{audio:true}" : "{video:true}";
        final String script =
                "(async () => { try {"
              + "  const st = await navigator.mediaDevices.getUserMedia(" + constraints + ");"
              + "  const a = st.getAudioTracks()[0], v = st.getVideoTracks()[0];"
              + "  let bytes = 0;"
              + "  if (a) { try {"
              + "    const rec = new MediaRecorder(st); const chunks = [];"
              + "    rec.ondataavailable = e => chunks.push(e.data);"
              + "    const stopped = new Promise(r => rec.onstop = r);"
              + "    rec.start(); await new Promise(r => setTimeout(r, 2500)); rec.stop(); await stopped;"
              + "    bytes = chunks.reduce((n, c) => n + c.size, 0);"
              + "  } catch (e) { AlmahdyProbe.report('record-failed ' + e.name); } }"
              + "  AlmahdyProbe.report('mic=granted audio=' + (a ? a.readyState : 'none')"
              + "    + ' video=' + (v ? v.readyState : 'none') + ' bytes=' + bytes);"
              + "} catch (e) { AlmahdyProbe.report('mic=denied ' + e.name + ' ' + e.message); } })();";
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript(script, null);
            }
        }, 1500);
    }

    /**
     * The back-button proof: with --ez almahdy_back_probe true the page is given
     * one more history entry, the gate presses the system back button, and the
     * log shows the app walking that entry back instead of closing.
     */
    private void runBackProbe(String url) {
        Intent intent = getIntent();
        if (intent == null || !intent.getBooleanExtra("almahdy_back_probe", false)) {
            return;
        }
        if (backProbePushed) {
            return;
        }
        backProbePushed = true;
        Log.i(TAG, "backprobe=start url=" + url);
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                // A real second navigation, not a scripted history entry: the
                // app must walk back out of a page it actually loaded.
                web.loadUrl(SITE + "?gate=back");
                Log.i(TAG, "backprobe=pushed url=" + web.getUrl());
            }
        }, 1000);
    }

    /**
     * Immersive: both bars hidden, and an edge swipe brings them back for a
     * moment before they hide themselves again. Applied on every focus change,
     * so a dialog or the keyboard cannot leave the app in a windowed state.
     */
    private void goFullScreen() {
        WindowInsetsControllerCompat c =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        goFullScreen();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) goFullScreen();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            Log.i(TAG, "back=walking history, url before=" + web.getUrl());
            web.goBack();
        } else {
            Log.i(TAG, "back=no history, leaving the app");
            super.onBackPressed();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            Updater.checkQuietly(this);
        }
    }
}
