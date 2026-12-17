package com.aethon.stash;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

public final class UI {
    public static int dp(float v) { return (int) (v * android.content.res.Resources.getSystem().getDisplayMetrics().density + 0.5f); }
    public static int screenW(Context c) { return c.getResources().getDisplayMetrics().widthPixels; }
    public static int screenH(Context c) { return c.getResources().getDisplayMetrics().heightPixels; }

    public static TextView text(Context c, String s, float sizeSp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        t.setLineSpacing(dp(3), 1f);
        return t;
    }

    public static TextView title(Context c, String s) { return text(c, s, 22, Theme.text(), true); }
    public static TextView label(Context c, String s) { return text(c, s, 13, Theme.dim(), false); }

    public static LinearLayout col(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    public static LinearLayout row(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    public static LinearLayout card(Context c) {
        LinearLayout l = col(c);
        l.setBackground(Theme.glass(22, 1f));
        int p = dp(16);
        l.setPadding(p, p, p, p);
        return l;
    }

    public static FrameLayout.LayoutParams matchWrap() { return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); }

    public static LinearLayout.LayoutParams lpm(int h) {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, h);
    }

    public static LinearLayout.LayoutParams lpw(int wDp, int hDp) {
        return new LinearLayout.LayoutParams(wDp < 0 ? wDp : dp(wDp), hDp < 0 ? hDp : dp(hDp));
    }

    public static View spacer(Context c, int hDp) {
        View v = new View(c);
        v.setLayoutParams(lpm(dp(hDp)));
        return v;
    }

    public static View hspacer(Context c, int wDp) {
        View v = new View(c);
        v.setLayoutParams(lpw(wDp, 1));
        return v;
    }

    public static ImageView icon(Context c, int res, int color, int sizeDp) {
        ImageView iv = new ImageView(c);
        iv.setImageResource(res);
        iv.setColorFilter(color);
        iv.setLayoutParams(lpw(sizeDp, sizeDp));
        return iv;
    }

    public static TextView button(Context c, String label, boolean primary) {
        TextView b = text(c, label, 15, primary ? Theme.onAccent() : Theme.text(), true);
        b.setGravity(Gravity.CENTER);
        int ph = dp(18), pv = dp(13);
        b.setPadding(ph, pv, ph, pv);
        if (primary) {
            // The treatment chosen for Al-Hayat Room, in STASH's colours: a diagonal gradient, a real drop
            // shadow, a press that travels down and darkens, and a disabled state that loses both. The face
            // is a state list (Theme.buttonFace), so the colour and the shadow answer the state by
            // themselves; the outline is what gives the shadow a rounded shape to cast.
            b.setBackground(Theme.buttonFace(Style.RADIUS_DP));
            b.setOutlineProvider(roundOutline(Style.RADIUS_DP));
            b.setClipToOutline(true);
            b.setElevation(dp(Style.SHADOW_DP));
            depth(b);
        } else {
            b.setBackground(Theme.glass(16, 0.8f));
        }
        press(b);
        return b;
    }

