package com.aethon.stash;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;

public final class Theme {
    public static boolean dark = true;

    public static void init(Context c) {
        if (Prefs.followSystem(c)) {
            int m = c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            dark = m != Configuration.UI_MODE_NIGHT_NO;
        } else {
            dark = Prefs.dark(c);
        }
    }

    public static int accent() { return 0xFF2BE08B; }
    public static int accentDim() { return dark ? 0x332BE08B : 0x3320B06C; }
    public static int text() { return dark ? 0xFFF1F7F4 : 0xFF0B1412; }
    public static int dim() { return dark ? 0xFF9FB3AC : 0xFF4A5854; }
    public static int danger() { return 0xFFFF6B6B; }
    // 84% over the wallpaper in dark, 92% in light, so body text holds 4.5:1
    // over a white, a mid-grey and a near-black backdrop.
    public static int bgTop() { return dark ? 0xD610202A : 0xEBEAF4F0; }
    public static int bgBottom() { return dark ? 0xD605070A : 0xEBF7FBFA; }

    public static GradientDrawable window() {
        return new GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP, new int[]{bgBottom(), bgTop()});
    }

    public static GradientDrawable glass(int radiusDp, float strength) {
        int a = (int) (255 * strength);
        int top = dark ? Color.argb((int) (a * 0.13f), 255, 255, 255) : Color.argb((int) (a * 0.95f), 255, 255, 255);
        int bot = dark ? Color.argb((int) (a * 0.05f), 255, 255, 255) : Color.argb((int) (a * 0.72f), 255, 255, 255);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{top, bot});
        g.setCornerRadius(UI.dp(radiusDp));
        g.setStroke(UI.dp(1), dark ? 0x33FFFFFF : 0x1F000000);
        return g;
    }

    public static GradientDrawable solid(int color, int radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(UI.dp(radiusDp));
        return g;
    }
}
