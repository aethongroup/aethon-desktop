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
    /* THE FLEET'S THREE, AND NOTHING ELSE ON A PRIMARY ACTION. Main, 2026-12-25: the room's buttons came out teal-green
       (المايك and ابعت), and the trio is fixed - violet #6c5bff, blue #5b8cff, cyan #5bceff. The old six walked mint,
       green, turquoise, sky, grey and purple, so at three of every six steps the primary action was a colour that does
       not belong to this program at all. These are the same three values in HSV: 246/64/100, 222/64/100, 198/64/100.
       The walk still steps one at a time; it steps through three instead of six. */
    static final int[][] SIX = {
        { 246, 64, 100 },  // violet  #6c5bff
        { 222, 64, 100 },  // blue    #5b8cff
        { 198, 64, 100 }   // cyan    #5bceff
    };
    private static int cycleIndex = 0;

    static void step() { cycleIndex = (cycleIndex + 1) % SIX.length; }
    static int index() { return cycleIndex; }
    static String name() {
        String[] n = { "violet", "blue", "cyan" };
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

    /* THE ACTION'S FILL IS A DARKER ACCENT, IN BOTH THEMES, WITH WHITE ON IT. The accent itself is a light
       colour: white on the raw accent measures 3.08:1 on the turquoise, and the night theme's accentInk is
       near-black, which made the one control that should read as pressed read as switched off. At 65% the fill
       holds white at 4.65:1 on the worst of the six accents (grey) and 8.31:1 on the best, in both themes. */
    private static final float ACTION_FILL = 0.65f;

    final boolean dark;
    final int ground, card, text, textDim, accent, accentInk, line, glass, glassLine, glassHi;
    final int actionFill, actionInk;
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
        actionFill = Color.rgb(Math.round(Color.red(accent) * ACTION_FILL),
                Math.round(Color.green(accent) * ACTION_FILL), Math.round(Color.blue(accent) * ACTION_FILL));
        actionInk = Color.WHITE;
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
    /* TWO RADIUS VALUES, BECAUSE THE SCREEN HAD FIVE. Measured 2026-12-23 on the rooms screen: the card was
       drawn at 18, the primary action at 14, the second action at 14, the third at 14, and the two switches at
       12 - every element the same soft rectangle at the same weight, which is the generated look the owner
       named in his own words on 22 December. A surface is 16; a small control is 10; nothing else. */
    static final int RADIUS_SURFACE = 16;
    static final int RADIUS_SMALL = 10;

    private static final int WASH_ALPHA_LIGHT = 26;
    /* THE NIGHT WASH IS THE SAME ALPHA AS THE DAY ONE, BECAUSE 90 WAS NOT DARK. At 90 the band IS the accent -
       measured over the six: (57,161,136) (66,157,101) (57,144,162) (63,113,178) (156,163,172) (154,77,181) -
       and no light ink survives on it: the night subtitle's #9FB2C8 reaches 1.17:1 at its worst, and even a
       #CDD8E6 ink tops out at 3.55. The frame that made this visible (run 51319354321) measured 3.02:1 for the
       subtitle where the band was darkest. At 26 the band is (21,54,52) to (53,25,60) and the inks that are
       already in the palette hold: title 10.64:1 worst, subtitle 5.52:1 worst. Raising the ink cannot fix a
       bright band; the band was the defect. */
    private static final int WASH_ALPHA_DARK = 26;

    Drawable groundGlow(Context c) {
        if (LOOK_B) return band();
        int alpha = dark ? WASH_ALPHA_DARK : WASH_ALPHA_LIGHT;
        /* THE WASH'S TOP STOP IS A COLOUR, NOT A WINDOW SHOWING THROUGH.
           It was Color.argb(alpha, accent) - a translucent colour where a palette value belongs - and a
           translucent stop in a gradient composites against whatever is behind the view, not against the
           ground the gradient ends in. Measured 2026-12-23 on the light theme's own frame (run 51307518976,
           frames-a/1-after-create.png): the top-left corner reads (19,32,30), the title's own glyphs are
           #16202C (22,32,44), and the contrast across the title runs from 1.27:1 at its left to 3.19:1 at
           its right - dark ink on a band that had gone nearly black, on the theme that is supposed to be the
           light one. The subtitle is the same story: 1.24:1 at its left edge.
           Blended against the ground the gradient ends in, the same 26 leaves (188,222,219) for the mint
           accent and #16202C on it is about 11:1, which is what this token was always meant to say. */
        int top = blend(accent, alpha, ground);
        GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[] { top, ground, ground });
        return d;
    }

    /* fg at alpha percent, opaque, over bg. A colour a gradient stop can carry on its own. */
    private static int blend(int fg, int alphaPct, int bg) {
        float a = alphaPct / 100f;
        return Color.rgb(
                Math.round(a * Color.red(fg) + (1 - a) * Color.red(bg)),
                Math.round(a * Color.green(fg) + (1 - a) * Color.green(bg)),
                Math.round(a * Color.blue(fg) + (1 - a) * Color.blue(bg)));
    }

    /* LOOK B'S SURFACE: a dark band at the top that ends above the first card, then the theme's own ground.
       The band is the accent at 35 over the night ground, opaque, so the light ink on it has one colour to
       be measured against whatever accent is passing - the whole reason the wash became a token.
       In the night theme the band and the ground are the same colour, so B and A are the same screen at
       night; the difference B makes is in the day theme, which is the theme the wash failed in. */
    private Drawable band() {
        final int bandSolid = blend(accent, BAND_ALPHA, Color.rgb(7, 11, 18));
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
