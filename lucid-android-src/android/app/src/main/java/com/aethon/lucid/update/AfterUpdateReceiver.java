package com.aethon.lucid.update;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * What LUCID is told when its own package is replaced, and everything it does about it: writes it down.
 *
 * It starts nothing and it posts nothing, and both of those are measured rather than assumed. On 2026-12-15
 * the reopen probe (run 49538606922) put four builds of one app on real guests, one behaviour apart:
 *   - start: the system refused it - "Abort background activity starts from 10174", the app's own uid - and
 *     the app did not come back. That is what this receiver used to do.
 *   - full-screen intent: with the notice permission granted it degraded to a notice in the shade, and with
 *     the permission refused it produced nothing at all. Either way the app did not reopen by itself.
 *   - nothing: identical to start, minus a refusal in the log.
 * And the fleet run of the same day (49538381114) measured every product's published build doing exactly
 * that: did-not-come-back, refused, naming the app's own uid.
 *
 * A notice was this receiver's second route. The owner of these apps has ruled that nothing of ours sits in
 * the shade ("no program of ours keeps running in the background or shows up in the notifications",
 * 2026-12-11), so the notice is gone too. What is left is the shape Al-Hayat already had and measured: the
 * person opens the app, and the app says which version it is now (UpdateAnnouncer, from MainActivity.onResume).
 *
 * This receiver stays for one reason: so the system's side of an update is in the log where a harness can
 * read it, and so anything LUCID needs to do on a replacement has one honest place to live.
 */
public final class AfterUpdateReceiver extends BroadcastReceiver {

    private static final String TAG = "LUCID";

    @Override public void onReceive(Context ctx, Intent intent) {
        String action = intent == null ? "" : String.valueOf(intent.getAction());
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Log.i(TAG, "package-replaced delivered to " + (ctx == null ? "<no context>" : ctx.getPackageName()));
        } else {
            Log.i(TAG, "unrelated action=" + action);
        }
    }
}
