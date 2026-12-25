package com.datum.alhayat.nativeui;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/* THE ONE SCREEN THAT IS NOT THE PAGE, AND IT IS STILL THE PAGE'S DESIGN.

   The app is the page now: the page inside the APK is the app's first screen, its navigation and its lessons. There
   is exactly one case where it cannot be shown - the package cannot read its own bundled assets - and a student who
   opens that should be told so in the design he approved, with the retry, rather than shown a browser's error page or
   a second composition drawn for Android.

   So this draws the same ground, the same glass card, the same accent action and the same type scale as the page, and
   nothing else: one line that says what happened, one that says what to do, and one control. It holds no navigation
   and it never becomes a screen a student can land on by choice - the only way in is the catch that calls it. */
public final class PageUnavailable extends FrameLayout {

    public PageUnavailable(Context c) { this(c, false); }

    /* portHeld: the app could not take its own port back, and a different port would be a different origin - a new
       empty account. That is not a network problem and it is not an unreadable package, so it is not given the same
       words: it says the app could not start, that it will not start as somebody else, and offers the retry. */
    public PageUnavailable(Context c, boolean portHeld) {
        super(c);
        final Palette p = Palette.of(c);
        setBackgroundColor(p.ground);

        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        int pad = Palette.dp(c, 22);
        col.setPadding(pad, pad, pad, pad);

        LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable pane = new GradientDrawable();
        pane.setColor(p.glass);
        pane.setCornerRadius(Palette.dp(c, Palette.RADIUS_SURFACE));
        pane.setStroke(Palette.dp(c, 1), p.glassLine);
        card.setBackground(pane);
        int cp = Palette.dp(c, 20);
        card.setPadding(cp, cp, cp, cp);

        TextView head = new TextView(c);
        head.setText(portHeld ? "البرنامج مش قادر يبدأ" : "البرنامج مش قادر يفتح صفحته");
        head.setTextColor(p.text);
        head.setTextSize(19f);
        head.setTypeface(Typeface.DEFAULT_BOLD);
        head.setGravity(Gravity.START);

        TextView body = new TextView(c);
        body.setText(portHeld
                ? "فيه نسخة تانية من البرنامج لسه شغالة. اقفلها ودوس حاول تاني - البرنامج مش هيفتح بحساب جديد مكان حسابك."
                : "الملفات اللي جوّه النسخة دي مش مقروءة، فالصفحة مش هتفتح. دوس حاول تاني، ولو فضلت واقفة نزّل النسخة تاني.");
        body.setTextColor(p.textDim);
        body.setTextSize(14f);
        body.setLineSpacing(Palette.dp(c, 3), 1f);
        body.setPadding(0, Palette.dp(c, 10), 0, Palette.dp(c, 18));

        TextView en = new TextView(c);
        en.setText(portHeld
                ? "Another copy of the app is still running. Close it and try again - it will not open as a new account in place of yours."
                : "The page this build carries could not be read.");
        en.setTextColor(p.textDim);
        en.setTextSize(12f);
        en.setPadding(0, Palette.dp(c, 12), 0, 0);

        Button retry = new Button(c);
        retry.setText("حاول تاني");
        retry.setAllCaps(false);
        retry.setTextColor(p.actionInk);
        retry.setTextSize(15f);
        GradientDrawable fill = new GradientDrawable();
        fill.setColor(p.actionFill);
        fill.setCornerRadius(Palette.dp(c, Palette.RADIUS_SMALL));
        retry.setBackground(fill);
        retry.setPadding(Palette.dp(c, 18), Palette.dp(c, 10), Palette.dp(c, 18), Palette.dp(c, 10));
        retry.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                /* the retry is a fresh launch of the same activity: it starts the server again, and if the assets are
                   readable this time the page opens and this view is gone */
                ((android.app.Activity) getContext()).recreate();
            }
        });

        card.addView(head);
        card.addView(body);
        card.addView(retry);
        card.addView(en);
        col.addView(card);
        addView(col, new FrameLayout.LayoutParams(
                LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
    }
}
