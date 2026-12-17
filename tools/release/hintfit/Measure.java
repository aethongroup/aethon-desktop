package app.hintfit;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.TypedValue;

/**
 * Measures the STASH hint's laid-out width on the device, at the text size the app gives it, with the device's
 * own font scale applied. Nothing is modelled here: the typeface, the size in px and the font scale are the
 * device's, and the strings are the app's own, read out of the assets of the build under test.
 *
 * It is not the app's own draw. The hint wraps to four lines, so what this reports is the width the string
 * would take on one line; the field width comes from the app's own EditText bounds in the same run, and the
 * pair is what says how many lines the hint needs.
 */
public class Measure extends Activity {
    // Filled at build time from the shipped assets: {"ml", "..."}, ...
    static final String[][] HINTS = {};

    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Configuration c = getResources().getConfiguration();
        DisplayMetrics m = getResources().getDisplayMetrics();
        float sizePx = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 15, m);
        Paint p = new Paint();
        p.setTypeface(Typeface.DEFAULT);
        p.setTextSize(sizePx);
        p.setAntiAlias(true);
        Log.d("HINTFIT", "fontScale=" + c.fontScale + " density=" + m.density + " scaledDensity=" + m.scaledDensity
                + " textSizePx=" + sizePx + " typeface=" + p.getTypeface());
        for (String[] h : HINTS) {
            float w = p.measureText(h[1]);
            Log.d("HINTFIT", "locale=" + h[0] + " widthPx=" + Math.round(w) + " chars=" + h[1].length());
        }
        finish();
    }
}
