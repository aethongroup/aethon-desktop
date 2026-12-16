package com.datum.alhayat.nativeui;

import android.graphics.BitmapFactory;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/* The opening he picked: number 3 without the circle drawn around the mark. The mark starts large and
   faint and settles to its size; الحياة rises from below it a third of a second later. Nothing is drawn
   around the mark, nothing else is on the screen, and it clears on its own.

   It is the app's own view rather than the page's splash, because the native screens have no page: the
   same motion, drawn with Android's own animators, so it behaves the same on every phone. */
final class Splash {
    private static final long MARK_MS = 800;
    private static final long NAME_MS = 620;
    private static final long NAME_DELAY = 300;
    private static final long HOLD_MS = 1250;
    private static final long FADE_MS = 240;

    static void show(final NativeRoot root, final Runnable then) {
        final FrameLayout overlay = new FrameLayout(root.act);
        overlay.setBackgroundColor(root.p.ground);
        overlay.setClickable(true);   /* nothing behind it can be pressed while it is up */

        LinearLayout centre = new LinearLayout(root.act);
        centre.setOrientation(LinearLayout.VERTICAL);
        centre.setGravity(Gravity.CENTER_HORIZONTAL);
        FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.gravity = Gravity.CENTER;
        overlay.addView(centre, clp);

        final ImageView mark = new ImageView(root.act);
        try {
            mark.setImageBitmap(BitmapFactory.decodeStream(
                    root.act.getAssets().open("brand/alhayat-centre.png")));
        } catch (Exception e) {
            /* no mark: the opening still runs, it just has nothing to show - never a fake shape */
        }
        int size = Palette.dp(root.act, 74);
        LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(size, size);
        mlp.gravity = Gravity.CENTER_HORIZONTAL;
        mlp.bottomMargin = Palette.dp(root.act, 16);
        centre.addView(mark, mlp);

        final TextView name = new TextView(root.act);
        /* the brand name, in the language it is a name in. It is not translated: he picked الحياة, and
           an English-locale phone must not turn the opening into a different picture. */
        name.setText("الحياة");
        name.setTextSize(34f);
        name.setTypeface(name.getTypeface(), android.graphics.Typeface.BOLD);
        name.setTextColor(root.p.text);
        name.setGravity(Gravity.CENTER_HORIZONTAL);
        centre.addView(name, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        /* the mark: 1.34x and faint, settling to its size */
        mark.setScaleX(1.34f);
        mark.setScaleY(1.34f);
        mark.setAlpha(0.15f);
        mark.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(MARK_MS)
                .setInterpolator(new DecelerateInterpolator(1.6f)).start();

        /* the name: from below the line it will sit on, a third of a second later */
        name.setAlpha(0f);
        name.setTranslationY(Palette.dp(root.act, 44));
        name.animate().alpha(1f).translationY(0f).setStartDelay(NAME_DELAY).setDuration(NAME_MS)
                .setInterpolator(new DecelerateInterpolator(1.4f)).start();

        root.addView(overlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        overlay.postDelayed(new Runnable() {
            @Override public void run() {
                overlay.animate().alpha(0f).setDuration(FADE_MS).withEndAction(new Runnable() {
                    @Override public void run() {
                        root.removeView(overlay);
                        if (then != null) then.run();
                    }
                }).start();
            }
        }, HOLD_MS);
    }

    private Splash() { }
}
