package dev.aethongroup.prism;
PACKAGE_DECLARATION_REQUIRED
import android.content.Context;
import android.content.res.Resources;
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

/**
 * The pre-Android-12 starting window, sized at draw time instead of in dp.
 *
 * A layer-list with a bitmap draws the bitmap at its intrinsic dp size, so the mark is a fixed size
 * on every phone while the opening screen's box scales with the short side. On a 360dp phone that is
 * exact, on 390dp the native mark is about 7% small and on 411dp about 12% small, which is a visible
 * size step at hand-over. This Drawable paints the fill and then the mark inside a square box of
 * round(fraction x the shorter side), rounded exactly as the page rounds it, contained and never
 * stretched, so the hand-over is exact on any screen.
 *
 * TWO WAYS TO USE IT. ONLY THE FIRST ONE WORKS FOR THE STARTING WINDOW.
 *
 * 1. From XML, which the system inflates before your activity exists. This is the one that puts the
 *    drawable in the starting window. Put this in res/drawable/launch_background.xml, with the
 *    class attribute naming this class in your own package:
 *
 *        <drawable class="app.yourname.SplashMarkDrawable"
 *            xmlns:android="http://schemas.android.com/apk/res/android"
 *            android:src="@drawable/splash_mark"
 *            fillColor="#06070d"
 *            fraction="0.296" />
 *
 *    then set that drawable as the window background of the theme your manifest names:
 *
 *        <item name="android:windowBackground">@drawable/launch_background</item>
 *
 * 2. From code, new SplashMarkDrawable(context, R.drawable.splash_mark, 0xFF06070d, 0.296f), passed
 *    to getWindow().setBackgroundDrawable(). This is NOT the starting window: by the time onCreate
 *    runs the system has already built and shown the starting window, so on this path the person
 *    still sees whatever the theme's windowBackground was first. Use it only if you set the theme's
 *    windowBackground to the same thing as well.
 *
 * On Android 12 and above the platform draws the system splash in its own 288dp box, so neither path
 * applies; res/values-v31/styles.xml is used instead and its tolerance is stated in the README.
 *
 * Keep fraction at 0.296 for every program; only the mark bitmap and the fill differ.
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

    /** The constructor XML and the starting window need. Reads android:src, fillColor and fraction. */
    public SplashMarkDrawable(Context context, AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public SplashMarkDrawable(Context context, AttributeSet attrs, int defStyleAttr) {
        Resources res = context.getResources();
        if (attrs != null) {
            int src = attrs.getAttributeResourceValue(ANDROID_NS, "src", 0);
            if (src != 0) mark = BitmapFactory.decodeResource(res, src);
            String fillStr = attrs.getAttributeValue(null, "fillColor");
            if (fillStr != null) {
                try { fill = Color.parseColor(fillStr); } catch (Exception ignored) { }
            }
            fraction = attrs.getAttributeFloatValue(null, "fraction", DEFAULT_FRACTION);
        }
    }

    /** The programmatic constructor. Not the starting window - see the class comment. */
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
