package com.datum.alhayat.nativeui;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;

/* The app's colours in one place, in both themes. The page's palette is the source: the accent is the
   mint the centre uses, the dark ground is the deep navy the room was drawn on, and the light ground is
   the day mode that shipped on 2026-12-15. Screens ask this class, never a literal. */
final class Palette {
    final boolean dark;
    final int ground, card, text, textDim, accent, accentInk, line;

    private Palette(boolean dark) {
        this.dark = dark;
        if (dark) {
            ground = Color.parseColor("#0F1620");
            card = Color.parseColor("#16202C");
            text = Color.parseColor("#E8F1F6");
            textDim = Color.parseColor("#8FA3B4");
            accent = Color.parseColor("#2FBF9E");
            accentInk = Color.parseColor("#10251F");
            line = Color.parseColor("#243244");
        } else {
            ground = Color.parseColor("#E9EDF5");
            card = Color.parseColor("#F7FAFE");
            text = Color.parseColor("#16202C");
            textDim = Color.parseColor("#5B6B7C");
            accent = Color.parseColor("#149E83");
            accentInk = Color.parseColor("#FFFFFF");
            line = Color.parseColor("#D3DAE6");
        }
    }

    static Palette of(Context c) {
        int mode = c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return new Palette(mode == Configuration.UI_MODE_NIGHT_YES);
    }

    /* The person's own choice wins over the phone's setting; "system" hands it back to the phone. */
    static Palette of(Context c, boolean dark) { return new Palette(dark); }

    static boolean systemDark(Context c) {
        int mode = c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    static int dp(Context c, float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()));
    }

    GradientDrawable rounded(int fill, int radiusDp, Context c) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(c, radiusDp));
        return d;
    }
}
