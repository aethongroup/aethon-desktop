package com.aethon.nur;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.content.FileProvider;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * نور: the packaged site as an app. The pages are inside the APK and are served from the app's own
 * https origin (WebViewAssetLoader), so it opens straight into them with no browser bar and works
 * offline; the back button walks the site's own history, and the app updates itself in place.
 *
 * Permissions are asked for only where a feature needs them. The microphone and the camera are not
 * declared: a getUserMedia request is denied in Chrome.onPermissionRequest, and the photo button
 * opens a camera app through ACTION_IMAGE_CAPTURE, which holds its own permission. The one runtime
 * permission is coarse location, asked at the moment the prayer screen needs it.
 *
 * Cold start: the window is put up and painted before the WebView is built, so
 * the app answers the launcher immediately and never shows an unresponsive
 * window while the page is still coming up.
 */
public class MainActivity extends Activity {

    static final String TAG = "NUR";
    // The one reciter whose recitations are inside the APK. The page asks the CDN for whichever
    // reciter the person picked, and the bundled files are named only by their six-digit verse id,
    // so a name test alone answered every reciter with this folder's verse (reported 2026-12-11:
    // the picker changed the label and the same voice played).
    // Which reciter the APK actually carries, read from the build's own stamp at startup. Empty when
    // the build did not record one, and then nothing is answered from the bundle: streaming a voice is
    // recoverable, playing the wrong voice while the person asked for another is not.
    volatile String bundledReciter = "";
    /**
     * aapt strips a ".gz" extension from an asset and stores the decompressed bytes under the
     * stem, so the package cannot carry the eight hadith packs under their real names. It carries
     * them as data/hd/x.json.gz.bin, which aapt leaves alone, name and gzip bytes together, and
     * this answers a request for the real name from that file. The mapping itself is GzBinRule:
     * one rule, no list to drift. A path the rule does not cover goes to the normal asset handler
     * untouched, so a file that is really on disk under its own name still wins.
     */
    private static final class GzBinHandler implements androidx.webkit.WebViewAssetLoader.PathHandler {
        private final android.content.res.AssetManager assets;
        private final androidx.webkit.WebViewAssetLoader.PathHandler inner;

        GzBinHandler(android.content.res.AssetManager assets,
                     androidx.webkit.WebViewAssetLoader.PathHandler inner) {
            this.assets = assets;
            this.inner = inner;
        }

        @Override
        public android.webkit.WebResourceResponse handle(String path) {
            String serve = GzBinRule.assetToServe(path, assetExists(path));
            if (serve != null) {
                try {
                    return new android.webkit.WebResourceResponse("application/gzip", null, assets.open(serve));
                } catch (java.io.IOException e) {
                    Log.w(TAG, "gzbin-miss " + path + " -> " + serve + " " + e.getMessage());
                }
            }
            return inner.handle(path);
        }

        /** Is this exact path in the package, as named? The rule only applies when it is not. */
        private boolean assetExists(String path) {
            try (java.io.InputStream probe = assets.open(path)) {
                return true;
            } catch (java.io.IOException e) {
                return false;
            }
        }
    }

    private androidx.webkit.WebViewAssetLoader assetLoader;
    /* The site is packaged in the APK and served from the app's own origin, not loaded from the
       network. A Capacitor-style https origin rather than file://, because the page registers a
       service worker at directory scope and plays its recitation from its own audio/ directory:
       both need a real origin, and both then work offline. */
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String SITE = ORIGIN + "/assets/www/index.html";

    private static final int REQ_PAGE_PERMISSIONS = 4001;
    private static final int REQ_FILE_CHOOSER = 4002;
    private static final int REQ_CAMERA = 4003;
    private static final int REQ_GEO = 4011;
    /** A location request the page made and Android's dialog has not answered yet. */
    private static final class GeoAsk {
        final String origin;
        final GeolocationPermissions.Callback callback;

        GeoAsk(String origin, GeolocationPermissions.Callback callback) {
            this.origin = origin;
            this.callback = callback;
        }
    }

    // A second request while the dialog is up used to replace the first, and the replaced one was never
    // answered: the page's geolocation call waited for ever. Every ask is kept and answered together.
    private final ArrayList<GeoAsk> pendingGeo = new ArrayList<>();

    /**
     * The store page's own background (its --bg). The window, the root view and
     * the WebView are all painted this colour, so the frame Android puts up
     * before the page paints is the same colour as the page: there is no
     * coloured screen, no flash and no logo in front of the store.
     */
    /* The surface behind the page is the launch surface's own colour, resolved from the same
       resource the cover's drawable uses (@color/splash_bg: #f4efe8 light, #0a0d0b night). It used
       to be this literal, which meant the cover was themed and the two surfaces behind it were not.
       Kept only as the fallback for the case where the resource cannot resolve. */
    static final String PAGE_BG_FALLBACK = "#f4efe8";
    private volatile String pageBgHex = PAGE_BG_FALLBACK;

    private FrameLayout root;
    private WebView web;
    private PermissionRequest pendingPageRequest;
    private ValueCallback<Uri[]> pendingFileCallback;
    private String[] pendingAndroidPermissions = new String[0];
    private boolean backProbePushed;
    private android.widget.EditText probeField;
    private Uri cameraOutputUri;
    private long createdMs;
    private boolean firstPaintLogged;
    // The WebView's own surface is black until the page draws its first frame,
    // and the window's cream background is behind it. So the page stays hidden
    // until it has content, and the system splash stays up until then: the
    // start is one cream screen and then the store, never a black flash.
    private volatile boolean pageCommitted;
    // A cream sheet over the WebView until the page has content. The WebView
    // stays visible (so it keeps compositing); the sheet is what the eye sees
    // instead of its black first surface.
    private View cover;

    /**
     * Gate hook: the page's own account of itself - what it painted, how many cards, which build, which
     * theme it chose against which theme the system reports - and the emulator proofs' way back from the
     * page's JavaScript. Without a bridge those lines are written into nothing. They are logged under this
     * app's own tag so a device log can be read without knowing a browser's tags.
     *
     * There is exactly one bridge under the name NurProbe. A second one used to be registered further down
     * in createWeb(), and the later registration replaces the earlier, so one of the two was always dead.
     * The gates read two spellings of the same line - gate.sh and the theme row look for "probe=audio ...",
     * page-probe.py looks for "probe home-painted ..." - so each report is written in both.
     */
    public class Probe {
        @JavascriptInterface
        public void report(String line) {
            Log.i(TAG, "probe=" + line);
            Log.i(TAG, "probe " + line);
            followPageTheme(line);
        }
    }

    /**
     * The page's colour, as it is painting it right now. The page owns its theme, and the person can
     * switch it inside the app at any time; the home-painted line above is sent once, at first paint, so a
     * later switch left the surface and the system bars on the old theme. SURFACE_WATCH (injected on every
     * page load) reports the computed background whenever the page changes it. The one method takes a CSS
     * colour string and nothing else: an unreadable value is ignored.
     */
    public class PageSurface {
        @JavascriptInterface
        public void report(String css) {
            String hex = parseCssColour(css);
            if (hex == null) {
                Log.i(TAG, "surface watch: not a colour this app uses: " + css);
                return;
            }
            followSurface(hex);
        }
    }

