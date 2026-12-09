package com.aethon.omniverse;
import android.content.Context;
import android.content.res.Resources;
import android.content.res.TypedArray;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import org.xmlpull.v1.XmlPullParser;
import org.xmlpull.v1.XmlPullParserException;
import java.io.IOException;

/**
 * The pre-Android-12 starting window, sized at draw time instead of in dp.
 *
 * A layer-list with a bitmap draws the bitmap at its intrinsic dp size, so the mark is a fixed size on
 * every phone while the opening screen's box scales with the short side. This Drawable paints the fill
 * and then the mark inside a square box of round(fraction x the shorter side), rounded exactly as the
 * page rounds it, contained and never stretched, so the hand-over is exact on any screen.
 *
 * THE INFLATER DOES NOT USE THE (Context, AttributeSet) CONSTRUCTOR. A <drawable class="..."> is created
 * with the no-argument constructor, then inflate(Resources, XmlPullParser, AttributeSet, Theme) is
 * called on it. A class with only argument constructors throws NoSuchMethodException when the theme is
 * inflated. All three constructors below are needed: no-arg for the framework, (Context, AttributeSet)
 * for direct construction, and the programmatic one for the case below.
 *
 * 1. From XML, which the system inflates before your activity exists. This is the only path that puts
 *    the drawable in the starting window. res/drawable/launch_background.xml already is that XML:
 *
 *        <drawable class="app.yourname.SplashMarkDrawable"
 *            xmlns:android="http://schemas.android.com/apk/res/android"
 *            android:src="@drawable/splash_mark"
 *            fillColor="@color/splash_bg"
 *            fraction="0.296" />
 *
 *    and the theme your manifest names points its windowBackground at it:
 *
 *        <item name="android:windowBackground">@drawable/launch_background</item>
 *
 *    fillColor takes a colour or a @color reference; the reference is the better choice, because then
 *    values-night/colors.xml decides the night fill and this file never hard-codes a colour.
 *
 * 2. From code, new SplashMarkDrawable(context, R.drawable.splash_mark, 0xFF000000, 0.296f), passed to
 *    getWindow().setBackgroundDrawable(). This is NOT the starting window: by the time onCreate runs the
 *    system has already built and shown the starting window. Use it only if the theme's windowBackground
 *    is set to the same thing as well.
 *
 * On Android 12 and above the platform draws the system splash in its own 288dp box, so neither path
 * applies; res/values-v31/styles.xml is used instead and its tolerance is stated in the README.
 */
public class SplashMarkDrawable extends Drawable {

    /** 0.296 of the screen's short side: the box every AETHON opening screen draws its mark in. */
    public static final float DEFAULT_FRACTION = 0.296f;

    private static final String ANDROID_NS = "http://schemas.android.com/apk/res/android";

    private Bitmap mark;
    private int fill = 0xFF000000;
    private float fraction = DEFAULT_FRACTION;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final RectF dst = new RectF();
    // splash_mark carries a transparent margin so no ink touches the bitmap edge. Measure the box from
    // the ink, or that margin shrinks the mark by its own width.
    private final Rect src = new Rect();

    /** The framework needs this one. It calls inflate() straight after. */
    public SplashMarkDrawable() {
    }

    /** Direct construction from an AttributeSet. */
    public SplashMarkDrawable(Context context, AttributeSet attrs) {
        if (context != null && attrs != null) {
            readAttrs(context.getResources(), attrs, context.getTheme());
        }
    }

    /** Programmatic construction. Not the starting window - see the class comment. */
    public SplashMarkDrawable(Context context, int markRes, int fillColor, float fraction) {
        if (context != null) {
            this.mark = BitmapFactory.decodeResource(context.getResources(), markRes);
            inkBounds(mark, src);
        }
        this.fill = fillColor;
        this.fraction = fraction;
    }

    @Override
    public void inflate(Resources r, XmlPullParser parser, AttributeSet attrs, Resources.Theme theme)
            throws XmlPullParserException, IOException {
        super.inflate(r, parser, attrs, theme);
        readAttrs(r, attrs, theme);
    }

    private void readAttrs(Resources r, AttributeSet attrs, Resources.Theme theme) {
        if (attrs == null) return;
        TypedArray a = r.obtainAttributes(attrs, new int[] { android.R.attr.src });
        try {
            int srcRes = a.getResourceId(0, 0);
            if (srcRes != 0) { mark = BitmapFactory.decodeResource(r, srcRes); inkBounds(mark, src); }
        } finally {
            a.recycle();
        }
        int fillRes = attrs.getAttributeResourceValue(null, "fillColor", 0);
        if (fillRes != 0) {
            fill = (theme != null) ? r.getColor(fillRes, theme) : r.getColor(fillRes);
        } else {
            String fillStr = attrs.getAttributeValue(null, "fillColor");
            if (fillStr != null && fillStr.startsWith("#")) {
                try { fill = Color.parseColor(fillStr); } catch (Exception ignored) { }
            }
        }
        String frac = attrs.getAttributeValue(null, "fraction");
        if (frac != null) {
            try { fraction = Float.parseFloat(frac); } catch (Exception ignored) { }
        }
    }

    /** The smallest rectangle of the bitmap that has any ink in it, in one pass. */
    private static void inkBounds(Bitmap bmp, Rect out) {
        if (bmp == null || bmp.getWidth() == 0 || bmp.getHeight() == 0) { out.setEmpty(); return; }
        int w = bmp.getWidth(), h = bmp.getHeight();
        int[] px = new int[w * h];
        bmp.getPixels(px, 0, w, 0, 0, w, h);
        int left = w, top = h, right = -1, bottom = -1;
        for (int y = 0; y < h; y++) {
            int row = y * w;
            for (int x = 0; x < w; x++) {
                if ((px[row + x] >>> 24) != 0) {
                    if (x < left) left = x;
                    if (x > right) right = x;
                    if (y < top) top = y;
                    if (y > bottom) bottom = y;
                }
            }
        }
        if (right < left || bottom < top) out.set(0, 0, w, h);
        else out.set(left, top, right + 1, bottom + 1);
    }

    @Override
    public void draw(Canvas canvas) {
        Rect bounds = getBounds();
        canvas.drawColor(fill);
        if (mark == null || src.isEmpty()) return;
        float box = Math.round(Math.min(bounds.width(), bounds.height()) * fraction);
        float scale = Math.min(box / src.width(), box / src.height());
        float w = src.width() * scale;
        float h = src.height() * scale;
        float cx = bounds.exactCenterX();
        float cy = bounds.exactCenterY();
        dst.set(cx - w / 2f, cy - h / 2f, cx + w / 2f, cy + h / 2f);
        canvas.drawBitmap(mark, src, dst, paint);
    }

    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
    @Override public void setColorFilter(ColorFilter cf) { paint.setColorFilter(cf); }
    @Override public int getOpacity() { return PixelFormat.OPAQUE; }
}
