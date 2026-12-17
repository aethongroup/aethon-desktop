package com.aethon.stash;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class Theme {
    public static boolean dark = true;

    // A style is a set of tokens, and the set written into the accessors below is the one that ships.
    // This layer exists so twenty looks can be photographed from one APK instead of twenty builds: a
    // debuggable build pointed at a token file answers from that file, and a release build ignores the
    // file entirely, so the look a person gets cannot be moved by a stray file on their phone.
    //
    // The file is <external files dir>/style.json and it is read on every init:
    //   {"name":"brutalist","accent":"#FF2BE08B","text":"#FFF1F7F4","text_light":"#FF0B1412"}
    // A token with no suffix is the dark value and <token>_light is the light one. A token that is
    // absent keeps the value it has here, so a token set can be partial while a look is being built,
    // and an empty or unreadable file is the built-in look rather than a half-applied one.
    private static Map<String, Integer> over = null;
    public static String styleName = null;

    public static void init(Context c) {
        if (Prefs.followSystem(c)) {
            int m = c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            dark = m != Configuration.UI_MODE_NIGHT_NO;
        } else {
            dark = Prefs.dark(c);
        }
        loadStyle(c);
    }

    private static void loadStyle(Context c) {
        over = null;
        styleName = null;
        try {
            if ((c.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) return;
            // Two places, because the two ways a token set reaches a phone are different: a gate writes
            // the app's own files directory with run-as and needs no storage permission for it, and a
            // person can drop the file in the external files directory. The internal one wins.
            File f = new File(c.getFilesDir(), "style.json");
            if (!f.isFile()) f = new File(c.getExternalFilesDir(null), "style.json");
            if (f == null || !f.isFile()) return;
            String json = read(f);
            Map<String, Integer> m = new HashMap<String, Integer>();
            Matcher g = Pattern.compile("\"([A-Za-z0-9_]+)\"\\s*:\\s*\"#([0-9A-Fa-f]{6,8})\"").matcher(json);
            while (g.find()) {
                String hex = g.group(2);
                long v = Long.parseLong(hex, 16);
                if (hex.length() == 6) v |= 0xFF000000L;
                m.put(g.group(1), Integer.valueOf((int) v));
            }
            Matcher n = Pattern.compile("\"name\"\\s*:\\s*\"([A-Za-z0-9 _-]{1,40})\"").matcher(json);
            String name = n.find() ? n.group(1) : null;
            if (m.isEmpty()) {
                Log.i("STASH", "style: the token file names no colour, so this is the built-in look");
                return;
            }
            over = m;
            styleName = name;
            Log.i("STASH", "style: " + (name == null ? "(unnamed token set)" : name) + ", " + m.size() + " token(s)");
        } catch (Throwable t) {
            over = null;
            styleName = null;
            Log.i("STASH", "style: the token file could not be read (" + t + "), so this is the built-in look");
        }
    }

    private static String read(File f) throws java.io.IOException {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            try { in.close(); } catch (Throwable t) { }
        }
    }

    private static int tok(String name, int value) {
        if (over == null) return value;
        // <token>_light is the light-mode value when a look needs one, and a token with no suffix is the
        // value in both modes. The first version of this only read the suffixed name in light mode, so a
        // token set that named a colour once was silently ignored on a light phone - which is exactly how
        // the probe set came back with pixels identical to the default look in run 49028353050 while the
        // app's own log said it had read three tokens.
        Integer v = over.get(dark ? name : name + "_light");
        if (v == null) v = over.get(name);
        return v == null ? value : v.intValue();
    }

    private static int tok(String name, int darkValue, int lightValue) {
        return tok(name, dark ? darkValue : lightValue);
    }

    // The shipped look is direction 3, "03 Glass" (picked 2026-12-13 11:08). The light values are measured
    // from the panel he answered; the night values are derived from the same accent by his day-and-night
    // rule, because the sheet he picked from is a daylight sheet - its filename says "dark" and every panel
    // on it is light. See docs/DIRECTION-3-GLASS.md.
    public static int accent() { return tok("accent", Style.ACCENT); }
    public static int accentDim() { return tok("accentDim", 0x332563EB, 0x332563EB); }
    public static int text() { return tok("text", Style.NIGHT_TEXT, 0xFF0F1113); }
    public static int dim() { return tok("dim", Style.NIGHT_DIM, 0xFF5A6B80); }
    public static int danger() { return tok("danger", 0xFFFF6B6B); }
    // 84% over the wallpaper in dark, 92% in light, so body text holds 4.5:1
    // over a white, a mid-grey and a near-black backdrop.
    public static int bgTop() { return tok("bgTop", Style.NIGHT_BG_TOP, 0xFFF8FBFF); }
    public static int bgBottom() { return tok("bgBottom", Style.NIGHT_BG_BOTTOM, 0xFFE9F2FE); }

    // The values that used to sit as literals in the screens. They are tokens for the same reason the
    // colours above are: a look that leaves thirteen elements behind reads as broken in the extremes,
    // and each of those thirteen would come back later as a defect. Named with the value it had, so
    // nothing about the shipping look moved when they were brought in here.
    public static int onAccent() { return tok("onAccent", Style.INK); }           // ink on the accent fill
    public static int ripple() { return tok("ripple", 0x33FFFFFF); }              // the press ripple's own colour
    public static int track() { return tok("track", 0x22FFFFFF, 0x142563EB); }    // an empty progress bar
    public static int sheetBg() { return tok("sheetBg", Style.NIGHT_SHEET, 0xFFFAFCFF); } // the format sheet's card
    public static int stroke() { return tok("stroke", 0x332563EB, 0x1F2563EB); }  // a glass edge
    public static int warn() { return tok("warn", 0xFFFFB020); }                  // the engine is not ready
    public static int backdrop() { return tok("backdrop", 0xFF000000); }          // behind the player
    public static int onBackdrop() { return tok("onBackdrop", 0xFFFFFFFF); }      // an icon on the backdrop
    public static int scrim() { return tok("scrim", 0x66000000); }                // the player's close button
    public static int chipScrim() { return tok("chipScrim", 0xCC0B1412); }        // a chip over the backdrop
    public static int rowTint() { return tok("rowTint", 0x142563EB, 0xFFECF4FF); } // a settings row's fill

    public static GradientDrawable window() {
        return new GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP, new int[]{bgBottom(), bgTop()});
    }

    public static GradientDrawable glass(int radiusDp, float strength) {
        int a = (int) (255 * strength);
        int top = dark ? Color.argb((int) (a * 0.13f), 255, 255, 255) : Color.argb((int) (a * 0.95f), 255, 255, 255);
        int bot = dark ? Color.argb((int) (a * 0.05f), 255, 255, 255) : Color.argb((int) (a * 0.72f), 255, 255, 255);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{top, bot});
        g.setCornerRadius(UI.dp(radiusDp));
        g.setStroke(UI.dp(1), stroke());
        return g;
    }

    // --- the button treatment chosen for Al-Hayat Room, in this app's own colours -------------------
    // The face is a state list, so a disabled button loses the colour and the shadow without any screen
    // having to remember to say so, and a press darkens without a second drawable being built per button.
    public static Drawable buttonFace(int radiusDp) {
        int[] s = Style.buttonStops(accent(), onAccent(), Style.SHIPPED_HUE_SHIFT);
        StateListDrawable sl = new StateListDrawable();
        sl.addState(new int[]{-android.R.attr.state_enabled}, solid(disabledFill(), radiusDp));
        sl.addState(new int[]{android.R.attr.state_pressed}, gradient(radiusDp, s[2], s[3]));
        sl.addState(new int[0], gradient(radiusDp, s[0], s[1]));
        return sl;
    }

    public static GradientDrawable gradient(int radiusDp, int top, int bottom) {
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{top, bottom});
        g.setCornerRadius(UI.dp(radiusDp));
        return g;
    }

    public static int disabledFill() { return tok("disabledFill", 0x1F2563EB, 0x1F2563EB); }

    public static GradientDrawable solid(int color, int radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(UI.dp(radiusDp));
        return g;
    }
}