    /* The surface behind the WebView is the page's theme, not the phone's and not a colour fixed
       when the app was built. Two things make those differ: the person can store a choice that
       overrides the system, and the page's canvas is its own value. So the surface follows the
       colour the page reports it is actually painting, and nothing else: a dark page on a light
       phone then has a dark surface under it instead of a cream strip along the bottom.

       The page already sends this line (probe home-painted ... theme=dark bodyBg=rgb(10, 13, 11)),
       so there is one source and it is the page's own. Absent a bodyBg, the theme's field is used,
       and absent both, the surface stays as the configuration resolved it. */
    private void followPageTheme(String line) {
        if (line == null || !line.contains("home-painted")) return;
        String hex = null;
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("bodyBg=rgb\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\)")
                .matcher(line);
        if (m.find()) {
            try {
                hex = String.format("#%02X%02X%02X", Integer.parseInt(m.group(1)),
                        Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
            } catch (NumberFormatException tooLong) {
                Log.i(TAG, "the page named a surface colour this app cannot read: " + m.group());
                return;
            }
        } else if (line.contains(" theme=dark")) {
            hex = "#0a0d0b";
        } else if (line.contains(" theme=light")) {
            hex = "#f6f1e6";
        }
        followSurface(hex);
    }

    /**
     * Moves everything the app draws behind or around the page to the colour the page is painting: the
     * window, the WebView's own background, and - the part that was missing - the system bars' icons. The
     * bars are transparent and sit over this surface, and their icons were dark or light by the PHONE's
     * theme alone, so a dark page on a light phone (or the reverse) left the clock and battery dark on
     * dark, or light on cream.
     */
    private void followSurface(String hex) {
        if (hex == null || hex.equals(pageBgHex)) return;
        pageBgHex = hex;
        final String shown = hex;
        final int colour;
        try {
            colour = Color.parseColor(hex);
        } catch (Throwable t) {
            Log.i(TAG, "the page named a surface colour this app cannot read: " + hex);
            return;
        }
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (root != null) root.setBackgroundColor(colour);
                if (web != null) web.setBackgroundColor(colour);
                applyBarAppearance(colour);
                Log.i(TAG, "surface followed the page: " + shown);
            }
        });
    }

    private int surfaceColour() {
        try {
            return Color.parseColor(pageBgHex);
        } catch (Throwable t) {
            return Color.parseColor(PAGE_BG_FALLBACK);
        }
    }

    private Boolean lastBarsLight;

    /**
     * Status and navigation bar icons that can be read on the surface under them, and no system scrim
     * between the two. Light surface -> dark icons, dark surface -> light icons.
     *
     * Android 10 and later lay a translucent scrim behind a transparent navigation bar (and a status bar)
     * when it judges the contrast poor; the page's own colour runs under the bar here, so the scrim was a
     * grey strip across the bottom on three-button navigation. Before Android 8 the navigation bar's icons
     * cannot be made dark at all, so a light page gets a solid dark bar there instead of white icons on
     * cream.
     */
    private void applyBarAppearance(int surface) {
        try {
            boolean light = isLightSurface(surface);
            WindowInsetsControllerCompat c =
                    WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            c.setAppearanceLightStatusBars(light);
            c.setAppearanceLightNavigationBars(light);
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(
                    Build.VERSION.SDK_INT < Build.VERSION_CODES.O && light ? 0xFF000000 : Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                getWindow().setStatusBarContrastEnforced(false);
                getWindow().setNavigationBarContrastEnforced(false);
            }
            if (lastBarsLight == null || lastBarsLight != light) {
                lastBarsLight = light;
                Log.i(TAG, "bars follow the surface: " + (light ? "dark" : "light") + " icons on "
                        + String.format("#%06X", 0xFFFFFF & surface));
            }
        } catch (Throwable t) {
            Log.i(TAG, "bar appearance could not be set: " + t);
        }
    }

    /**
     * Whether dark icons read better than light ones on this colour: the one with the higher WCAG contrast
     * ratio wins (the crossover is a relative luminance of about 0.18, not the 0.5 that "is it light" would
     * suggest, which gave white icons on mid-tone surfaces).
     */
    static boolean isLightSurface(int argb) {
        double l = 0.2126 * linear((argb >> 16) & 0xFF) + 0.7152 * linear((argb >> 8) & 0xFF)
                + 0.0722 * linear(argb & 0xFF);
        return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05);
    }

    private static double linear(int c8) {
        double c = c8 / 255.0;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }

    /**
     * A CSS colour as the browser reports a computed value (rgb(r, g, b), rgba(r, g, b, a), or #rrggbb) to
     * "#RRGGBB", or null for anything else, a channel over 255, or a colour that is mostly transparent.
     */
    static String parseCssColour(String css) {
        if (css == null) return null;
        String s = css.trim();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(
                "^rgba?\\(\\s*(\\d{1,3})\\s*[, ]\\s*(\\d{1,3})\\s*[, ]\\s*(\\d{1,3})\\s*"
                + "(?:[,/]\\s*(\\d*\\.?\\d+%?)\\s*)?\\)$").matcher(s);
        if (m.find()) {
            int r = Integer.parseInt(m.group(1)), g = Integer.parseInt(m.group(2)),
                    b = Integer.parseInt(m.group(3));
            if (r > 255 || g > 255 || b > 255) return null;
            String a = m.group(4);
            if (a != null) {
                try {
                    double alpha = a.endsWith("%")
                            ? Double.parseDouble(a.substring(0, a.length() - 1)) / 100.0
                            : Double.parseDouble(a);
                    if (alpha < 0.5) return null;
                } catch (NumberFormatException e) {
                    return null;
                }
            }
            return String.format("#%02X%02X%02X", r, g, b);
        }
        if (s.matches("^#[0-9a-fA-F]{6}$")) return s.toUpperCase(java.util.Locale.ROOT);
        return null;
    }

    private static final String SURFACE_WATCH =
            "(function(){try{"
          + "if(window.__nurSurface||!window.NurSurface)return;window.__nurSurface=1;"
          + "var last='',timer=0;"
          + "function clear(c){return c&&c!=='transparent'&&!/^rgba\\(.*,\\s*0(\\.0+)?\\)$/.test(c);}"
          + "function pick(){var els=[document.body,document.documentElement];"
          + "for(var i=0;i<els.length;i++){if(!els[i])continue;var c=getComputedStyle(els[i]).backgroundColor;if(clear(c))return c;}"
          + "return '';}"
          + "function send(){timer=0;try{var c=pick();if(c&&c!==last){last=c;window.NurSurface.report(c);}}catch(e){}}"
          + "function soon(){if(!timer)timer=setTimeout(send,120);}"
          + "var mo=new MutationObserver(soon);"
          + "[document.documentElement,document.body].forEach(function(n){if(n)mo.observe(n,{attributes:true});});"
          + "try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',soon);}catch(e){}"
          + "document.addEventListener('visibilitychange',soon);"
          + "send();"
          + "}catch(e){}})()";

    private void watchSurface(WebView view) {
        view.evaluateJavascript(SURFACE_WATCH, null);
    }

    /**
     * Two things a page can ask a browser for and an Android WebView does not provide: navigator.share
     * and navigator.wakeLock. PLATFORM_SHIMS (injected on every page load) defines each ONLY when the
     * WebView has none of its own, and routes it here. Both are things the person does on purpose with
     * the app open: nothing here runs on its own, holds the device awake in the background, shows
     * anything in the shade, or asks for a permission.
     */
    public class PlatformBridge {
        /** Opens the system share sheet with the text (and link) the page handed over. */
        @JavascriptInterface
        public void share(String title, String text, String url) {
            final String subject = title == null ? "" : title.trim();
            String shared = shareBody(text, url);
            final String body = shared.isEmpty() ? subject : shared;
            if (body.isEmpty()) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain");
                        if (!subject.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, subject);
                        send.putExtra(Intent.EXTRA_TEXT, body);
                        startActivity(Intent.createChooser(send, null));
                        Log.i(TAG, "share sheet opened for " + body.length() + " characters");
                    } catch (Throwable t) {
                        Log.i(TAG, "share could not start: " + t);
                    }
                }
            });
        }

        /**
         * Shares files (a verse card as an image, a PDF) through the system share sheet. The page sends
         * [{name, type, data: base64}] and nothing else is trusted: the type must be on the short list in
         * allowedShareType (no SVG, no HTML, nothing a receiver could treat as active content), the name
         * is rebuilt by safeShareName, and the count and size are capped. The bytes are written under
         * cache/shared/ and handed out as content:// URIs through the FileProvider, readable once, by the
         * app the person picks. Runs off the UI thread; only the chooser is started on it.
         */
        @JavascriptInterface
        public void shareFiles(String title, String text, String url, String filesJson) {
            try {
                if (filesJson == null || filesJson.length() > 12000000) {
                    Log.i(TAG, "share of files refused: nothing sent, or more than the cap");
                    return;
                }
                org.json.JSONArray list = new org.json.JSONArray(filesJson);
                if (list.length() == 0 || list.length() > 10) {
                    Log.i(TAG, "share of files refused: " + list.length() + " files");
                    return;
                }
                File dir = new File(getCacheDir(), "shared");
                tidySharedFiles(dir);
                File batch = new File(dir, String.valueOf(System.currentTimeMillis()));
                if (!batch.mkdirs() && !batch.isDirectory()) {
                    throw new java.io.IOException("cannot create " + batch);
                }
                final ArrayList<Uri> uris = new ArrayList<>();
                String common = null;
                long total = 0;
                for (int i = 0; i < list.length(); i++) {
                    org.json.JSONObject o = list.getJSONObject(i);
                    String type = allowedShareType(o.optString("type", ""));
                    if (type == null) {
                        throw new IllegalArgumentException("type not allowed: " + o.optString("type", ""));
                    }
                    byte[] bytes = android.util.Base64.decode(o.optString("data", ""), android.util.Base64.DEFAULT);
                    total += bytes.length;
                    if (bytes.length == 0 || total > 8L * 1024 * 1024) {
                        throw new IllegalArgumentException("a file is empty, or the total is over 8 MB");
                    }
                    File f = new File(batch, safeShareName(o.optString("name", ""), type));
                    if (f.exists()) {
                        f = new File(batch, i + "-" + f.getName());
                    }
                    try (java.io.FileOutputStream out = new java.io.FileOutputStream(f)) {
                        out.write(bytes);
                    }
                    uris.add(FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f));
                    common = common == null ? type : (common.equals(type) ? common : "*/*");
                }
                final Intent send;
                if (uris.size() == 1) {
                    send = new Intent(Intent.ACTION_SEND);
                    send.putExtra(Intent.EXTRA_STREAM, uris.get(0));
                } else {
                    send = new Intent(Intent.ACTION_SEND_MULTIPLE);
                    send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
                }
                send.setType(common);
                String subject = title == null ? "" : title.trim();
                if (!subject.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, subject);
                String body = shareBody(text, url);
                if (!body.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, body);
                android.content.ClipData clip = android.content.ClipData.newRawUri("", uris.get(0));
                for (int i = 1; i < uris.size(); i++) {
                    clip.addItem(new android.content.ClipData.Item(uris.get(i)));
                }
                send.setClipData(clip);
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                final int count = uris.size();
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            startActivity(Intent.createChooser(send, null));
                            Log.i(TAG, "share sheet opened for " + count + " file(s)");
                        } catch (Throwable t) {
                            Log.i(TAG, "share of files could not start: " + t);
                        }
                    }
                });
            } catch (Throwable t) {
                Log.i(TAG, "share of files failed: " + t);
            }
        }

        /** The screen stays on while the page holds a wake lock, and only while this window is in front. */
        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) {
                        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                    Log.i(TAG, "screen " + (on ? "kept on" : "released") + " at the page's request");
                }
            });
        }
    }

    /**
     * The text a share carries: the page's text, then its link on a line of its own. A link to a page
     * inside the app (the app's own origin) is dropped, because it means nothing to the person it is sent
     * to, and one the text already contains is not repeated. Capped, since an intent extra travels through
     * a binder transaction of about a megabyte.
     */
    /** The MIME type of a file the share sheet may carry, or null. A short list on purpose. */
    static String allowedShareType(String type) {
        if (type == null) return null;
        String t = type.split(";")[0].trim().toLowerCase(java.util.Locale.ROOT);
        switch (t) {
            case "image/png": case "image/jpeg": case "image/webp": case "image/gif":
            case "application/pdf":
            case "audio/mpeg": case "audio/mp4": case "audio/ogg": case "audio/wav": case "audio/webm":
            case "text/plain":
                return t;
            default:
                return null;
        }
    }

    private static String extensionFor(String type) {
        switch (type) {
            case "image/png": return "png";
            case "image/jpeg": return "jpg";
            case "image/webp": return "webp";
            case "image/gif": return "gif";
            case "application/pdf": return "pdf";
            case "audio/mpeg": return "mp3";
            case "audio/mp4": return "m4a";
            case "audio/ogg": return "ogg";
            case "audio/wav": return "wav";
            case "audio/webm": return "webm";
            default: return "txt";
        }
    }

    /**
     * A file name that is safe to write and to show: no path (a name like ../../x keeps only x), letters and
     * digits of any script plus . _ - and space, no leading dots, at most 80 characters, and an extension
     * rebuilt from the file's allowed type, so a name that says .exe on an image is saved as .png.
     */
    static String safeShareName(String name, String type) {
        String n = name == null ? "" : name;
        int slash = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        if (slash >= 0) n = n.substring(slash + 1);
        n = n.replaceAll("[^\\p{L}\\p{N}._ -]", "_").trim();
        int dot = n.lastIndexOf('.');
        if (dot > 0) n = n.substring(0, dot);
        while (n.startsWith(".")) n = n.substring(1);
        if (n.length() > 80) n = n.substring(0, 80);
        n = n.trim();
        if (n.isEmpty()) n = "nur";
        return n + "." + extensionFor(type);
    }

    /** Shared files older than a day are removed: they are copies the person already sent. */
    private static void tidySharedFiles(File dir) {
        File[] batches = dir.listFiles();
        if (batches == null) return;
        long cutoff = System.currentTimeMillis() - 24L * 60 * 60 * 1000;
        for (File b : batches) {
            if (b.lastModified() >= cutoff) continue;
            File[] files = b.listFiles();
            if (files != null) {
                for (File f : files) f.delete();
            }
            b.delete();
        }
    }

    static String shareBody(String text, String url) {
        String t = text == null ? "" : text.trim();
        String u = url == null ? "" : url.trim();
        String inside = "https://" + ORIGIN_HOST;
        if (u.regionMatches(true, 0, inside, 0, inside.length())) u = "";
        String s = t.isEmpty() ? u : (u.isEmpty() || t.contains(u)) ? t : t + "\n" + u;
        return s.length() > 50000 ? s.substring(0, 50000) : s;
    }

    private static final String PLATFORM_SHIMS =
            "(function(){try{"
          + "var B=window.NurPlatform;if(!B||window.__nurShims)return;window.__nurShims=1;"
          + "var nav=window.navigator;"
          + "if(!nav.share){"
          + "var TYPES=/^(image\\/(png|jpeg|webp|gif)|application\\/pdf|audio\\/(mpeg|mp4|ogg|wav|webm)|text\\/plain)$/;"
          + "var typeOf=function(f){return String((f&&f.type)||'').split(';')[0].toLowerCase();};"
          + "var filesOk=function(fs){if(!fs||!fs.length)return true;if(fs.length>10)return false;var n=0;for(var i=0;i<fs.length;i++){if(!TYPES.test(typeOf(fs[i])))return false;n+=fs[i].size||0;}return n<=8*1024*1024;};"
          + "var hasData=function(d){return !!d&&!!(d.title||d.text||d.url||(d.files&&d.files.length));};"
          + "var readFile=function(f){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){var s=String(r.result);ok({name:String(f.name||'file'),type:typeOf(f),data:s.slice(s.indexOf(',')+1)});};r.onerror=function(){no(r.error||new Error('The file could not be read'));};r.readAsDataURL(f);});};"
          + "nav.canShare=function(d){return hasData(d)&&filesOk(d.files);};"
          + "nav.share=function(d){return new Promise(function(ok,no){"
          + "if(!hasData(d)){no(new TypeError('Invalid share data'));return;}"
          + "if(!filesOk(d.files)){no(new TypeError('These files cannot be shared here'));return;}"
          + "var T=String(d.title||''),X=String(d.text||''),U=String(d.url||'');"
          + "if(!d.files||!d.files.length){try{B.share(T,X,U);ok();}catch(e){no(e);}return;}"
          + "Promise.all(Array.prototype.map.call(d.files,readFile)).then(function(list){B.shareFiles(T,X,U,JSON.stringify(list));ok();},no);});};"
          + "}"
          + "if(!('wakeLock' in nav)){"
          + "var held=[];"
          + "var on=false;"
          + "var sync=function(){var want=held.length>0;if(want===on)return;on=want;try{B.keepScreenOn(want);}catch(e){}};"
          + "var drop=function(s){var i=held.indexOf(s);if(i<0)return false;held.splice(i,1);sync();return true;};"
          + "var fire=function(s){var ev={type:'release',target:s};try{if(typeof s.onrelease==='function')s.onrelease(ev);}catch(e){}s._l.slice().forEach(function(f){try{f(ev);}catch(e){}});};"
          + "var make=function(){var s={type:'screen',released:false,onrelease:null,_l:[],"
          + "addEventListener:function(t,f){if(t==='release')s._l.push(f);},"
          + "removeEventListener:function(t,f){var i=s._l.indexOf(f);if(i>=0)s._l.splice(i,1);},"
          + "release:function(){return new Promise(function(ok){if(drop(s)){s.released=true;fire(s);}ok();});}};return s;};"
          + "nav.wakeLock={request:function(t){return new Promise(function(ok,no){"
          + "if(t!=='screen'){no(new TypeError(\"The provided value '\"+t+\"' is not a valid enum value of type WakeLockType.\"));return;}"
          + "if(document.visibilityState==='hidden'){var e=new Error('Wake Lock is only available for visible documents');e.name='NotAllowedError';no(e);return;}"
          + "var s=make();held.push(s);sync();ok(s);});}};"
          + "document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden'){held.slice().forEach(function(s){if(drop(s)){s.released=true;fire(s);}});}});"
          + "}"
          + "}catch(e){}})()";

    private void installPlatformShims(WebView view) {
        view.evaluateJavascript(PLATFORM_SHIMS, null);
    }

    /**
     * The page's one call for the adhan. The page owns the prayer times and the sound; this owns
     * waking the device, which a page cannot do. See PrayerAdhan for the shape of the JSON.
     */
    /**
     * Android 13 and newer will not show a notification - including the adhan's - until the person
     * grants it, and only an Activity can ask. Asked once, the first time a schedule is actually armed,
     * so the question arrives when the adhan is being turned on rather than at first launch.
     */
    private boolean askedNotif = false;

    private void askNotificationPermissionOnce() {
        if (android.os.Build.VERSION.SDK_INT < 33 || askedNotif) {
            return;
        }
        if (checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            return;
        }
        askedNotif = true;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7301);
                } catch (Throwable t) {
                    Log.i(TAG, "notification permission could not be asked: " + t);
                }
            }
        });
    }

    public class Prayer {
        @JavascriptInterface
        public int setSchedule(String json) {
            int armed = PrayerAdhan.setSchedule(MainActivity.this, json);
            Log.i(TAG, "prayer bridge: " + armed + " times armed from the page");
            if (armed > 0) {
                askNotificationPermissionOnce();
            }
            return armed;
        }

        @JavascriptInterface
        public void arm() {
            PrayerAdhan.arm(MainActivity.this);
        }

        /** The switch went off: every armed prayer is dropped, and nothing of the adhan is left. */
        @JavascriptInterface
        public void cancel() {
            PrayerAdhan.cancelAll(MainActivity.this);
            Log.i(TAG, "prayer bridge: the adhan schedule was turned off");
        }

        /** True when Android will let an exact alarm through without asking the person again. */
        @JavascriptInterface
        public boolean exactAllowed() {
            return PrayerAdhan.exactAllowed(MainActivity.this);
        }
    }

    /**
     * The page's playback session. The page owns the audio; this owns the right to keep playing
     * when the screen locks, which a page cannot ask for. The three calls are the whole contract:
     * the page says when sound starts, when the verse or the story changes, and when it stops -
     * including when the sleep timer stops it. Absent the page (a WebView that failed to load),
     * nothing here runs and nothing of ours sits in the background.
     */
    public class Playback {
        @JavascriptInterface
        public void start(String title, String artist) {
            PlaybackService.start(MainActivity.this, title, artist);
        }

        @JavascriptInterface
        public void update(String title, String artist) {
            PlaybackService.update(MainActivity.this, title, artist);
        }

        @JavascriptInterface
        public void stop() {
            PlaybackService.stop(MainActivity.this);
        }
    }

    /**
     * The notification's transport buttons, carried back to the page that is actually playing.
     * Called from the service, so it hops to the UI thread and does nothing if the page is gone.
     */
    void pageTransport(final String cmd) {
        if (web == null || cmd == null) {
            return;
        }
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web == null) {
                    return;
                }
                try {
                    web.evaluateJavascript("(function(){try{if(window.NurPlaybackRemote)"
                            + "window.NurPlaybackRemote('" + cmd + "')}catch(e){}})()", null);
                    Log.i(TAG, "transport sent to the page: " + cmd);
                } catch (Throwable t) {
                    Log.i(TAG, "transport could not reach the page: " + t);
                }
            }
        });
    }

    /* What this package is, read out of the bundle it carries. The page cannot answer this: its own
       BUILD global is undefined in every build, online or packaged, so asking the page returns
       "build=none" whether the bundle is current or three deployments old - which is exactly what a
       cold start in the APK reported on 9 Dec. assets/www/build-stamp.json is written at build time
       from the page the deployment served, and the gate holds it to the manifest that build pinned.
       Read once at startup, so the app can always say which build is running. */
    private String bundleStamp = "none";
    private String bundleDeployment = "none";

    private void readBundleStamp() {
        try (java.io.InputStream in = getAssets().open("www/build-stamp.json")) {
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            org.json.JSONObject o = new org.json.JSONObject(bo.toString("UTF-8"));
            bundleStamp = o.optString("stamp", "none");
            bundleDeployment = o.optString("deployment", "none");
            bundledReciter = o.optString("bundled_reciter", "");
            Log.i(TAG, "apk build stamp=" + bundleStamp + " deployment=" + bundleDeployment
                    + " bundled_reciter=" + bundledReciter
                    + " apk=" + o.optString("apk_version", "none")
                    + " code=" + o.optString("version_code", "none")
                    + " bundle_build=" + o.optString("build", "none")
                    + " files=" + o.optInt("files", -1));
        } catch (Exception e) {
            bundleStamp = "missing";
            Log.i(TAG, "apk build stamp=missing (" + e.getClass().getSimpleName() + ")");
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createdMs = SystemClock.uptimeMillis();
        Log.i(TAG, "oncreate start, cold=" + (savedInstanceState == null));

        // The page is the instrument for the rows that ask it what it is showing - which language its
        // chrome is in, where the recitation is being served from - and the devtools channel those rows
        // read exists only when the app asks for it.
        //
        // BuildConfig.DEBUG is part of the condition on purpose. An intent extra is set by whoever
        // launches the activity, so an extra alone is a switch the attacker's side of the fence
        // controls: any app on the device could start Nur with webdebug=true and hold the WebView's
        // devtools socket open, which is read the page's contents and run script in it. A release
        // build therefore never opens the channel, whatever it is launched with.
        if (BuildConfig.DEBUG && getIntent() != null && getIntent().getBooleanExtra("webdebug", false)) {
            try {
                android.webkit.WebView.setWebContentsDebuggingEnabled(true);
                Log.i(TAG, "webview devtools channel open, asked for by the launching intent");
            } catch (Throwable ignored) { }
        }

        // Edge to edge for real: the window is laid out over the system bars,
        // and the store's own background runs under the status bar, the
        // gesture bar and a notch.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        // Android 12's splash is the one screen before the app; it is held
        // until the page has actually drawn, so it cannot hand over to a black
        // window. On an older phone there is no system splash to hold, and the
        // sheet over the WebView does the same job.
        holdSplashUntilPageDraws();

        // The starting window is the theme's windowBackground, which is a
        // static layer-list (@drawable/launch_background): the system
        // builds it in its own process, where an app's <drawable class> cannot
        // be inflated. The cover this activity holds over the WebView until the
        // page draws is the same layer-list, so both Android surfaces carry the
        // same 83 dp of ink and nothing pops at the hand-over.

        try {
            pageBgHex = String.format("#%06X", 0xFFFFFF & androidx.core.content.ContextCompat.getColor(this, R.color.splash_bg));
        } catch (Throwable t) {
            pageBgHex = PAGE_BG_FALLBACK;
            Log.i(TAG, "splash_bg could not be resolved, using " + PAGE_BG_FALLBACK + ": " + t);
        }
        Log.i(TAG, "surface colour for this configuration: " + pageBgHex);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor(pageBgHex));
        setContentView(root);
        goFullScreen();

        // What is on screen, and when: the gate reads these two numbers to
        // report the cold-start gap in milliseconds.
        root.getViewTreeObserver().addOnPreDrawListener(
                new android.view.ViewTreeObserver.OnPreDrawListener() {
                    @Override
                    public boolean onPreDraw() {
                        root.getViewTreeObserver().removeOnPreDrawListener(this);
                        Log.i(TAG, "firstframe ms=" + (SystemClock.uptimeMillis() - createdMs)
                                + " bg=" + pageBgHex);
                        return true;
                    }
                });

        // The bars are shown, transparent, over a window that is laid out edge to edge. The page is kept
        // clear of them, of a cutout, and of the keyboard: the keyboard takes the bottom of the screen, so
        // the page is lifted above it instead of being covered.
        ViewCompat.setOnApplyWindowInsetsListener(root, new androidx.core.view.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsetsCompat onApplyWindowInsets(View v, WindowInsetsCompat insets) {
                boolean status = insets.isVisible(WindowInsetsCompat.Type.statusBars());
                boolean nav = insets.isVisible(WindowInsetsCompat.Type.navigationBars());
                int ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
                int navBottom = insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
                // The gesture handle is drawn over the page even while the bars
                // are hidden, so its strip has to be reserved too: otherwise the
                // page's own bottom row sits under it and reads as clipped.
                int gestureBottom = insets.getInsets(WindowInsetsCompat.Type.systemGestures()).bottom;
                int statusTop = insets.getInsets(WindowInsetsCompat.Type.statusBars()).top;
                int cutoutTop = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).top;
                int cutoutLeft = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).left;
                int cutoutRight = insets.getInsets(WindowInsetsCompat.Type.displayCutout()).right;
                int bottom = Math.max(ime, Math.max(navBottom, gestureBottom));
                // The status bar is what actually covers the page, and the cutout is only sometimes
                // taller than it: this window shows the bars, so the top had to be the larger of the
                // two. It used to pad by the cutout alone, which is 0 on a phone without a notch, so
                // the page's own top row sat under a visible status bar on every such phone.
                int top = Math.max(statusTop, cutoutTop);
                Log.i(TAG, "insets status=" + status + " nav=" + nav
                        + " ime=" + ime + " navBottom=" + navBottom + " gesture=" + gestureBottom
                        + " cutoutTop=" + cutoutTop + " cutoutLeft=" + cutoutLeft
                        + " cutoutRight=" + cutoutRight + " statusTop=" + statusTop
                        + " padTop=" + top + " padBottom=" + bottom);
                // The page is kept out of the bars and the cutout by giving the WebView a viewport
                // that begins below them - margins on the WebView, not padding on this container.
                // Padding was the old way and it does not move a WebView's content: on run
                // 48889927790 the shell reported padTop=126 under the cutout and the page laid out
                // from 63, the status-bar height, because the WebView painted its page over the
                // padding. FERRY found the same mechanism in its own footer. The numbers are kept
                // on the fields so the WebView, which is created after the first frame, gets them
                // too; nothing in the page has to compute an inset of its own.
                insetTop = top;
                insetBottom = bottom;
                // A bar can sit on a side too: the navigation bar does in landscape and in a split window
                // on a tablet or a foldable, and the page has to clear it there the way it clears a cutout.
                // (The log line above keeps naming the cutout alone, as the gate reads it.)
                insetLeft = Math.max(cutoutLeft, insets.getInsets(WindowInsetsCompat.Type.systemBars()).left);
                insetRight = Math.max(cutoutRight, insets.getInsets(WindowInsetsCompat.Type.systemBars()).right);
                applyWebInsets();
                // Nothing here hides the bars: they stay shown (see goFullScreen), so there is no swipe to
                // bring them back and nothing to re-hide.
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

    private int insetTop = 0, insetBottom = 0, insetLeft = 0, insetRight = 0;

    static final String ORIGIN_HOST = "appassets.androidplatform.net";

    /**
     * True when this navigation was taken away from the WebView: handed to another app, or dropped. A
     * page on the app's own origin, and the blob:/data:/about: addresses the site makes for itself, load
     * here as before.
     */
    private boolean keepOutsideLinksOutside(Uri u) {
        if (u == null) return false;
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(java.util.Locale.ROOT);
        if ("https".equals(scheme) && ORIGIN_HOST.equalsIgnoreCase(u.getHost())) return false;
        if ("blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)
                || "javascript".equals(scheme)) return false;
        boolean handOff = "http".equals(scheme) || "https".equals(scheme) || "mailto".equals(scheme)
                || "tel".equals(scheme) || "sms".equals(scheme);
        if (!handOff) {
            Log.i(TAG, "navigation dropped: " + scheme + ": is not something this app opens");
            return true;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
            Log.i(TAG, "navigation left the app: " + u);
        } catch (Throwable t) {
            Log.i(TAG, "navigation to " + u + " had no app to open it: " + t);
        }
        return true;
    }

    /** Throws a WebView away for good: detached first, which destroy() requires, then destroyed. */
    private void discardWeb(WebView w) {
        if (w == null) return;
        try {
            w.stopLoading();
        } catch (Throwable ignored) {
        }
        try {
            if (root != null) root.removeView(w);
        } catch (Throwable ignored) {
        }
        try {
            w.destroy();
        } catch (Throwable ignored) {
        }
    }

    /** The renderer died: nothing in the old WebView can be used again. Build a new one on the next turn. */
    private void rebuildWeb() {
        final WebView dead = web;
        web = null;
        pageCommitted = false;
        // A wake lock the dead page held died with it; its flag must not keep the screen on for ever.
        getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // The sound lived in the dead page. A service still holding the CPU and a notification for it
        // would be carrying nothing.
        if (PlaybackService.isRunning()) {
            PlaybackService.stop(this);
        }
        discardWeb(dead);
        if (cover != null && root != null) {
            try {
                root.removeView(cover);
            } catch (Throwable ignored) {
            }
            cover = null;
        }
        if (root == null) return;
        root.post(new Runnable() {
            @Override
            public void run() {
                if (web == null && !isFinishing() && !isDestroyed()) {
                    createWeb();
                }
            }
        });
    }

    private boolean resumed;
    private long lastExitAsk;

    /**
     * The service calls this when playback has ended. The page was left running behind the screen only
     * so the sound could carry on; if the app is still behind, let it sleep now (onPause() could not,
     * because the sound was playing then).
     */
    void playbackEnded() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!resumed && web != null) {
                        web.onPause();
                        Log.i(TAG, "lifecycle web paused: playback ended behind the screen");
                    }
                } catch (Throwable ignored) {
                }
            }
        });
    }

    /** Puts the bars' space on the WebView itself, where a page cannot paint over it. */
    private void applyWebInsets() {
        if (web == null) return;
        android.view.ViewGroup.LayoutParams lp = web.getLayoutParams();
        if (!(lp instanceof android.widget.FrameLayout.LayoutParams)) return;
        android.widget.FrameLayout.LayoutParams f = (android.widget.FrameLayout.LayoutParams) lp;
        if (f.topMargin == insetTop && f.bottomMargin == insetBottom
                && f.leftMargin == insetLeft && f.rightMargin == insetRight) return;
        f.setMargins(insetLeft, insetTop, insetRight, insetBottom);
        web.setLayoutParams(f);
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWeb() {
        Log.i(TAG, "first frame painted, creating the WebView");
        web = new WebView(this);

        /* THE PAGE'S OWN NODES, ASKED FOR. A WebView exposes its page to the accessibility tree only when it is
           asked to; on the default the dump of this app carries one WebView node and no text at all (measured
           2026-12-23 on CORTEX, run 51389705804: six nodes, every one of them shell), so uiautomator cannot find
           a control on the glass and a screen reader has the same empty page. This is the one setting behind both,
           and it is the app's, not the gate's. */
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        web.setBackgroundColor(Color.parseColor(pageBgHex));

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
        // The site is served from the https origin above, never from file://, so nothing here needs the
        // WebView to read the phone's files by path. (content:// stays on: the file chooser's results.)
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        try {
            s.setSaveFormData(false);   // deprecated, and still what stops Android 7 and earlier keeping form entries
        } catch (Throwable ignored) {
        }
        // The page owns its theme. On Android 10-12 a WebView in a dark activity theme can darken a page it
        // judges to have no dark support of its own, on top of the dark the page already paints; off, the
        // colours on screen are the colours designed. (Android 13+ has no such default.)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && Build.VERSION.SDK_INT < 33) {
            try {
                s.setForceDark(WebSettings.FORCE_DARK_OFF);
            } catch (Throwable ignored) {
            }
        }
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " Nur/" + BuildConfig.VERSION_NAME);

        assetLoader = new androidx.webkit.WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new GzBinHandler(getAssets(),
                        new androidx.webkit.WebViewAssetLoader.AssetsPathHandler(this)))
                .build();
        readBundleStamp();
        // Nur has no sign-in and nothing to fill in. Without this, an autofill service is shown what the person
        // types into the page (a search, a note), and may draw its own suggestion list over the keyboard.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            web.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        }
        web.addJavascriptInterface(new Probe(), "NurProbe");
        web.addJavascriptInterface(new PageSurface(), "NurSurface");
        web.addJavascriptInterface(new PlatformBridge(), "NurPlatform");
        web.addJavascriptInterface(new Prayer(), "NurPrayer");
        web.addJavascriptInterface(new Playback(), "NurPlayback");
        // The service sends the notification's buttons back through this, and reads it to decide
        // whether the page may be paused when the app goes to the background.
        PlaybackService.host = this;
        web.setWebChromeClient(new Chrome());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(
                    WebView view, android.webkit.WebResourceRequest request) {
                android.net.Uri u = request.getUrl();
                // The default reciter's recitations ship in the APK, and the page asks for them by
                // absolute URL on the recitation CDN. Answer from the bundle when the file is
                // there, and let the request through to the network when it is not: that is the
                // fallback for every other reciter, and it is what makes the app play on a phone
                // with no signal instead of showing a silent screen.
                String host = u.getHost();
                if ("everyayah.com".equals(host) || "www.everyayah.com".equals(host)) {
                    String path = u.getPath();
                    // Only the reciter the bundle actually carries is answered from it. The folder
                    // in the request is the one thing that tells two reciters apart, because the
                    // file name is the same verse id under every folder. Any other folder goes to
                    // the network, which is what the page already says for a streamed voice.
                    String reciter = bundledReciter;
                    boolean isBundledReciter = path != null && !reciter.isEmpty()
                            && path.startsWith("/" + reciter + "/");
                    int slash = path == null ? -1 : path.lastIndexOf('/');
                    if (isBundledReciter && slash >= 0 && slash < path.length() - 1) {
                        String name = path.substring(slash + 1);
                        if (name.matches("[0-9]{6}\\.mp3")) {
                            try {
                                java.io.InputStream in = getAssets().open("www/audio/" + name);
                                Log.i(TAG, "audio from bundle: " + name);
                                return new android.webkit.WebResourceResponse("audio/mpeg", null, in);
                            } catch (java.io.IOException notBundled) {
                                Log.i(TAG, "audio from network: " + name);
                            }
                        }
                    }
                }
                // Everything the page asks for - html, scripts, the audio files - is answered from
                // assets/www, so the app never depends on the network for its own content.
                return assetLoader.shouldInterceptRequest(u);
            }

            /* The bridges this WebView carries (NurProbe, NurPrayer, NurPlayback) are visible to whatever page
               is loaded in it. The site is the only page that should ever be here, so a link that leaves the
               app's own origin goes to the person's browser (or mail or phone app) instead of replacing the
               site in this window, bridges and all. Only the main frame is judged; frames inside the site are
               the site's own business. */
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                if (request == null || !request.isForMainFrame()) return false;
                return keepOutsideLinksOutside(request.getUrl());
            }

            /* The renderer is a separate process and Android takes it back whenever memory is short, most
               often while the app is behind another one. Left unhandled, the host process is killed with it
               (the default since Android 8), and with the process goes the playback that was carrying on
               behind the screen. So the dead view is thrown away and a fresh one is pointed at the site. */
            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                Log.i(TAG, "renderer gone: crashed=" + (detail != null && detail.didCrash())
                        + ", rebuilding the WebView");
                if (view == web) {
                    rebuildWeb();
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                Log.i(TAG, "loaded=" + url + " innerWidth=" + view.getWidth());
                // Where the page starts on the SCREEN, not only where it starts in the window: a rect the page
                // reports is measured from its own top-left, and a status bar, a docked bar or a cutout puts
                // that below the screen's top. FERRY's gate missed a control by 2 device pixels on 14 December
                // for exactly this. Only the app can see this, so the app says it and the gates add it - and
                // they refuse to tap at all when the line is absent.
                view.post(new Runnable() {
                    @Override
                    public void run() {
                        int[] loc = new int[2];
                        view.getLocationOnScreen(loc);
                        Log.i(TAG, "probe=weborigin x=" + loc[0] + " y=" + loc[1]);
                    }
                });
                // Which page is this frame actually running, asked of the page
                // itself: its own BUILD string, the shell the app saved on an
                // earlier load, and whether a service worker answered this
                // navigation. Without this a cached page and a live page look
                // the same from the outside.
                view.evaluateJavascript(
                        "(function(){try{return 'build='+(typeof BUILD!=='undefined'?BUILD:'none')"
                      + "+' saved='+(localStorage.getItem('mh_shell')||'none')"
                      + "+' sw='+(navigator.serviceWorker&&navigator.serviceWorker.controller"
                      + "?navigator.serviceWorker.controller.scriptURL:'none')}catch(e){return 'build=err '+e}})()",
                        value -> Log.i(TAG, "page build " + value));
                runGateProbe();
                runBackProbe(url);
                watchSurface(view);
                installPlatformShims(view);
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                if (!firstPaintLogged) {
                    firstPaintLogged = true;
                    Log.i(TAG, "pagepaint ms=" + (SystemClock.uptimeMillis() - createdMs)
                            + " url=" + url);
                }
                pageCommitted = true;
                revealPage();
                Log.i(TAG, "page shown ms=" + (SystemClock.uptimeMillis() - createdMs));
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                Log.i(TAG, "history=" + url + " canBack=" + view.canGoBack());
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        applyWebInsets();

        // NurProbe is registered once, above; see Probe.
        // The sheet that holds the screen until the page has drawn is the
        // launch surface itself, not a flat fill: the mark stays where it was
        // instead of disappearing for the length of the page load.
        cover = new View(this);
        // The cover is the same layer-list as the starting window: the mark at
        // 83 dp of ink on the fill. Both Android surfaces carry that same 83 dp,
        // because the platform's own splash icon comes to 83 dp on every phone
        // and a cover that followed the short side would pop at the hand-over.
        cover.setBackgroundResource(R.drawable.launch_background);
        root.addView(cover, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(SITE);
        /* The gate's console probe: `am start ... --ez aethon_console_probe true` makes the wrapper
           call console.log inside the page's own JS context. A page that prints nothing on its own
           cannot tell a wrapper that forwards console from one that swallows it - both leave an
           empty log. Inert unless the extra is set. */
        if (getIntent() != null && getIntent().getBooleanExtra("aethon_console_probe", false)) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    web.evaluateJavascript("console.log('console-gate probe: this line came from the page')", null);
                }
            }, 3000);
        }

        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (!pageCommitted) {
                    Log.i(TAG, "page shown without a commit signal, after 2.5 s");
                    pageCommitted = true;
                    revealPage();
                }
            }
        }, 2500);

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
         * The prayer screen asks the device for a coarse fix only when the device's timezone does not
         * name a city, and only when the person has that screen open. The page decides when to ask;
         * this answers the page's request with Android's own permission dialog, coarse only.
         */
        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            if (androidx.core.content.ContextCompat.checkSelfPermission(MainActivity.this,
                    Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                callback.invoke(origin, true, false);
                return;
            }
            pendingGeo.add(new GeoAsk(origin, callback));
            if (pendingGeo.size() > 1) {
                Log.i(TAG, "a second location request arrived while Android's dialog is up; it is answered with the first");
                return;
            }
            Log.i(TAG, "page asked for the device location; asking Android for coarse location");
            requestPermissions(new String[] { Manifest.permission.ACCESS_COARSE_LOCATION }, REQ_GEO);
        }

        /** The page withdrew its request (it navigated away, or gave up): nothing is left to answer. */
        @Override
        public void onGeolocationPermissionsHidePrompt() {
            pendingGeo.clear();
        }

        /**
         * A page asked for the microphone or the camera. This app declares neither permission, so
         * there is nothing to grant and nothing to ask for: it denies and logs why.
         */
        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            // Nothing in this app asks the page for a microphone or a camera. That is measured, not
            // assumed: the gate's permission row reads the page inside the APK for a file input, a
            // capture= attribute and a getUserMedia call, and reads the session for this handler ever
            // firing. On 10 Dec all four were zero, so the CAMERA and RECORD_AUDIO declarations that
            // 26830f09 removed were gating no feature that exists. So the app declares neither
            // permission, and there is nothing it could grant here. It says so and denies, instead of
            // starting a request Android answers with a refusal nobody sees. If a page ever needs one,
            // the permission is declared then and asked for at the moment that feature is opened,
            // never at launch.
            Log.i(TAG, "page asked for " + java.util.Arrays.toString(request.getResources())
                    + ", and this app declares no microphone or camera permission, so it is denied");
            request.deny();
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (pendingFileCallback != null) {
                pendingFileCallback.onReceiveValue(null);
            }
            pendingFileCallback = callback;
            boolean capture = false;
            try {
                capture = params.isCaptureEnabled();
            } catch (Throwable ignored) {
            }
            Log.i(TAG, "filechooser capture=" + capture
                    + " accept=" + java.util.Arrays.toString(params.getAcceptTypes())
                    + " mode=" + params.getMode());
            if (capture) {
                // A capture input (capture=environment) is the camera button.
                //
                // The app's own CAMERA permission is NOT needed for this. The
                // intent goes to a camera app, and that app holds its own
                // permission; the only thing this app's CAMERA permission buys
                // is the page's own getUserMedia, which asks through
                // onPermissionRequest. Requiring it here is what turned the
                // camera button into the gallery: when the permission was not
                // held the capture fell through to the file picker, and a file
                // picker shows the photos.
                launchCamera(params);
                return true;
            }
            launchPicker(params);
            return true;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            // Source and line, like PRISM and ORION: a message with no file is
            // half a stack, and the page is the thing being debugged.
            Log.i(TAG, "console " + m.message()
                    + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
            return true;
        }
    }

    /** The files button: the system picker, exactly as before. */
    private void launchPicker(WebChromeClient.FileChooserParams params) {
        try {
            Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            pick.setType("*/*");
            pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                    params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
            String[] accept = params.getAcceptTypes();
            if (accept != null && accept.length > 0 && accept[0] != null && !accept[0].isEmpty()) {
                pick.putExtra(Intent.EXTRA_MIME_TYPES, accept);
            }
            startActivityForResult(Intent.createChooser(pick, "اختيار ملف"), REQ_FILE_CHOOSER);
        } catch (Throwable e) {
            Log.i(TAG, "file chooser failed: " + e);
            ValueCallback<Uri[]> cb = pendingFileCallback;
            pendingFileCallback = null;
            if (cb != null) {
                cb.onReceiveValue(null);
            }
        }
    }

    /**
     * The camera button: a real camera app, writing into the app's own cache
     * through the FileProvider declared in the manifest, and its result handed
     * back to the page through the same file-chooser callback.
     */
    private void launchCamera(WebChromeClient.FileChooserParams params) {
        Intent capture = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        Uri out;
        try {
            File dir = new File(getCacheDir(), "camera");
            if (!dir.exists() && !dir.mkdirs()) {
                throw new java.io.IOException("cannot create " + dir);
            }
            // The page has had yesterday's photos for a day by now; every one kept is storage the person
            // cannot see or free from outside the app.
            File[] old = dir.listFiles();
            if (old != null) {
                long cutoff = System.currentTimeMillis() - 24L * 60 * 60 * 1000;
                for (File f : old) {
                    if (f.isFile() && f.lastModified() < cutoff && f.delete()) {
                        Log.i(TAG, "camera=removed an old photo " + f.getName());
                    }
                }
            }
            File photo = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
            out = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", photo);
        } catch (Throwable t) {
            Log.i(TAG, "camera=no output uri: " + t);
            launchPicker(params);
            return;
        }
        capture.putExtra(MediaStore.EXTRA_OUTPUT, out);
        capture.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        // Name every app that can take the capture, before starting it. A log
        // from a phone then says whether a camera app was there at all and
        // which one answered - "it opened the photos" is a different bug from
        // "there is no camera app", and the log is the only thing that tells
        // them apart on a phone we cannot see.
        java.util.List<android.content.pm.ResolveInfo> handlers =
                getPackageManager().queryIntentActivities(capture, 0);
        StringBuilder names = new StringBuilder();
        for (android.content.pm.ResolveInfo ri : handlers) {
            if (names.length() > 0) {
                names.append(',');
            }
            names.append(ri.activityInfo.packageName).append('/').append(ri.activityInfo.name);
        }
        Log.i(TAG, "camera=handlers " + handlers.size() + " [" + names + "]");
        if (handlers.isEmpty()) {
            // Nothing on this phone can take a picture. The picker is the
            // honest fallback then, and the log says why.
            Log.i(TAG, "camera=none installed, showing the picker");
            launchPicker(params);
            return;
        }
        cameraOutputUri = out;
        Log.i(TAG, "camera=launch authority=" + out.getAuthority() + " uri=" + out);
        try {
            startActivityForResult(capture, REQ_CAMERA);
        } catch (Throwable t) {
            Log.i(TAG, "camera=launch failed: " + t);
            cameraOutputUri = null;
            launchPicker(params);
        }
    }

    /**
     * True only when Android has refused this permission for good: it was asked
     * before and the person chose "don't ask again", so a new request returns
     * denied without showing anything. That, and only that, is when a plain
     * line pointing at App info is the honest answer.
     */
    private boolean isPermanentlyDenied(String perm) {
        SharedPreferences sp = getSharedPreferences("nur", MODE_PRIVATE);
        if (!sp.getBoolean("denied_" + perm, false)) {
            return false;
        }
        return !shouldShowRequestPermissionRationale(perm);
    }

    /** The settings entry: a refused permission can be turned back on. */
    private void offerAppSettings() {
        new android.app.AlertDialog.Builder(this)
                .setTitle("الإذن مرفوض")
                .setMessage("الإذن ده مرفوض. افتح إعدادات التطبيق وفعّله، وبعدها ارجع جرّب تاني.")
                .setPositiveButton("افتح الإعدادات", new android.content.DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(android.content.DialogInterface d, int w) {
                        try {
                            startActivity(new Intent(
                                    android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (Throwable t) {
                            Log.i(TAG, "settings=open failed " + t);
                        }
                    }
                })
                .setNegativeButton("إلغاء", null)
                .show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        goFullScreen();
        if (requestCode == REQ_GEO) {
            boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            Log.i(TAG, "android permission ACCESS_COARSE_LOCATION granted=" + ok);
            for (GeoAsk ask : pendingGeo) {
                ask.callback.invoke(ask.origin, ok, false);
            }
            pendingGeo.clear();
            return;
        }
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
            boolean androidCanAskAgain = false;
            for (String perm : permissions) {
                if (shouldShowRequestPermissionRationale(perm)) {
                    androidCanAskAgain = true;
                }
            }
            Log.i(TAG, "page permission denied by the person, Android can ask again="
                    + androidCanAskAgain);
            page.deny();
            if (!androidCanAskAgain) {
                // "Don't ask again": no dialog will come next time, so this is
                // the one case where the App-info line is right.
                offerAppSettings();
            }
        } else {
            Log.i(TAG, "page permission granted after the dialog: " + granted);
            page.grant(granted.toArray(new String[0]));
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_CAMERA) {
            ValueCallback<Uri[]> callback = pendingFileCallback;
            pendingFileCallback = null;
            Uri out = cameraOutputUri;
            cameraOutputUri = null;
            if (callback == null) {
                Log.i(TAG, "camera=result with no page waiting");
                return;
            }
            if (resultCode == RESULT_OK && out != null) {
                Log.i(TAG, "camera=result ok uri=" + out);
                try {
                    bringPageBack("camera result");
                    Log.i(TAG, "camera=result timers resumed");
                } catch (Throwable ignored) {
                }
                callback.onReceiveValue(new Uri[]{out});
            } else {
                Log.i(TAG, "camera=result cancelled (" + resultCode + ")");
                callback.onReceiveValue(null);
            }
            return;
        }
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
     * The emulator proof: with --ez nur_mic_probe true the page itself asks
     * for the microphone exactly as it would when someone taps its microphone,
     * and reports what came back. The Android dialog is a real one; the gate
     * screenshots it, allows it, and reads the report.
     */
    private void runGateProbe() {
        Intent intent = getIntent();
        if (intent == null) {
            return;
        }
        final boolean mic = intent.getBooleanExtra("nur_mic_probe", false);
        final boolean cam = intent.getBooleanExtra("nur_cam_probe", false);
        final boolean ime = intent.getBooleanExtra("nur_ime_probe", false);
        final boolean capBtn = intent.getBooleanExtra("nur_capture_probe", false);
        if (capBtn) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // The page's own capture sheet and its own camera button:
                    // the gate taps the real button, so the chooser it opens
                    // is the one the store asks for.
                    web.evaluateJavascript(
                            "(function(){try{"
                          + "if(typeof capPick==='function'){capPick('pf','auto','');}"
                          + "var b=document.querySelector('.capb.cam');"
                          + "if(!b){NurProbe.report('capbtn=none');return 'none';}"
                          + "var r=b.getBoundingClientRect(),d=window.devicePixelRatio||1;"
                          + "NurProbe.report('capbtn=x='+Math.round((r.left+r.width/2)*d)"
                          + "+' y='+Math.round((r.top+r.height/2)*d)+' dpr='+d"
                          + "+' text='+(b.textContent||'').trim());"
                          + "return 'ok';}catch(e){NurProbe.report('capbtn=err '+e);return 'err';}})()",
                            null);
                }
            }, 4000);
        }
        final boolean audio = intent.getBooleanExtra("nur_audio_probe", false);
        if (audio) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // Sound, asked of the page's own audio element and measured over time. A file
                    // that is present but never plays reports a src and a paused=true; a file that
                    // plays reports a currentTime that moves, and the src says which origin served
                    // it - the app's own, not the network.
                    web.evaluateJavascript(
                            "(function(){try{"
                          // The page's player carries no source until a verse is tapped, so this
                          // probe used to measure an element with nothing to play: src empty,
                          // clock at zero, paused=false, err=none - which proves nothing about
                          // whether the APK can play its own audio. Ask for a real recitation from
                          // the app's own origin instead, and leave the page's player untouched.
                          + "var a=document.querySelector('audio');"
                          + "if(!a||!(a.currentSrc||a.src)){"
                          + "var n=document.createElement('audio');"
                          + "n.src=new URL('audio/012004.mp3',location.href).href;n.preload='auto';a=n;}"
                          + "NurProbe.report('audio src='+(a.currentSrc||a.src)+' paused='+a.paused"
                          + "+' ready='+a.readyState);"
                          + "var started=false;"
                          + "function go(){if(started){return;}started=true;var p=a.play();var t0=0;"
                          + "setTimeout(function(){t0=a.currentTime;"
                          + "NurProbe.report('audio t0='+t0.toFixed(2));},1200);"
                          + "setTimeout(function(){NurProbe.report('audio t1='+a.currentTime.toFixed(2)"
                          + "+' moved='+((a.currentTime-t0)>0.3)+' paused='+a.paused"
                          + "+' ready='+a.readyState+' err='+(a.error?a.error.code:'none'));},5200);"
                          + "if(p&&p.catch){p.catch(function(e){NurProbe.report('audio refused '+e);});}}"
                          + "if(a.readyState>=2){go();}else{a.addEventListener('canplay',go);"
                          + "setTimeout(function(){if(!started){"
                          + "NurProbe.report('audio never playable ready='+a.readyState"
                          + "+' err='+(a.error?a.error.code:'none'));go();}},6000);}"
                          + "return 'ok';}catch(e){NurProbe.report('audio err '+e);return 'err';}})()",
                            null);
                }
            }, 5000);
        }
        if (intent.getBooleanExtra("nur_adhan_probe", false)) {
            // The gate's own schedule: one time, 90 s out, playing a file the APK carries. It proves
            // the alarm, the service and the audio path without needing the page to have prayer
            // times yet - the page's own times go through the same setSchedule.
            final long at = System.currentTimeMillis() + 90000L;
            String sched = "{\"times\":[{\"name\":\"probe\",\"at\":" + at
                    + ",\"sound\":\"assets/www/audio/012004.mp3\"}]}";
            int armed = PrayerAdhan.setSchedule(this, sched);
            Log.i(TAG, "probe=adhan scheduled times=" + armed + " at=" + at);
        }
        final boolean playerProbe = intent.getBooleanExtra("nur_player_probe", false);
        if (playerProbe) {
            // The page's OWN player. The audio probe above makes its own element so it can prove the APK
            // can decode a file it carries; that says nothing about whether a control on the page is
            // wired to the player a person hears. This one watches the element the page uses and reports
            // the player's own clock against wall time, so "it says it is playing" and "it is playing"
            // stop being the same reading. It reports nothing until the element has a source, and it
            // never creates one.
            web.postDelayed(new Runnable() {
                int ticks = 0;
                @Override
                public void run() {
                    ticks++;
                    web.evaluateJavascript(
                            "(function(){try{"
                          + "var a=document.querySelector('audio');"
                          + "if(!a||!(a.currentSrc||a.src)){NurProbe.report('player=idle');return 'idle';}"
                          + "var s=(a.currentSrc||a.src);"
                          + "if(window.__nurPlayerArmed){"
                          + "NurProbe.report('player t1='+a.currentTime.toFixed(2)+' at='+Date.now()"
                          + "+' paused='+a.paused+' src='+s);return 't1';}"
                          + "if(a.currentTime>0&&!a.paused){window.__nurPlayerArmed=true;"
                          + "NurProbe.report('player t0='+a.currentTime.toFixed(2)+' at='+Date.now()"
                          + "+' src='+s);return 't0';}"
                          + "NurProbe.report('player=waiting ready='+a.readyState+' paused='+a.paused"
                          + "+' err='+(a.error?a.error.code:'none')+' src='+s);"
                          + "return 'waiting';}catch(e){NurProbe.report('player=err '+e);return 'err';}})()",
                            null);
                    if (ticks < 90) {
                        web.postDelayed(this, 1000);
                    }
                }
            }, 3000);
        }
        if (intent.getBooleanExtra("nur_adhan_now", false)) {
            // The gate's deterministic adhan: fire the service and the audio path right now. Nothing
            // waits for a prayer time, so the check cannot come back NOT MEASURED because a schedule
            // did not line up.
            PrayerAdhan.playNow(this, intent.getStringExtra("nur_adhan_sound"));
        }
        final boolean live = intent.getBooleanExtra("nur_live_probe", false);
        if (live) {
            // Liveness, asked from the app side instead of from the page: a
            // Java timer puts a question to the page every 5 s, and the
            // watchdog thread logs it when the question is never answered.
            // A page whose own timers have stopped and a page whose main
            // thread is stuck look the same on screen; this tells them apart.
            final android.os.Handler lh = new android.os.Handler(android.os.Looper.getMainLooper());
            final long liveStart = SystemClock.uptimeMillis();
            lh.postDelayed(new Runnable() {
                int n = 0;
                @Override
                public void run() {
                    n++;
                    if (n > 120) {
                        return;
                    }
                    final int k = n;
                    final long at = (SystemClock.uptimeMillis() - liveStart) / 1000;
                    final boolean[] answered = {false};
                    new Thread(new Runnable() {
                        @Override
                        public void run() {
                            try {
                                Thread.sleep(4000);
                            } catch (InterruptedException e) {
                                return;
                            }
                            if (!answered[0]) {
                                Log.i(TAG, "live=" + k + " t=" + at + "s NO ANSWER in 4s"
                                        + " (the page's main thread is not taking questions)");
                            }
                        }
                    }).start();
                    web.evaluateJavascript(
                            "(function(){try{"
                          + "var g=document.getElementById('pgx'),m=document.getElementById('md');"
                          // A page timer of our own, so a frozen page is visible
                          // as a frozen count even when the page itself is silent.
                          + "window.__tk=window.__tk||0;"
                          + "if(!window.__ti){window.__ti=setInterval(function(){window.__tk++},250);}"
                          + "window.__to=window.__to||0;"
                          + "if(!window.__tq){window.__tq=setTimeout(function(){window.__to=1},1000);}"
                          + "return 'vis='+document.visibilityState+' ready='+document.readyState"
                          + "+' pgx='+(g?('['+g.textContent+']'):'no-sheet')"
                          + "+' md='+(m?('['+(m.textContent||'').slice(0,70)+']'):'none')"
                          + "+' lv='+(document.getElementById('lv')?document.getElementById('lv').textContent:'none')"
                          + "+' line='+(typeof lvLine==='function'?lvLine():'none')"
                          + "+' focus='+document.hasFocus()"
                          + "+' hdr='+(function(){var h=document.querySelector('header');return h?getComputedStyle(h).paddingTop:'none'})()"
                          + "+' tk='+(window.__tk||0)+' to='+(window.__to||0)"
                          + "+' now='+Math.round(performance.now());"
                          + "}catch(e){return 'err '+e}})()",
                            v -> {
                                answered[0] = true;
                                Log.i(TAG, "live=" + k + " t=" + at + "s " + v);
                            });
                    lh.postDelayed(this, 5000);
                }
            }, 2000);
        }
        if (ime) {
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    // The keyboard proof: focus whatever field the store has, so
                    // the keyboard comes up over the page for the gate to see.
                    web.evaluateJavascript(
                            "(function(){var e=document.querySelector("
                          + "'input:not([type=file]),textarea,[contenteditable=true]');"
                          + "if(!e){NurProbe.report('ime=no-text-field');return 'none';}"
                          + "e.focus();NurProbe.report('ime=focused ' + (e.name||e.type||e.tagName));"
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
              + "  } catch (e) { NurProbe.report('record-failed ' + e.name); } }"
              + "  NurProbe.report('mic=granted audio=' + (a ? a.readyState : 'none')"
              + "    + ' video=' + (v ? v.readyState : 'none') + ' bytes=' + bytes);"
              + "} catch (e) { NurProbe.report('mic=denied ' + e.name + ' ' + e.message); } })();";
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript(script, null);
            }
        }, 1500);
    }

    /**
     * The gate can ask for the back-button proof again in the instance that is
     * already running. Without this, a restart between the first push and the
     * press leaves the app with no history to walk, and the press leaves the
     * app - which reads as a failed back button when nothing is wrong with it.
     */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getBooleanExtra("nur_back_probe", false) && web != null) {
            backProbePushed = false;
            runBackProbe(web.getUrl());
        }
    }

    /**
     * The back-button proof: with --ez nur_back_probe true the page is given
     * one more history entry, the gate presses the system back button, and the
     * log shows the app walking that entry back instead of closing.
     */
    private void runBackProbe(String url) {
        Intent intent = getIntent();
        if (intent == null || !intent.getBooleanExtra("nur_back_probe", false)) {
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
     * Take the cream sheet off the WebView once the page has drawn.
     */
    private void revealPage() {
        final View c = cover;
        cover = null;
        if (c == null) {
            return;
        }
        c.post(new Runnable() {
            @Override
            public void run() {
                try {
                    root.removeView(c);
                } catch (Throwable ignored) {
                }
            }
        });
    }

    /**
     * Keep Android 12's splash on screen until the page has drawn its first
     * content. It is the one screen before the app, and without this it hands
     * over to the WebView's black first surface. androidx.core.splashscreen is
     * the only public route to the platform's keep-on-screen condition, so that
     * is what this uses, on API 31 and up only.
     */
    private void holdSplashUntilPageDraws() {
        if (Build.VERSION.SDK_INT < 31) {
            return;
        }
        try {
            // androidx.core.splashscreen, not android.window.SplashScreen: the nested
            // KeepOnScreenCondition interface is not in the public SDK (a direct call does not
            // compile, and reflection fails at runtime with ClassNotFoundException on an API 34
            // image), which is why this wrapper logged "splash could not be held" on every build
            // and never actually held it. The library is the documented route to that platform API.
            androidx.core.splashscreen.SplashScreen splash =
                    androidx.core.splashscreen.SplashScreen.installSplashScreen(this);
            splash.setKeepOnScreenCondition(
                    new androidx.core.splashscreen.SplashScreen.KeepOnScreenCondition() {
                        @Override
                        public boolean shouldKeepOnScreen() {
                            return !pageCommitted
                                    && SystemClock.uptimeMillis() - createdMs < 12000;
                        }
                    });
            Log.i(TAG, "splash held until the page draws");
        } catch (Throwable t) {
            Log.i(TAG, "splash could not be held: " + t);
        }
    }

    /**
     * Lays the window out edge to edge with the system bars shown and transparent (see the comment
     * inside for why they are not hidden). Applied on every focus change, resume and configuration
     * change, so a dialog or the keyboard cannot leave the window in another state.
     */
    private void goFullScreen() {
        WindowInsetsControllerCompat c =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        // The bars stay visible. Hiding them is what raised Android's "Viewing full screen - to exit,
        // swipe down from the top" hint over the app at launch (frame at +1910 ms in opening run
        // 48048736209), and that hint was the first thing a person saw when opening the app. The store
        // still draws edge to edge: the bars are transparent and the inset listener pads the content by
        // exactly what they take, so nothing is drawn under them.
        c.show(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
        // Transparent bars, with icons that suit the surface under them (see applyBarAppearance).
        applyBarAppearance(surfaceColour());
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        goFullScreen();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        Log.i(TAG, "window focus=" + hasFocus);
        if (hasFocus) {
            goFullScreen();
            try {
                if (web != null) {
                    web.resumeTimers();
                }
            } catch (Throwable ignored) {
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            Log.i(TAG, "back=walking history, url before=" + web.getUrl());
            web.goBack();
        } else {
            // Leaving ends the recitation (the page is the player, and goes with the activity), so a stray
            // press on the last screen must not do it. While audio plays, the first press asks and the
            // second, within two seconds, leaves. With nothing playing, back leaves at once as it always did.
            long now = android.os.SystemClock.elapsedRealtime();
            if (PlaybackService.isRunning() && now - lastExitAsk > 2000) {
                lastExitAsk = now;
                Log.i(TAG, "exit confirm: asked once because audio is playing");
                android.widget.Toast.makeText(this, R.string.back_again_to_exit,
                        android.widget.Toast.LENGTH_SHORT).show();
                return;
            }
            Log.i(TAG, "back=no history, leaving the app");
            super.onBackPressed();
        }
    }

    /**
     * Bring the page back to the front after another activity has covered it.
     *
     * A WebView behind the camera or the file picker is told its view is not
     * visible, and the browser freezes the page: its timers stop, its paint
     * stops, and it cannot bring itself back. onResume() and resumeTimers()
     * alone do not undo that, because the view never became visible again from
     * the page's point of view. Toggling the view's visibility makes the view
     * hierarchy tell the WebView it is visible, which is what releases the
     * frozen page. Both calls happen in one message, so no frame is drawn
     * between them and nothing flashes.
     */
    private void bringPageBack(String why) {
        if (web == null) {
            return;
        }
        try {
            web.onResume();
            web.resumeTimers();
            Log.i(TAG, "lifecycle web resumed (" + why + ")");
            web.setVisibility(View.INVISIBLE);
            web.setVisibility(View.VISIBLE);
            web.requestFocus();
            Log.i(TAG, "lifecycle page brought back (" + why + ")");
            web.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (web == null) {
                        return;
                    }
                    web.evaluateJavascript(
                            "(function(){try{return 'vis='+document.visibilityState"
                          + "+' hidden='+document.hidden}catch(e){return 'err '+e}})()",
                            v -> Log.i(TAG, "after " + why + " " + v));
                }
            }, 1500);
        } catch (Throwable t) {
            Log.i(TAG, "lifecycle bring back failed: " + t);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        UpdateAnnouncer.announce(this); // the app is the new version; say so here
        resumed = true;
        Log.i(TAG, "lifecycle resume");
        // Coming back from the camera, the picker or the settings page: the
        // bars are hidden again here, so the store is full screen every time it
        // is in front and not only on a cold start.
        goFullScreen();
        bringPageBack("resume");
        if (web != null) {
            Updater.checkQuietly(this);
        }
    }

    @Override
    protected void onPause() {
        Log.i(TAG, "lifecycle pause");
        resumed = false;
        Updater.onPause();
        // Paired with onResume(), so the WebView's own pause is what the page
        // sees, and its own resume is what brings the page back.
        // A paused WebView stops its timers, and a page whose timers have stopped cannot run the
        // sleep timer and cannot carry on into the next act: playback would end at the lock screen
        // whatever the foreground service was holding. So the page is left running while sound is
        // playing, and paused as before when nothing is. The service is what keeps the process
        // alive; this is what keeps the page awake inside it.
        try {
            if (web != null) {
                if (PlaybackService.isRunning()) {
                    Log.i(TAG, "lifecycle web kept running: playback is active");
                } else {
                    web.onPause();
                    Log.i(TAG, "lifecycle web paused");
                }
            }
        } catch (Throwable ignored) {
        }
        super.onPause();
    }

    @Override
    protected void onStop() {
        Log.i(TAG, "lifecycle stop");
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        // The page is the player. With this activity gone there is no WebView and no sound left to carry, so
        // the service must not outlive it holding the CPU and a notification whose buttons reach nothing -
        // and it must not hold a dead activity. Only the activity that registered itself clears the slot: a
        // newer one may already have taken it.
        if (PlaybackService.host == this) {
            PlaybackService.host = null;
            if (PlaybackService.isRunning()) {
                PlaybackService.stop(this);
            }
        }
        // A WebView that is never destroyed keeps its renderer, its audio and the activity that made it.
        WebView w = web;
        web = null;
        discardWeb(w);
        super.onDestroy();
    }
}
