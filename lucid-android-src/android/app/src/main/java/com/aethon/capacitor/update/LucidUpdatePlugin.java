package com.aethon.capacitor.update;

import android.content.Intent;
import android.util.Log;

import com.aethon.lucid.update.SelfUpdater;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/**
 * The bridge that lets LUCID update itself on a phone.
 *
 * SelfUpdater has been in this tree with the whole capability in it - the feed read, the version
 * comparison, the sha256 and size check, the signature check against this app's own key, the install
 * intent and the settings intent for the install permission - and nothing called it. On 14 December the
 * web card was the only update path, and its two branches are the desktop bridge and a service worker
 * that can only swap cached page content, so on Android the app could refresh its web and never install
 * a new APK. Every fix then cost the person a manual reinstall on a phone with no computer.
 *
 * This is the missing caller. It speaks the same contract the desktop bridge speaks, so the card runs one
 * code path on both platforms:
 *
 *   state()    the current state, with no network
 *   check()    read the feed and compare, off the main thread
 *   download() download, verify, and hand the APK to the system installer
 *   openInstallPermission()  the settings screen, for a phone that has never allowed this app to install
 *
 * Every refusal is a state with a sentence in it, never a silent no-op, and the status vocabulary is the
 * card's own: idle, checking, available, downloading, ready, handed, current, error, unknown.
 *
 * The install itself is the system's: the APK goes to the package installer, the person taps Install, and
 * this process is killed when it lands. Nothing here replaces an installed app behind the person's back.
 */
@CapacitorPlugin(name = "LucidUpdate")
public class LucidUpdatePlugin extends Plugin {

    private JSObject state = idle();

    private static JSObject idle() {
        JSObject o = new JSObject();
        o.put("status", "idle");
        return o;
    }

    /** Set the state and push it to the page. One place, so the page and state() cannot disagree. */
    private JSObject set(JSObject s) {
        state = s;
        notifyListeners("state", s);
        return s;
    }

    private static JSObject failure(String status, String errorKind, String why, String current) {
        JSObject o = new JSObject();
        o.put("status", status);
        o.put("errorKind", errorKind);
        o.put("error", why);
        if (current != null && !current.isEmpty()) o.put("current", current);
        return o;
    }

    /** The installed version, or an empty string when this build never learned its own. */
    private String currentOrEmpty() {
        try {
            return SelfUpdater.ownVersion();
        } catch (SelfUpdater.Refused r) {
            return "";
        }
    }

    /** Logged once per state() call, which the page makes at startup. See tapOrigin(). */
    private boolean probeLogged = false;

    /**
     * Where the WebView starts on the screen, in device pixels, and what the page's own clicks land on.
     *
     * A page reports a control's centre in its own pixels, and the WebView does not start at the top of the
     * screen: a status bar or a cutout shifts it down. FERRY's gate missed a button by 2 pixels on a 48-pixel
     * origin and read as the app opening the wrong picker for two runs. The same shape is in this app's gate
     * (gate/device-gate.sh taps the rect the page reported, with no offset), so the origin is logged here for
     * the gate to add - the shape ALMAHDY already uses - and every click the page receives is logged too, so
     * a tap that lands on nothing and a handler that opens nothing stop looking like the same red row.
     */
    private void tapOrigin() {
        if (probeLogged) return;
        try {
            android.webkit.WebView w = getBridge() == null ? null : getBridge().getWebView();
            if (w == null) return;
            int[] loc = new int[2];
            w.getLocationOnScreen(loc);
            Log.i("LUCID", "probe=weborigin x=" + loc[0] + " y=" + loc[1]);
            // The page's own direction, logged beside the origin. A gate that taps a control by coordinate
            // has to know which way the layout runs: in Arabic the composer row mirrors and the send control
            // is the accent circle on the left of the field. Measured 2026-12-22, the LUCID gate looked for it
            // on the right at 412 and 360 CSS px, found 0% accent fill where the button no longer is, and
            // reported the send control missing - a correct measurement of the wrong point. Read from the page
            // rather than assumed from the locale, because the app is what decides.
            w.evaluateJavascript(
                "(function(){try{var d=document.documentElement;"
              + "var dir=d.getAttribute('dir')||getComputedStyle(d).direction||getComputedStyle(document.body).direction||'unstated';"
              + "var m='probe=webdir dir='+dir;console.log(m);"
              + "try{if(window.LucidAndroid&&window.LucidAndroid.probe)window.LucidAndroid.probe(m);}catch(e2){}}"
              + "catch(e){var m2='probe=webdir dir=unreadable';console.log(m2);"
              + "try{if(window.LucidAndroid&&window.LucidAndroid.probe)window.LucidAndroid.probe(m2);}catch(e3){}}})()", null);
            w.evaluateJavascript(
                "(function(){var m0;if(window.__lucidClickProbe){m0='probe=click-listener already-attached';"
              + "console.log(m0);try{if(window.LucidAndroid&&window.LucidAndroid.probe)window.LucidAndroid.probe(m0);}catch(e4){}return;}"
              + "window.__lucidClickProbe=1;"
              + "document.addEventListener('click',function(e){var t=e.target||{};"
              + "var m='probe=click tag='+(t.tagName||'?')+' id='+(t.id||'')+' cls='+(t.className||'')"
              + "+' text='+String((t.textContent||'').trim()).slice(0,24);console.log(m);"
              + "try{if(window.LucidAndroid&&window.LucidAndroid.probe)window.LucidAndroid.probe(m);}catch(e2){}},true);"
              + "var m1='probe=click-listener attached';console.log(m1);"
              + "try{if(window.LucidAndroid&&window.LucidAndroid.probe)window.LucidAndroid.probe(m1);}catch(e5){}})()", null);
            probeLogged = true;
        } catch (Throwable t) {
            Log.w("LUCID", "probe: the WebView origin could not be read: " + t);
        }
    }

