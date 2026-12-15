package com.alhayat.room;

import android.graphics.Color;

/** The app's colours, from two facts: light or dark, and one hue.
 *
 *  The page does the same thing with CSS variables - every accent, edge and shadow is derived from a hue
 *  that slowly walks the palette. The app keeps the derivation and drops the walk: a phone that changes
 *  colour under his thumb while he is reading is a phone that distracts, so the accent is chosen in
 *  settings and stays. */
final class Theme {

    final boolean dark;
    final int bg, card, cardAlt, fg, fgDim, line, accent, accentSoft, accentLine, danger, ok, nav;

    private Theme(boolean dark, float hue) {
        this.dark = dark;
        if (dark) {
            bg = hsv(hue, 0.30f, 0.085f);
            card = hsv(hue, 0.24f, 0.135f);
            cardAlt = hsv(hue, 0.22f, 0.18f);
            fg = hsv(hue, 0.06f, 0.96f);
            fgDim = hsv(hue, 0.10f, 0.70f);
            line = hsv(hue, 0.22f, 0.24f);
            accent = hsv(hue, 0.58f, 0.86f);
            accentSoft = hsv(hue, 0.55f, 0.22f);
            accentLine = hsv(hue, 0.45f, 0.36f);
            danger = Color.parseColor("#FF9A9A");
            ok = Color.parseColor("#7FD1A8");
            nav = hsv(hue, 0.26f, 0.11f);
        } else {
            bg = hsv(hue, 0.10f, 0.95f);
            card = Color.WHITE;
            cardAlt = hsv(hue, 0.08f, 0.99f);
            fg = hsv(hue, 0.35f, 0.16f);
            fgDim = hsv(hue, 0.18f, 0.44f);
            line = hsv(hue, 0.14f, 0.86f);
            accent = hsv(hue, 0.70f, 0.60f);
            accentSoft = hsv(hue, 0.45f, 0.90f);
            accentLine = hsv(hue, 0.50f, 0.72f);
            danger = Color.parseColor("#C0392B");
            ok = Color.parseColor("#1E7A55");
            nav = Color.WHITE;
        }
    }

    static Theme of(boolean dark, float hue) {
        return new Theme(dark, hue);
    }

    static int hsv(float hue, float s, float v) {
        return Color.HSVToColor(new float[]{ ((hue % 360f) + 360f) % 360f, clamp(s), clamp(v) });
    }

    private static float clamp(float x) { return x < 0f ? 0f : (x > 1f ? 1f : x); }
}
