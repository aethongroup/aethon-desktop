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
    /**
     * How far the face moves, in L*, when it is pressed. Ten points is well clear of the 2.3 that counts as
     * "just noticeable" in deltaE2000, so the press reads at phone size on the face itself and does not lean
     * on the shadow alone.
     */
    public static final float PRESS_LSTAR = 10f;
    /** The corner radius of a primary button, in dp. */
    public static final int RADIUS_DP = 16;
    /** How far the bottom stop turns the hue away from the accent, in degrees (the reference's +24). */
    public static final float HUE_SHIFT = 24f;
    /**
     * The accent and the ink this treatment is designed against, as the app ships them. Theme reads these as
     * its own defaults, so there is one source of truth for the colour the gradient is built from and the
     * colour that has to stay readable on it - and a JVM test can check the second without Android.
     */
    public static final int ACCENT = 0xFF2563EB;   // direction 3, "03 Glass": measured from the sheet
    public static final int INK = 0xFFFFFFFF;      // the ink the sheet puts on that accent

    // --- direction 3, the night half ---------------------------------------------------------------
    // He picked a daylight look: the sheet's panels are all light, whatever its filename says. His own
    // rule of 2026-12-12 23:12 is that every picked look has a night side, so the night half is derived
    // from the same accent rather than from a second colour - one hue, the accent's, taken down to a
    // ground dark enough for the light ink to hold. Derived, not read: nothing in the sheet shows it.
    // Written as the values hsl() produced, so the release's own checker can read them out of this file:
    // NIGHT_BG_TOP = hsl(220, 0.42, 0.09), NIGHT_BG_BOTTOM = hsl(220, 0.50, 0.05),
    // NIGHT_TEXT = hsl(220, 0.30, 0.96), NIGHT_DIM = hsl(220, 0.18, 0.66),
    // NIGHT_SHEET = 0xE6 alpha over hsl(220, 0.40, 0.10).
    public static final int NIGHT_BG_TOP = 0xFF0D1421;
    public static final int NIGHT_BG_BOTTOM = 0xFF060B13;
    public static final int NIGHT_TEXT = 0xFFF2F4F8;
    public static final int NIGHT_DIM = 0xFF99A3B8;
    public static final int NIGHT_SHEET = 0xE60F1624;

    /**
     * How far the shipped button's gradient turns the hue. The reference turns it 24 degrees, which took the
     * mint look from mint to teal and reads as one family. On the blue accent the same 24 degrees lands in
     * indigo, and direction 3 is a one-hue look, so the shipped shift is 8: still a gradient, still blue.
     */
    public static final float SHIPPED_HUE_SHIFT = 8f;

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
        return buttonStops(accent, INK);
    }

    /**
     * The four stops for one accent and the ink that will sit on them.
     *
     * The treatment is the same whatever the colour; what changes is which way a stop has to move for the
     * ink to stay readable. With a dark ink the faces are lifted until they clear 4.5:1 (the mint look),
     * and with a light ink they are taken down until they do (the blue look, where white on a lifted
     * #2563EB would land near 3:1). The reference's own proportions are kept as the starting point, so the
     * gradient still runs light-to-dark and the press still darkens both ends.
     */
    public static int[] buttonStops(int accent, int ink) {
        return buttonStops(accent, ink, HUE_SHIFT);
    }

    public static int[] buttonStops(int accent, int ink, float hueShift) {
        float[] hsl = toHsl(accent);
        float h = hsl[0], s = hsl[1], l = hsl[2];
        int top = fit(hsl(h, s, clamp(l + 0.04f, 0f, 0.94f)), ink);
        int bottom = fit(hsl(h + hueShift, s * 0.94f, clamp(l * 0.74f, 0.18f, 0.9f)), ink);
        // The pressed face is darker than the resting one and no darker than the ink can still be read on:
        // at the reference's own depth the ink falls to 3.9:1 on the bottom stop, under the 4.5:1 this app
        // holds text to. So the press travels and tightens the shadow (3dp, 8->2dp) and the face darkens
        // less far than the CSS does, because the ink here is a fixed dark and not white.
        // The press moves by a perceptual step, not by a multiplier. A multiplier compresses as the face gets
        // darker: on the blue look the resting bottom sits at L* 29 and a 0.68 multiplier moved it 2.3 in
        // deltaE, which is the threshold of noticing - the button did not answer the finger at its lower half.
        // Ten L* points is a change nobody has to look for, and fit() still has the last word on the ink.
        int pressTop = fit(shiftLstar(top, -PRESS_LSTAR), ink);
        int pressBottom = fit(shiftLstar(bottom, -PRESS_LSTAR), ink);
        return new int[]{top, bottom, pressTop, pressBottom};
    }

    /** CIE L* of an opaque colour, 0..100. The perceptual axis a press has to move along. */
    public static float lstar(int color) {
        double y = Math.max(0.0, luminance(color));
        return (float) (116.0 * Math.cbrt(y) - 16.0);
    }

    /** The same colour, dL L* points lighter (positive) or darker (negative), found by stepping the HSL
     *  lightness so the hue and the chroma stay where the look put them. */
    public static int shiftLstar(int color, float dL) {
        float[] c = toHsl(color);
        float target = lstar(color) + dL;
        if (target < 4f) target = 4f;
        if (target > 96f) target = 96f;
        float l = c[2];
        float step = dL < 0 ? -0.004f : 0.004f;
        int best = color;
        float bestGap = Math.abs(lstar(color) - target);
        for (int i = 0; i < 250; i++) {
            l = clamp(l + step, 0.02f, 0.99f);
            int cand = hsl(c[0], c[1], l);
            float gap = Math.abs(lstar(cand) - target);
            if (gap < bestGap) { bestGap = gap; best = cand; }
            if (gap < 0.4f) return cand;
            if ((step < 0 && l <= 0.02f) || (step > 0 && l >= 0.99f)) break;
        }
        return best;
    }

    /**
     * Moves a stop's lightness away from the ink until the pair clears 4.5:1, and stops at the floor rather
     * than turning the button black. The floor is a visible button in the worst case, not a guarantee: the
     * test that pins 4.5:1 on all four stops is what says whether a colour can carry this treatment at all.
     */
    static int fit(int color, int ink) {
        float[] c = toHsl(color);
        boolean inkIsLight = luminance(ink) > 0.5f;
        float l = c[2];
        for (int i = 0; i < 60; i++) {
            int now = hsl(c[0], c[1], l);
            if (contrast(now, ink) >= 4.6f) return now;
            l = inkIsLight ? clamp(l - 0.01f, 0.06f, 0.98f) : clamp(l + 0.01f, 0.06f, 0.98f);
            if (l <= 0.06f || l >= 0.98f) break;
        }
        return hsl(c[0], c[1], l);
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
