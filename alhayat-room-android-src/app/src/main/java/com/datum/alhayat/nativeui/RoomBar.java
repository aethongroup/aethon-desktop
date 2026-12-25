package com.datum.alhayat.nativeui;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/* THE THIN BAR, ONE COMPONENT, TWO SCREENS.

   Main, 2026-12-25, change B: the room's code section is full screen with a thin bar - the room's name, a live dot, and a
   timer - and the SAME bar goes into the code screen, so the two cannot drift into two different strips that mean the same
   thing. It is a component for that reason and not two copies of a row: a bar built twice is a bar that is fixed once.

   WHAT IT DOES NOT DO: it carries no controls. The code section is the page's own screen and the owner removed our header from
   it once already - the row with نسخ and رجوع was ours, laid over his page, and he asked for it gone. So this is a status
   strip and nothing else: where you are, that the room is live, and how long you have been in it. The way out stays the
   system's back button, which the code screen already handles.

   THE DOT IS THE ROOM'S LIVENESS, AND IT IS HONEST. It is drawn from the same connection state the room screen polls - the bar
   is told whether the room is live and paints the dot in the accent when it is and in the dim text colour when it is not, so a
   dropped room does not keep a cheerful green light on. */
final class RoomBar {
    private final NativeRoot root;
    private final String roomName;
    private LinearLayout bar;
    private View dot;
    private TextView timer;
    private boolean live = true;
    private long startedAt = System.currentTimeMillis();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            paintTimer();
            handler.postDelayed(this, 1000);
        }
    };

    RoomBar(NativeRoot r, String roomName) {
        this.root = r;
        this.roomName = roomName;
    }

    /* the moment the bar was made is the moment the person entered - a timer that starts when the screen does is the only
       one that measures anything a person can check against their own watch */
    RoomBar start() {
        startedAt = System.currentTimeMillis();
        return this;
    }

    View build(final NativeRoot r) {
        Context c = r.act;
        bar = new LinearLayout(c);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        int padH = Palette.dp(c, 14), padV = Palette.dp(c, 6);
        bar.setPadding(padH, padV, padH, padV);

        dot = new View(c);
        int d = Palette.dp(c, 8);
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(d, d);
        dlp.setMarginEnd(Palette.dp(c, 8));
        dot.setLayoutParams(dlp);
        dot.setBackground(r.p.rounded(live ? r.p.accent : r.p.textDim, 4, c));
        dot.setContentDescription(root.t("الغرفة شغالة", "The room is live"));
        bar.addView(dot);

        TextView name = new TextView(c);
        name.setText(roomName);
        name.setTextSize(13f);
        name.setTextColor(r.p.headText);
        name.setSingleLine(true);
        LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        name.setLayoutParams(nlp);
        bar.addView(name);

        timer = new TextView(c);
        timer.setTextSize(12f);
        timer.setTextColor(r.p.headDim);
        timer.setSingleLine(true);
        timer.setText("00:00");
        bar.addView(timer);

        /* a hairline under it, so the strip reads as the top of the screen rather than as floating text */
        LinearLayout wrap = new LinearLayout(c);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.addView(bar);
        View hair = new View(c);
        hair.setBackgroundColor(r.p.line);
        wrap.addView(hair, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Math.max(1, Palette.dp(c, 1))));

        paintTimer();
        handler.postDelayed(tick, 1000);
        return wrap;
    }

    /* the room screen tells the bar what its connection is doing; the dot follows, and so does the sentence behind it */
    void setLive(boolean isLive) {
        live = isLive;
        if (dot != null) {
            dot.setBackground(root.p.rounded(live ? root.p.accent : root.p.textDim, 4, root.act));
            dot.setContentDescription(live ? root.t("الغرفة شغالة", "The room is live") : root.t("الغرفة واقفة", "The room is not connected"));
        }
    }

    /* every caller that leaves the screen calls this: a ticker left running is a timer that keeps counting on a screen
       nobody is looking at, and on a phone it is also a wake-up every second */
    void stop() {
        handler.removeCallbacks(tick);
    }

    private void paintTimer() {
        if (timer == null) return;
        long secs = Math.max(0, (System.currentTimeMillis() - startedAt) / 1000);
        long m = secs / 60, s = secs % 60;
        String text = (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
        timer.setText(text);
    }
}
