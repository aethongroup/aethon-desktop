package com.aethon.stash;

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;

/* A row of chips that wraps instead of hiding its tail.

   The platform chips under the link field were a HorizontalScrollView. At the system font scale 1.3 the row's
   content became wider than the viewport and the last chip ended exactly on the edge, 93 px wide where it was
   138 px at the default scale - a chip with its right side taken off, and nothing on screen saying the row
   scrolls. Measured on the published 1.1.2 on a device, 15 December 2026.

   Five platform names are a set, not a carousel, so they wrap: a second line costs nothing at 1.3 and every
   name stays whole. This is a ViewGroup that measures each child at its own size and lays them out left to
   right, starting a new line when the next one would not fit. Right-to-left is honoured by laying out from the
   right edge when the parent is RTL, so an Arabic or Hebrew page wraps the same way it reads. */
public class Flow extends ViewGroup {

    private final int gapX;
    private final int gapY;

    public Flow(Context c) {
        super(c);
        gapX = UI.dp(6);
        gapY = UI.dp(6);
    }

    @Override
    protected LayoutParams generateDefaultLayoutParams() {
        return new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT);
    }

    @Override
    protected void onMeasure(int widthSpec, int heightSpec) {
        int width = MeasureSpec.getSize(widthSpec);
        int padL = getPaddingLeft(), padR = getPaddingRight();
        int padT = getPaddingTop(), padB = getPaddingBottom();
        int avail = width - padL - padR;
        int x = 0, y = 0, lineH = 0, widest = 0;
        for (int i = 0; i < getChildCount(); i++) {
            View ch = getChildAt(i);
            if (ch.getVisibility() == GONE) continue;
            measureChild(ch, MeasureSpec.makeMeasureSpec(avail, MeasureSpec.AT_MOST), heightSpec);
            int w = ch.getMeasuredWidth();
            int h = ch.getMeasuredHeight();
            if (x > 0 && x + w > avail) { x = 0; y += lineH + gapY; lineH = 0; }
            x += w + gapX;
            if (h > lineH) lineH = h;
            if (x - gapX > widest) widest = x - gapX;
        }
        int total = y + lineH + padT + padB;
        setMeasuredDimension(width, resolveSize(total, heightSpec));
    }

    @Override
    protected void onLayout(boolean changed, int l, int t, int r, int b) {
        boolean rtl = getLayoutDirection() == LAYOUT_DIRECTION_RTL;
        int padL = getPaddingLeft(), padR = getPaddingRight(), padT = getPaddingTop();
        int avail = getWidth() - padL - padR;
        int x = 0, y = padT, lineH = 0;
        for (int i = 0; i < getChildCount(); i++) {
            View ch = getChildAt(i);
            if (ch.getVisibility() == GONE) continue;
            int w = ch.getMeasuredWidth(), h = ch.getMeasuredHeight();
            if (x > 0 && x + w > avail) { x = 0; y += lineH + gapY; lineH = 0; }
            int left = rtl ? (getWidth() - padR - x - w) : (padL + x);
            ch.layout(left, y, left + w, y + h);
            x += w + gapX;
            if (h > lineH) lineH = h;
        }
    }
}
