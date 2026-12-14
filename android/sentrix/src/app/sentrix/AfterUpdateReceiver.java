package app.sentrix;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/* Android kills the app when its package is replaced. Until 2026-12-14 nothing in this tree listened for
 * ACTION_MY_PACKAGE_REPLACED, so a self-update ended with the bytes moved and the app closed: the person
 * sees the update happen and then nothing. The system sends that broadcast to the app whose package was
 * replaced, so this answers by starting the app again - and if the start is refused (a background-activity
 * restriction, a device that will not allow it), it stays quiet rather than crashing, because an app that
 * is closed is exactly where the person already was. */
public final class AfterUpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        try {
            Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            if (launch == null) return;
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(launch);
        } catch (Throwable refused) {
            // A refused start leaves the app closed, which is where it was. Nothing to report to anyone.
        }
    }
}
