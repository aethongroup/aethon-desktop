package com.datum.reopenprobe;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;

/** The probe's one screen. It says which version is running, so the person (and the harness) can see that
 *  the package was replaced, and it takes the update notice away the moment it is actually in front - the
 *  same rule a product follows, and the only proof that a notice was needed. */
public class MainActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Log.i("ReopenProbe", "onCreate version=" + Probe.VERSION + " mode=" + Probe.MODE);
        TextView t = new TextView(this);
        t.setText("reopen probe " + Probe.VERSION + " mode=" + Probe.MODE);
        setContentView(t);
    }

    @Override protected void onResume() {
        super.onResume();
        Log.i("ReopenProbe", "onResume version=" + Probe.VERSION + " mode=" + Probe.MODE);
        AfterUpdateReceiver.clear(this);
    }
}
