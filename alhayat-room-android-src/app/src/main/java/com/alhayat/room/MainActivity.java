package com.alhayat.room;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

/**
 * الحياة as an installed app.
 *
 * The app is one page served from one host, and this shell holds no content of its own: it opens
 * that page as a Trusted Web Activity, which means the page runs in the phone's own Chrome engine.
 * That is deliberate and it is the whole reason this is not a WebView: Android's WebView does not
 * implement getDisplayMedia, so screen sharing inside the classroom's room would not exist in a
 * WebView shell. Chrome implements it, with the system's own consent dialog, and the microphone
 * prompt is Chrome's too - the shell asks for no permission of its own beyond the network.
 *
 * If the phone has no browser that can host a Trusted Web Activity, the page still opens in
 * whatever browser is installed, rather than the app doing nothing when it is tapped.
 */
public class MainActivity extends Activity {

    private static final String START_URL = "https://alhayat-room.aethongroup.workers.dev/";

    /* Chrome first; the others are Chrome-compatible hosts that also run Trusted Web Activities. */
    private static final String[] HOSTS = {
            "com.android.chrome",
            "com.chrome.beta",
            "com.chrome.dev",
            "org.chromium.chrome",
            "com.brave.browser",
            "com.microsoft.emmx"
    };

    private boolean launched = false;
    private CustomTabsSession session;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        bind(0);
        /* A host that binds but never answers would leave the person on the splash screen; after
           two seconds the page is opened in the ordinary browser instead. */
        handler.postDelayed(this::fallback, 2000);
    }

    private void bind(final int index) {
        if (launched) return;
        if (index >= HOSTS.length) {
            fallback();
            return;
        }
        CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
            @Override
            public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
                client.warmup(0);
                session = client.newSession(null);
                launch();
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
                session = null;
            }
        };
        boolean bound = false;
        try {
            bound = CustomTabsClient.bindCustomTabsService(this, HOSTS[index], connection);
        } catch (Exception ignored) {
            bound = false;
        }
        if (!bound) bind(index + 1);
    }

    private void launch() {
        if (launched) return;
        if (session == null) {
            fallback();
            return;
        }
        try {
            Intent intent = new TrustedWebActivityIntentBuilder(Uri.parse(START_URL))
                    .build(session)
                    .getIntent();
            launched = true;
            handler.removeCallbacksAndMessages(null);
            startActivity(intent);
            finish();
        } catch (ActivityNotFoundException | NullPointerException e) {
            fallback();
        }
    }

    private void fallback() {
        if (launched) return;
        launched = true;
        handler.removeCallbacksAndMessages(null);
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(START_URL)));
        } catch (ActivityNotFoundException ignored) {
            /* nothing on this phone can open a web page; the app closes rather than hanging */
        }
        finish();
    }
}