    /** The rounded outline a primary button's shadow is cast from. */
    static ViewOutlineProvider roundOutline(final int radiusDp) {
        return new ViewOutlineProvider() {
            public void getOutline(View v, android.graphics.Outline o) {
                o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), dp(radiusDp));
            }
        };
    }

    /**
     * The press: the face travels down and its shadow tightens, as the reference does. It returns false so
     * the click still happens - this moves the button, it does not consume the touch.
     */
    static void depth(final View v) {
        final float rest = dp(Style.SHADOW_DP), down = dp(Style.PRESSED_SHADOW_DP);
        v.setOnTouchListener(new View.OnTouchListener() {
            public boolean onTouch(View view, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        view.setElevation(down);
                        view.setTranslationY(dp(Style.PRESS_DEPTH_DP));
                        break;
                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        view.setElevation(rest);
                        view.setTranslationY(0);
                        break;
                    default:
                        break;
                }
                return false;
            }
        });
    }

    public static TextView chip(Context c, String label, boolean on) {
        TextView b = text(c, label, 13, on ? Theme.onAccent() : Theme.text(), on);
        b.setGravity(Gravity.CENTER);
        b.setBackground(on ? Theme.solid(Theme.accent(), 20) : Theme.glass(20, 0.8f));
        b.setPadding(dp(14), dp(8), dp(14), dp(8));
        press(b);
        return b;
    }

    public static void press(View v) {
        if (v.getBackground() == null) return;
        Drawable bg = v.getBackground();
        if (Build.VERSION.SDK_INT >= 21) {
            v.setBackground(new android.graphics.drawable.RippleDrawable(
                    ColorStateList.valueOf(Theme.ripple()), bg, null));
        }
    }

    public static ProgressBar bar(Context c, int heightDp) {
        ProgressBar p = new ProgressBar(c, null, android.R.attr.progressBarStyleHorizontal);
        p.setMax(1000);
        p.setProgressTintList(ColorStateList.valueOf(Theme.accent()));
        p.setProgressBackgroundTintList(ColorStateList.valueOf(Theme.track()));
        p.setLayoutParams(lpm(dp(heightDp)));
        return p;
    }

    public static void insets(final View root) {
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                int top, bottom, left, right;
                if (Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    top = b.top; bottom = b.bottom; left = b.left; right = b.right;
                } else {
                    top = in.getSystemWindowInsetTop(); bottom = in.getSystemWindowInsetBottom();
                    left = in.getSystemWindowInsetLeft(); right = in.getSystemWindowInsetRight();
                }
                v.setPadding(left, top, right, bottom);
                return in;
            }
        });
        root.requestApplyInsets();
    }

    /** First URL on the clipboard, or "" when there is nothing usable. */
    public static String clipboardUrl(Context c) {
        try {
            ClipboardManager cm = (ClipboardManager) c.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip()) return "";
            ClipData cd = cm.getPrimaryClip();
            if (cd == null || cd.getItemCount() == 0) return "";
            String txt = String.valueOf(cd.getItemAt(0).coerceToText(c));
            String url = Site.extract(txt);
            return Site.valid(url) ? url : "";
        } catch (Throwable t) { return ""; }
    }

    /** First-open state: mark, headline, one line, one button that does the thing. */
    public static LinearLayout emptyState(Context c, int iconRes, String title, String line, String btnLabel, final Runnable action) {
        return emptyState(c, iconRes, title, line, btnLabel, null, action);
    }

    /**
     * Same state with a note row under the line, for the one fact a person needs
     * (where files go). It gets its own row and middle-ellipsis so a long custom
     * folder path never pushes the sentence into a fourth line.
     */
    public static LinearLayout emptyState(Context c, int iconRes, String title, String line, String btnLabel, String note, final Runnable action) {
        LinearLayout box = col(c);
        box.setGravity(android.view.Gravity.CENTER_HORIZONTAL);
        int side = dp(24);
        box.setPadding(side, dp(40), side, dp(24));
        box.addView(icon(c, iconRes, Theme.dim(), 44));
        box.addView(spacer(c, 18));
        TextView h = text(c, title, 17, Theme.text(), true);
        h.setGravity(android.view.Gravity.CENTER);
        box.addView(h);
        box.addView(spacer(c, 8));
        TextView l = text(c, line, 13, Theme.dim(), false);
        l.setGravity(android.view.Gravity.CENTER);
        l.setLineSpacing(UI.dp(3), 1f);
        box.addView(l);
        if (note != null && note.length() > 0) {
            box.addView(spacer(c, 10));
            TextView n = text(c, note, 12, Theme.accent(), false);
            n.setGravity(android.view.Gravity.CENTER);
            n.setSingleLine(true);
            n.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
            box.addView(n);
        }
        if (btnLabel != null && btnLabel.length() > 0 && action != null) {
            box.addView(spacer(c, 20));
            TextView b = button(c, btnLabel, true);
            b.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { action.run(); }
            });
            box.addView(b);
        }
        return box;
    }
}
