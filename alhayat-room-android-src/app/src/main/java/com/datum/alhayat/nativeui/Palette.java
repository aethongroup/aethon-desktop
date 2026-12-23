package com.datum.alhayat.nativeui;

import com.datum.alhayat.BuildConfig;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;

/* The app's colours in one place, in both themes. The page's palette is the source: the accent is the
   mint the centre uses, the dark ground is the deep navy the room was drawn on, and the light ground is
   the day mode that shipped on 2026-12-15. Screens ask this class, never a literal. */
final class Palette {
    /* DIRECTION 6: DARK GLASS, AND SIX COLOURS THAT MOVE.
       He chose dark glass on 2026-12-15 and named the six: mint, green, turquoise, sky, grey, purple - with pink and
       violet removed. The accent walks those six, one every nine seconds, and every surface is a translucent pane
       over a deep ground rather than a flat card: a white fill at nine percent, a hairline edge, and a ground that
       carries a glow of the colour that is passing. The sheet inside an exercise window stays white, because a
       learner reads cells on paper, not on glass. */
    static final int[][] SIX = {
        { 165, 65, 70 },   // mint
        { 142, 58, 68 },   // green
        { 190, 65, 70 },   // turquoise
        { 214, 65, 77 },   // sky
        { 210,  9, 74 },   // grey
        { 285, 58, 78 }    // purple
    };
    private static int cycleIndex = 0;

    static void step() { cycleIndex = (cycleIndex + 1) % SIX.length; }
    static int index() { return cycleIndex; }
    static String name() {
        String[] n = { "mint", "green", "turquoise", "sky", "grey", "purple" };
        return n[cycleIndex];
    }

    /* LOOK A AND LOOK B, SHOT FROM THE SAME TREE.
       A is what shipped: the light theme's header sits on the accent wash at alpha 26, with the theme's own
       dark ink on it (title 14.66:1, subtitle 12.21:1, back chip 14.27:1 on run 51298022356).
       B is the other way of holding the same header: a dark band across the top - the accent at alpha 35
       over the night ground #070B12 - with light ink on it. Measured on the same six accents: title #EAF2FF
       8.43:1 at its worst (grey), secondary #9FB2C8 4.38:1 at its worst, which is under 4.5, so B's
       secondary is #B6C4D6 at 5.36:1 worst. The numbers are in the report beside the frames.
       One build flag decides which one is in the APK: -PahHeaderLookB=true. A is the default, because A is
       what is in the tree and the owner has not chosen yet. */
    static final boolean LOOK_B = BuildConfig.HEADER_LOOK_B;
    private static final int BAND_ALPHA = 35;

    final boolean dark;
    final int ground, card, text, textDim, accent, accentInk, line, glass, glassLine, glassHi;
    /* what the header's own text is drawn in: the theme's ink in A, light ink on the band in B */
    final int headText, headDim;

    private Palette(boolean dark) {
        this.dark = dark;
        int[] a = SIX[cycleIndex];
        accent = Color.HSVToColor(new float[] { a[0], a[1] / 100f, a[2] / 100f });
        if (dark) {
            ground = Color.parseColor("#070B12");
            card = Color.argb(26, 255, 255, 255);        // 10% white: the glass pane
            glass = Color.argb(26, 255, 255, 255);
            glassLine = Color.argb(38, 255, 255, 255);   // 15% white: the hairline edge
            glassHi = Color.argb(46, 255, 255, 255);     // the highlight along the top
            text = Color.parseColor("#EAF2FF");
            textDim = Color.parseColor("#9FB2C8");
            accentInk = Color.parseColor("#08131A");
            line = glassLine;
        } else {
            ground = Color.parseColor("#E9EDF5");
            card = Color.argb(240, 255, 255, 255);
            glass = Color.argb(235, 255, 255, 255);
            glassLine = Color.argb(60, 20, 32, 46);
            glassHi = Color.argb(200, 255, 255, 255);
            text = Color.parseColor("#16202C");
            /* MEASURED, NOT CHOSEN BY EYE. On the rooms screen the header line "Hello saeed · Licensed by the
               Ministry of Labour" is drawn on the light gradient wash, not on the flat ground, and #5B6B7C
               gives 1.92:1 against that wash - the frame from run 51294422310 reads 2.59:1 at the pixel, and
               both are unreadable. It was picked against the ground (#E9EDF5), where it is 4.66:1, and the
               text it colours does not sit there.
               #26313D is 4.65:1 on the wash and 11.26:1 on the ground, so one token holds for both surfaces
               the light theme draws text on. The night pair was measured the same way: #9FB2C8 on #070B12 is
               9.08:1 and is unchanged. */
            textDim = Color.parseColor("#26313D");
            accentInk = Color.parseColor("#FFFFFF");
            line = Color.parseColor("#D3DAE6");
        }
        headText = LOOK_B ? Color.parseColor("#EAF2FF") : text;
        headDim = LOOK_B ? Color.parseColor("#B6C4D6") : textDim;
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

    /* a pane of glass: translucent fill, hairline edge, rounded - and in dark it reads as glass because the ground
       behind it is a gradient that moves with the accent */
    GradientDrawable glassPane(int radiusDp, Context c) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(glass);
        d.setCornerRadius(dp(c, radiusDp));
        d.setStroke(dp(c, 1), glassLine);
        return d;
    }

