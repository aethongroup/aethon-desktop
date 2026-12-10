package com.aethon.refgate;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.view.View;
import android.util.Log;

public class MainActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        final long start = SystemClock.uptimeMillis();
        final Handler h = new Handler(Looper.getMainLooper());
        final View fixture = new View(this) {
            final Paint p = new Paint();
            boolean ready;
            boolean first;
            boolean painted;
            @Override protected void onAttachedToWindow() {
                super.onAttachedToWindow();
                h.postDelayed(() -> { ready = true; invalidate(); }, 4000);
            }
            @Override protected void onDraw(Canvas c) {
                int w = getWidth(), ht = getHeight();
                c.drawColor(Color.rgb(18,22,27));
                if (!ready) {
                    p.setColor(Color.rgb(245,197,50));
                    float r = w * 0.296f / 2;
                    c.drawRect(w/2f-r, ht/2f-r, w/2f+r, ht/2f+r, p);
                    if (!first) Log.i("refgate", "firstframe ms=" + (SystemClock.uptimeMillis() - start));
                    first = true;
                } else {
                    for (int i = 0; i < 24; i++) {
                        p.setColor(Color.rgb(10*i, (45+17*i)%256, (100+31*i)%256));
                        c.drawRect(i*w/24f, 0, (i+1)*w/24f, ht, p);
                    }
                    if (!painted) Log.i("refgate", "pagepaint ms=" + (SystemClock.uptimeMillis() - start));
                    painted = true;
                }
            }
        };
        setContentView(fixture);
    }
}
