package com.aethon.lucid;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;

/**
 * The pre-Android-12 starting window, sized at draw time instead of in dp.
 *
 * A layer-list with a bitmap draws the bitmap at its intrinsic dp size, so the mark is a fixed size
 * on every phone while the opening screen's box scales with the short side. On a 360dp phone that is
 * exact, on 390dp the native mark is 7% small and on 411dp 12% small, which is a visible size step at
 * hand-over. This Drawable draws the fill and then the mark inside a square box of round(fraction x
 * the shorter side), contained and never stretched - the same rule the page uses.
 *
 * It is constructed from XML, not from code: a Drawable that needs constructor arguments cannot be
 * inflated, and one set in onCreate is set after the system has already built the starting window,
 * so the person would see the layer-list bitmap and never this. It is referenced as
 * android:windowBackground by AppTheme.NoActionBarLaunch (see res/drawable/splash_mark_window.xml).
 */
public class SplashMarkDrawable extends Drawable {

    /** The page's box: 0.296 of the short side. The same number in the opening screen. */
    private static final float BOX_FRACTION = 0.296f;
    /** This program's fill. */
    private static final int FILL = 0xFF06060D;

    private final Bitmap mark;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final RectF dst = new RectF();

    public SplashMarkDrawable(Context context, AttributeSet attrs) {
        int markRes = attrs == null ? 0
                : attrs.getAttributeResourceValue(
                        "http://schemas.android.com/apk/res/android", "src", 0);
        this.mark = markRes == 0
                ? null
                : BitmapFactory.decodeResource(context.getResources(), markRes);
    }

    @Override
    public void draw(Canvas canvas) {
        Rect bounds = getBounds();
        canvas.drawColor(FILL);
        if (mark == null || mark.getWidth() == 0 || mark.getHeight() == 0) return;
        float box = Math.round(Math.min(bounds.width(), bounds.height()) * BOX_FRACTION);
        float scale = Math.min(box / mark.getWidth(), box / mark.getHeight());
        float w = mark.getWidth() * scale;
        float h = mark.getHeight() * scale;
        float cx = bounds.exactCenterX();
        float cy = bounds.exactCenterY();
        dst.set(cx - w / 2f, cy - h / 2f, cx + w / 2f, cy + h / 2f);
        canvas.drawBitmap(mark, null, dst, paint);
    }

    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
    @Override public void setColorFilter(ColorFilter cf) { paint.setColorFilter(cf); }
    @Override public int getOpacity() { return PixelFormat.OPAQUE; }
}
