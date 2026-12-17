package com.aethon.stash;

/**
 * The button treatment, as numbers.
 *
 * Ported from the look chosen for Al-Hayat Room (treatment 5 there): a diagonal gradient, a real drop
 * shadow, a press that travels down and darkens, and a disabled state that loses both the shadow and the
 * colour. The shape is the part that was chosen; the colours here come from STASH's own accent, so the
 * button is STASH's mint-to-teal and not Al-Hayat's.
 *
 * No Android in this file, on purpose: the stops, the press depth and the contrast of the ink on them are
 * arithmetic, and arithmetic can be tested on a JVM the way the rest of this app's logic is. A colour that
 * looks wrong on a phone can only be photographed; a colour that fails contrast can be caught here.
 */
public final class Style {
    /** How far the button travels down when pressed, in dp: the reference's 3px at its own scale. */
    public static final int PRESS_DEPTH_DP = 3;
    /** The resting shadow, in dp: the reference's 0 8px 20px. */
    public static final int SHADOW_DP = 8;
    /** The shadow while pressed: the reference's 0 2px 6px. */
    public static final int PRESSED_SHADOW_DP = 2;
    /** The corner radius of a primary button, in dp. */
    public static final int RADIUS_DP = 16;
    /** How far the bottom stop turns the hue away from the accent, in degrees (the reference's +24). */
    public static final float HUE_SHIFT = 24f;
    /**
     * The accent and the ink this treatment is designed against, as the app ships them. Theme reads these as
     * its own defaults, so there is one source of truth for the colour the gradient is built from and the
     * colour that has to stay readable on it - and a JVM test can check the second without Android.
     */
    public static final int ACCENT = 0xFF2BE08B;
    public static final int INK = 0xFF06120D;

    private Style() { }

    /** hsl -> opaque ARGB. h in degrees (any value, wrapped), s and l in 0..1. */
    public static int hsl(float h, float s, float l) {
        h = h % 360f;
        if (h < 0) h += 360f;
        if (s < 0) s = 0;
        if (s > 1) s = 1;
        if (l < 0) l = 0;
        if (l > 1) l = 1;
        float c = (1f - Math.abs(2f * l - 1f)) * s;
        float x = c * (1f - Math.abs((h / 60f) % 2f - 1f));
        float m = l - c / 2f;
        float r, g, b;
        if (h < 60) { r = c; g = x; b = 0; }
        else if (h < 120) { r = x; g = c; b = 0; }
        else if (h < 180) { r = 0; g = c; b = x; }
        else if (h < 240) { r = 0; g = x; b = c; }
        else if (h < 300) { r = x; g = 0; b = c; }
        else { r = c; g = 0; b = x; }
        int ri = Math.round((r + m) * 255f), gi = Math.round((g + m) * 255f), bi = Math.round((b + m) * 255f);
        return 0xFF000000 | (ri << 16) | (gi << 8) | bi;
    }

    /** {hue in degrees, saturation 0..1, lightness 0..1} of an ARGB colour. */
    public static float[] toHsl(int color) {
        float r = ((color >> 16) & 0xFF) / 255f, g = ((color >> 8) & 0xFF) / 255f, b = (color & 0xFF) / 255f;
        float max = Math.max(r, Math.max(g, b)), min = Math.min(r, Math.min(g, b));
        float l = (max + min) / 2f;
        float d = max - min;
        float h, s;
        if (d == 0) { h = 0; s = 0; }
        else {
            s = l > 0.5f ? d / (2f - max - min) : d / (max + min);
            if (max == r) h = 60f * (((g - b) / d) % 6f);
            else if (max == g) h = 60f * (((b - r) / d) + 2f);
            else h = 60f * (((r - g) / d) + 4f);
            if (h < 0) h += 360f;
        }
        return new float[]{h, s, l};
    }

    /**
     * The four stops of the treatment, from one accent colour: {resting top, resting bottom, pressed top,
     * pressed bottom}. The top keeps the accent's own hue and lifts a little, so the button still reads as
     * this app's accent; the bottom turns the hue and darkens, which is what gives the face its depth.
     */
    public static int[] buttonStops(int accent) {
        float[] hsl = toHsl(accent);
        float h = hsl[0], s = hsl[1], l = hsl[2];
        int top = hsl(h, s, clamp(l + 0.04f, 0f, 0.94f));
        int bottom = hsl(h + HUE_SHIFT, s * 0.94f, clamp(l * 0.74f, 0.18f, 0.9f));
        // The pressed face is darker than the resting one and no darker than the ink can still be read on:
        // at the reference's own depth the ink falls to 3.9:1 on the bottom stop, under the 4.5:1 this app
        // holds text to. So the press travels and tightens the shadow (3dp, 8->2dp) and the face darkens
        // less far than the CSS does, because the ink here is a fixed dark and not white.
        int pressTop = hsl(h, s * 0.98f, clamp(l * 0.90f, 0.15f, 0.9f));
        int pressBottom = hsl(h + HUE_SHIFT, s * 0.92f, clamp(l * 0.68f, 0.12f, 0.85f));
        return new int[]{top, bottom, pressTop, pressBottom};
    }

    /** WCAG relative luminance of an opaque ARGB colour. */
    public static float luminance(int color) {
        float[] c = new float[3];
        c[0] = ((color >> 16) & 0xFF) / 255f;
        c[1] = ((color >> 8) & 0xFF) / 255f;
        c[2] = (color & 0xFF) / 255f;
        for (int i = 0; i < 3; i++) {
            c[i] = c[i] <= 0.03928f ? c[i] / 12.92f : (float) Math.pow((c[i] + 0.055f) / 1.055f, 2.4);
        }
        return 0.2126f * c[0] + 0.7152f * c[1] + 0.0722f * c[2];
    }

    /** WCAG contrast ratio between two opaque colours, 1..21. */
    public static float contrast(int a, int b) {
        float la = luminance(a), lb = luminance(b);
        float hi = Math.max(la, lb), lo = Math.min(la, lb);
        return (hi + 0.05f) / (lo + 0.05f);
    }

    private static float clamp(float v, float lo, float hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }
}
