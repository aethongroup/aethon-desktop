package com.aethon.almahdy;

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

/**
 * The pre-Android-12 starting window, sized at draw time instead of in dp.
 *
 * A layer-list with a bitmap draws the bitmap at its intrinsic dp size, so the mark is a fixed
 * size on every phone while the opening screen's box scales with the short side. On a 360dp phone
 * that is exact, on 390dp the native mark is 7% small and on 411dp 12% small, which is a visible
 * size step at hand-over. This Drawable draws the fill and then the mark inside a square box of
 * round(`fraction` x the shorter side), rounded exactly as the page rounds it, contained and never stretched - the same rule the page uses - so
 * the hand-over is exact on any screen.
 *
 * Use it for the pre-12 window background:
 *
 *     if (Build.VERSION.SDK_INT < 31) {
 *         getWindow().setBackgroundDrawable(
 *             new SplashMarkDrawable(this, R.drawable.splash_mark, 0xFF06070d, 0.296f));
 *     }
 *
 * On Android 12 and above the platform draws the system splash in its own 288dp box, so nothing
 * here applies; res/values-v31/styles.xml is used instead and its tolerance is stated in the README.
 *
 * Replace 0xFF06070d with this program's fill and keep 0.296f as it is - the box is the same for
 * every program; only the mark's own bitmap and the fill differ.
 */
public class SplashMarkDrawable extends Drawable {

    private final Bitmap mark;
    private final int fill;
    private final float fraction;
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    private final RectF dst = new RectF();

    public SplashMarkDrawable(Context context, int markRes, int fillColor, float fraction) {
        this.mark = BitmapFactory.decodeResource(context.getResources(), markRes);
        this.fill = fillColor;
        this.fraction = fraction;
    }

    @Override
    public void draw(Canvas canvas) {
        Rect bounds = getBounds();
        canvas.drawColor(fill);
        if (mark == null || mark.getWidth() == 0 || mark.getHeight() == 0) return;
        float box = Math.round(Math.min(bounds.width(), bounds.height()) * fraction);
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
