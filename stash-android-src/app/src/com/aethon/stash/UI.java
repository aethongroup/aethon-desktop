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
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.TextPaint;
import android.text.style.AbsoluteSizeSpan;
import android.widget.EditText;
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
        b.setBackground(primary ? Theme.solid(Theme.accent(), 16) : Theme.glass(16, 0.8f));
        int ph = dp(18), pv = dp(13);
        b.setPadding(ph, pv, ph, pv);
        press(b);
        return b;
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

    /** A hint that fits the field instead of being cut in half.
     *
     * Measured on the first-screen sweep, 15 Dec, on the 804 px window: the English hint read
     * "Link from YouTube, TikTok, Instagram, Facebook or S" - the last word cut at the field edge - because a
     * single-line EditText clips its hint and nothing guarantees a locale is short enough (the German and
     * Greek hints are longer than the English one). The hint is the first sentence a new user reads, so it is
     * not allowed to be half a sentence.
     *
     * The hint is measured with the field's own paint at the field's own text size and stepped down in half
     * points only if it does not fit, to a floor of 9sp. No word is dropped and the field's text size,
     * colours, padding and box are untouched; on a wide window nothing changes at all. The chosen size is kept
     * in the view's tag so a second layout pass does not re-run the fit and re-measure forever.
     *
     * Measured on the device, 15 Dec, 804 px window, all 98 locales that carry the hint: at a floor of 11sp
     * seven still clipped there - Hungarian 994 px, Greek 978, Tamil 1008, Malayalam 1098, Armenian 922,
     * Georgian 1034, isiZulu 937, against 912 px available - so the floor was the defect, not the copy.
     * Malayalam is the widest and needs 9.1sp, which is why the floor is 9sp: the smallest size that lets every
     * locale show its whole sentence on the narrowest window we ship.
     */
    public static void fitHint(final EditText in, final String hint) {
        in.setHint(hint);
        in.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            public void onLayoutChange(View v, int left, int top, int right, int bottom, int ol, int ot, int or, int ob) {
                int avail = in.getWidth() - in.getPaddingLeft() - in.getPaddingRight();
                if (avail <= 0) return;
                float density = in.getResources().getDisplayMetrics().scaledDensity;
                float own = in.getTextSize();
                TextPaint p = new TextPaint(in.getPaint());
                float px = own;
                while (px > 9f * density) {
                    p.setTextSize(px);
                    if (p.measureText(hint) <= avail) break;
                    px -= 0.5f * density;
                }
                if (px > own) px = own;
                if (in.getTag() != null && in.getTag() instanceof Integer && ((Integer) in.getTag()).intValue() == Math.round(px)) return;
                in.setTag(Integer.valueOf(Math.round(px)));
                if (px >= own - 0.01f) { in.setHint(hint); }
                else {
                    SpannableString ss = new SpannableString(hint);
                    ss.setSpan(new AbsoluteSizeSpan(Math.round(px), false), 0, hint.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    in.setHint(ss);
                }
                reportEveryHint(in, avail, density, own);
            }
        });
    }

    /** Debug builds only: every locale's hint, measured on this device at this field's width.
     *
     * The fix above only proves the locale that happens to be showing. The German and Greek hints are longer
     * than the English one, and the honest question is not "does English fit" but "does any of them clip at the
     * 11sp floor on the narrowest window we ship". This measures all of them with the field's own paint on the
     * device and writes one line per locale to the STASH log, which the smoke run already captures in full.
     * It renders nothing and changes no view: a diagnostic that only speaks.
     */
    private static boolean hintReported = false;

    private static void reportEveryHint(EditText in, int avail, float density, float own) {
        try {
            if (hintReported) return;
            if ((in.getContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) return;
            hintReported = true;
            TextPaint p = new TextPaint(in.getPaint());
            // Android sets text size in sp, and a person can raise the system font size: the same 15sp field
            // becomes 15 x scaledDensity x fontScale pixels. So the same fit is asked at the system's largest
            // setting and past it, from the same paint on the same field, rather than assumed to hold.
            // 1.0 is the default, 1.3 is Android's Largest, 2.0 is past the setting on most builds and is
            // recorded here for the case an OEM allows it.
            float[] scales = new float[]{1f, 1.3f, 2f};
            for (int si = 0; si < scales.length; si++) {
                float scale = scales[si];
                float ownS = own * scale;
                float floorPx = 9f * density * scale;
                for (String[] lang : L10n.LANGS) {
                    String hint = L10n.load(in.getContext(), lang[0]).getProperty("home.paste_hint");
                    if (hint == null || hint.length() == 0) hint = L10n.load(in.getContext(), "en").getProperty("home.paste_hint");
                    float px = ownS;
                    while (px > floorPx) {
                        p.setTextSize(px);
                        if (p.measureText(hint) <= avail) break;
                        px -= 0.5f * density * scale;
                    }
                    p.setTextSize(px);
                    float measured = p.measureText(hint);
                    boolean fits = measured <= avail;
                    android.util.Log.d("STASH", "hint fit " + lang[0] + " @font" + scale + ": " + (Math.round(px / (density * scale) * 10f) / 10f) + "sp of " + (Math.round(ownS / (density * scale) * 10f) / 10f) + "sp, measured " + Math.round(measured) + "px of " + avail + "px - " + (fits ? "FITS" : "CLIPPED-AT-FLOOR"));
                }
            }
        } catch (Throwable t) {
            android.util.Log.d("STASH", "hint fit report could not run: " + t);
        }
    }
}