    @PluginMethod
    public void state(PluginCall call) {
        tapOrigin();
        JSObject o = new JSObject();
        o.put("status", state.getString("status", "idle"));
        for (String k : new String[]{"version", "current", "target", "file", "errorKind", "error"}) {
            if (state.has(k)) o.put(k, state.getString(k));
        }
        o.put("current", currentOrEmpty());
        call.resolve(o);
    }

    /**
     * Read the feed and say whether there is a newer build. Off the main thread: this is a network read,
     * and a WebView waiting on it is a frozen screen.
     */
    @PluginMethod
    public void check(final PluginCall call) {
        set(failure("checking", null, null, currentOrEmpty()));
        new Thread(new Runnable() {
            @Override public void run() {
                JSObject o;
                if (!SelfUpdater.allowed()) {
                    o = failure("unknown", "unsupported",
                            "this build ships through a store, so the store owns its updates", currentOrEmpty());
                } else {
                    String own = currentOrEmpty();
                    if (own.isEmpty()) {
                        o = failure("unknown", "no-version",
                                "this build does not carry its own release version, so whether a newer one exists cannot be answered", "");
                    } else {
                        try {
                            SelfUpdater.Feed f = SelfUpdater.fetchFeed();
                            if (SelfUpdater.isNewer(f.version, own)) {
                                o = new JSObject();
                                o.put("status", "available");
                                o.put("version", f.version);
                                o.put("current", own);
                                o.put("target", f.url);
                                o.put("notes", f.notes == null ? "" : f.notes);
                            } else {
                                o = new JSObject();
                                o.put("status", "current");
                                o.put("current", own);
                                o.put("version", f.version);
                            }
                        } catch (SelfUpdater.Refused r) {
                            o = failure("unknown", "feed", r.getMessage(), own);
                        }
                    }
                }
                set(o);
                call.resolve(o);
            }
        }, "lucid-update-check").start();
    }

    /**
     * Download the feed's APK, verify it, and hand it to the installer. The download is the slow half and
     * runs off the main thread; the handover is on it, because starting an activity from a background
     * thread is how an install silently does nothing.
     */
    @PluginMethod
    public void download(final PluginCall call) {
        set(failure("downloading", null, null, currentOrEmpty()));
        new Thread(new Runnable() {
            @Override public void run() {
                if (!SelfUpdater.allowed()) {
                    call.resolve(set(failure("error", "unsupported",
                            "this build ships through a store, so the store owns its updates", currentOrEmpty())));
                    return;
                }
                final String own = currentOrEmpty();
                if (own.isEmpty()) {
                    call.resolve(set(failure("unknown", "no-version",
                            "this build does not carry its own release version, so whether a newer one exists cannot be answered", "")));
                    return;
                }
                final File apk;
                final SelfUpdater.Feed feed;
                try {
                    feed = SelfUpdater.fetchFeed();
                    if (!SelfUpdater.isNewer(feed.version, own)) {
                        JSObject o = new JSObject();
                        o.put("status", "current");
                        o.put("current", own);
                        o.put("version", feed.version);
                        call.resolve(set(o));
                        return;
                    }
                    apk = SelfUpdater.download(getContext(), feed);
                } catch (SelfUpdater.Missing r) {
                    /* The feed advertised a version whose APK is not there. Its own kind, so the card can
                       say something true instead of reporting a failed install for an update that was
                       never available. */
                    call.resolve(set(failure("error", "missing", r.getMessage(), own)));
                    return;
                } catch (SelfUpdater.Refused r) {
                    call.resolve(set(failure("error", "download", r.getMessage(), own)));
                    return;
                }
                JSObject ready = new JSObject();
                ready.put("status", "ready");
                ready.put("version", feed.version);
                ready.put("current", own);
                ready.put("file", apk.getAbsolutePath());
                set(ready);
                final PluginCall c = call;
                getActivity().runOnUiThread(new Runnable() {
                    @Override public void run() {
                        try {
                            SelfUpdater.install(getContext(), apk);
                            JSObject handed = new JSObject();
                            handed.put("status", "handed");
                            handed.put("version", feed.version);
                            handed.put("current", own);
                            handed.put("file", apk.getAbsolutePath());
                            c.resolve(set(handed));
                        } catch (SelfUpdater.Refused r) {
                            /* The one refusal a person can fix: Android has not allowed this app to
                               install packages. It gets its own kind, because the card's answer to it is
                               a sentence and a button to the settings screen, not "could not update". */
                            boolean permission = r.getMessage() != null && r.getMessage().contains("not allowed this app to install");
                            c.resolve(set(failure("error", permission ? "permission" : "install", r.getMessage(), own)));
                        }
                    }
                });
            }
        }, "lucid-update-download").start();
    }

