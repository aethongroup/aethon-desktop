package com.aethon.almahdy;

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
 * The opening screen: the fill, and the mark inside a square box of
 * `fraction` x the shorter side, contained and never stretched - the same rule
 * the page uses.
 *
 * A layer-list with a bitmap draws the bitmap at its intrinsic dp size, so the
 * mark is a fixed size on every phone while the box is a fraction of the short
 * side: exact on a 360 dp phone, about 7% small on 390 dp and 12% small on
 * 411 dp, which is a size step at the hand-over to the page. This draws the box
 * at draw time instead.
 *
 * It has to be inflated from XML to reach the starting window: the system
 * builds that window from the theme before onCreate runs, so a drawable passed
 * to getWindow().setBackgroundDrawable() is never the window the person looks
 * at. The framework makes the instance and then calls inflate(), so this class
 * keeps a no-argument constructor as well as the (Context, AttributeSet) one:
 * a class with only the latter cannot be instantiated by the framework's
 * drawable inflater at all.
 *
 *     res/drawable/launch_background.xml
 *         <drawable class="com.aethon.almahdy.SplashMarkDrawable"
 *             xmlns:android="http://schemas.android.com/apk/res/android"
 *             xmlns:app="http://schemas.android.com/apk/res-auto"
 *             android:src="@drawable/splash_mark"
 *             app:fillColor="@color/splash_bg"
 *             app:fraction="0.296" />
 *
 *     <item name="android:windowBackground">@drawable/launch_background</item>
 */
public class SplashMarkDrawable extends Drawable {

    /** 0.296 of the screen's short side: the box every opening screen draws its mark in. */
    public static final float DEFAULT_FRACTION = 0.296f;

    private static final String ANDROID_NS = "http://schemas.android.com/apk/res/android";

    private Bitmap mark;
    private int fill = 0xfff4efe8;
    private float fraction = DEFAULT_FRACTION;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final RectF dst = new RectF();

    /** What the framework's drawable inflater needs: no arguments, then inflate(). */
    public SplashMarkDrawable() {
    }

    public SplashMarkDrawable(Context context, AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public SplashMarkDrawable(Context context, AttributeSet attrs, int defStyleAttr) {
        readAttributes(context.getResources(), attrs);
    }

    /** The programmatic path. Not the starting window - see the class comment. */
    public SplashMarkDrawable(Context context, int markRes, int fillColor, float fraction) {
        this.mark = BitmapFactory.decodeResource(context.getResources(), markRes);
        this.fill = fillColor;
        this.fraction = fraction;
    }

    private void readAttributes(Resources r, AttributeSet attrs) {
        if (attrs == null) {
            return;
        }
        // android:src is a framework attribute and is a resource reference.
        int src = attrs.getAttributeResourceValue(ANDROID_NS, "src", 0);
        if (src == 0) {
            src = attrs.getAttributeResourceValue(null, "src", 0);
        }
        if (src != 0) {
            mark = BitmapFactory.decodeResource(r, src);
        }
        // fillColor and fraction are this drawable's own. Read them through a
        // TypedArray so @color/splash_bg resolves (and follows the night
        // configuration), and fall back to the literal string form.
        TypedArray a = r.obtainAttributes(attrs, R.styleable.SplashMarkDrawable);
        try {
            fill = a.getColor(R.styleable.SplashMarkDrawable_fillColor, fill);
            fraction = a.getFloat(R.styleable.SplashMarkDrawable_fraction, fraction);
        } finally {
            a.recycle();
        }
        if (attrs.getAttributeValue(null, "fillColor") != null
                && attrs.getAttributeResourceValue(null, "fillColor", 0) == 0) {
            try {
                fill = Color.parseColor(attrs.getAttributeValue(null, "fillColor"));
            } catch (Exception ignored) {
            }
        }
        fraction = attrs.getAttributeFloatValue(null, "fraction", fraction);
    }

    @Override
    public void inflate(Resources r, XmlPullParser parser, AttributeSet attrs)
            throws XmlPullParserException, IOException {
        super.inflate(r, parser, attrs);
        readAttributes(r, attrs);
    }

    @Override
    public void inflate(Resources r, XmlPullParser parser, AttributeSet attrs, Resources.Theme theme)
            throws XmlPullParserException, IOException {
        super.inflate(r, parser, attrs, theme);
        readAttributes(r, attrs);
    }

    @Override
    public void draw(Canvas canvas) {
        Rect bounds = getBounds();
        canvas.drawColor(fill);
        if (mark == null || mark.getWidth() == 0 || mark.getHeight() == 0) {
            return;
        }
        float box = Math.round(Math.min(bounds.width(), bounds.height()) * fraction);
        float scale = Math.min(box / mark.getWidth(), box / mark.getHeight());
        float w = mark.getWidth() * scale;
        float h = mark.getHeight() * scale;
        float cx = bounds.exactCenterX();
        float cy = bounds.exactCenterY();
        dst.set(cx - w / 2f, cy - h / 2f, cx + w / 2f, cy + h / 2f);
        canvas.drawBitmap(mark, null, dst, paint);
    }

    @Override
    public void setAlpha(int alpha) {
        paint.setAlpha(alpha);
    }

    @Override
    public void setColorFilter(ColorFilter cf) {
        paint.setColorFilter(cf);
    }

    @Override
    public int getOpacity() {
        return PixelFormat.OPAQUE;
    }
}