    /* the ground: deep, with the accent glowing from the top-right corner so the pane has something to be glass over */
    /* THE WASH IS A TOKEN NOW, BECAUSE EVERY INK ON THE HEADER IS MEASURED AGAINST IT.
       It used to be the accent at alpha 90 over the ground, whatever the theme: in the light theme that blends
       to a mid-dark wash - measured 2026-12-23 at (84,101,124) on the rooms screen - and every dark ink drawn on
       it failed: the title 2.76:1, the back arrow 1.18:1, the subtitle 1.92:1 before it was darkened. The accent
       walks six colours, so the wash's darkness moved with the accent and no ink could be chosen once.
       The alpha is now part of the palette and chosen per theme so the wash stays light enough for the theme's
       own ink: 26 in the light theme leaves the top around (211,220,233), where #16202C measures about 11:1 and
       the arrow and subtitle hold above 9:1; the night theme keeps 90, because there the ink is light and the
       wash wants to be dark. Every future colour on this header has one surface to be measured against. */
    private static final int WASH_ALPHA_LIGHT = 26;
    private static final int WASH_ALPHA_DARK = 90;

    Drawable groundGlow(Context c) {
        if (LOOK_B) return band();
        int alpha = dark ? WASH_ALPHA_DARK : WASH_ALPHA_LIGHT;
        int top = Color.argb(alpha, Color.red(accent), Color.green(accent), Color.blue(accent));
        GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[] { top, ground, ground });
        return d;
    }

    /* LOOK B'S SURFACE: a dark band at the top that ends above the first card, then the theme's own ground.
       The band is the accent at 35 over the night ground, opaque, so the light ink on it has one colour to
       be measured against whatever accent is passing - the whole reason the wash became a token.
       In the night theme the band and the ground are the same colour, so B and A are the same screen at
       night; the difference B makes is in the day theme, which is the theme the wash failed in. */
    private Drawable band() {
        final int bandSolid = Color.rgb(
                Math.round(BAND_ALPHA / 100f * Color.red(accent) + (1 - BAND_ALPHA / 100f) * 7),
                Math.round(BAND_ALPHA / 100f * Color.green(accent) + (1 - BAND_ALPHA / 100f) * 11),
                Math.round(BAND_ALPHA / 100f * Color.blue(accent) + (1 - BAND_ALPHA / 100f) * 18));
        final int g = ground;
        return new Drawable() {
            private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            @Override public void draw(Canvas cv) {
                Rect b = getBounds();
                paint.setShader(new LinearGradient(b.left, b.top, b.left, b.bottom,
                        new int[] { bandSolid, bandSolid, g, g },
                        new float[] { 0f, 0.13f, 0.22f, 1f }, Shader.TileMode.CLAMP));
                cv.drawRect(b, paint);
            }
            @Override public void setAlpha(int a) { }
            @Override public void setColorFilter(ColorFilter cf) { }
            @Override public int getOpacity() { return PixelFormat.OPAQUE; }
        };
    }
}