    /** The settings screen where Android lets this app install packages. */
    @PluginMethod
    public void openInstallPermission(PluginCall call) {
        Intent i = SelfUpdater.installPermissionIntent(getContext());
        if (i == null) {
            call.reject("this Android version has no per-app install permission to grant");
            return;
        }
        getActivity().startActivity(i);
        JSObject o = new JSObject();
        o.put("opened", true);
        call.resolve(o);
    }

    /**
     * What the OS says about the permissions this app actually uses, asked at the moment the caller
     * asks. Not what we remember asking for: checkSelfPermission and canRequestPackageInstalls both
     * read the live grant, so a permissions screen built on this can show a state it did not invent.
     *
     * Only the two the app really has a use for: notifications, which the update notice and the
     * control service post, and install-unknown-apps, without which a self-update cannot be handed to
     * the system installer. The microphone is asked and read by the WebView's own getUserMedia path,
     * so it is not duplicated here.
     */
    @PluginMethod
    public void permState(PluginCall call) {
        JSObject o = new JSObject();
        o.put("notifications", grantState(android.Manifest.permission.POST_NOTIFICATIONS));
        /* canRequestPackageInstalls exists from API 26; below that installing from the app is simply
           allowed and there is no switch to read. */
        String install;
        try {
            install = (android.os.Build.VERSION.SDK_INT >= 26)
                ? (getContext().getPackageManager().canRequestPackageInstalls() ? "granted" : "denied")
                : "granted";
        } catch (Throwable t) {
            install = "unknown";
        }
        o.put("installUnknownApps", install);
        o.put("sdk", android.os.Build.VERSION.SDK_INT);
        call.resolve(o);
    }

    /**
     * Raise the system's notification sheet, from the place in the app that is about to need it.
     *
     * The launch-time ask existed because the receiver that posts the update notice cannot raise a
     * prompt from the background. That made the sheet arrive with no reason attached. This is the same
     * grant asked at a moment that has one: the person has just started an update.
     */
    @PluginMethod
    public void askNotifications(final PluginCall call) {
        try {
            if (android.os.Build.VERSION.SDK_INT < 33
                    || getContext().checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                       == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                JSObject o = new JSObject();
                o.put("notifications", "granted");
                call.resolve(o);
                return;
            }
            if (getActivity() == null) { call.reject("no activity to ask from"); return; }
            getActivity().requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, 0x4C57);
            JSObject o = new JSObject();
            o.put("asked", true);
            call.resolve(o);
        } catch (Throwable t) {
            call.reject("the notification permission could not be asked for: " + t);
        }
    }

    /** granted, denied, or not-asked-yet, read from the package manager rather than from a flag. */
    private String grantState(String permission) {
        try {
            int s = getContext().checkSelfPermission(permission);
            if (s == android.content.pm.PackageManager.PERMISSION_GRANTED) return "granted";
            /* A permission the manifest declares and the person has not answered is "prompt": it can
               still be asked for. A refusal after asking is "denied". Android exposes that difference
               through shouldShowRequestPermissionRationale only after a first refusal, so the honest
               mapping here is: not granted and no rationale recorded is prompt, otherwise denied. */
            if (getActivity() != null && getActivity().shouldShowRequestPermissionRationale(permission)) return "denied";
            return "prompt";
        } catch (Throwable t) {
            return "unknown";
        }
    }
}
