package app.sentrix;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Android kills the app when its own package is replaced, and nothing brought it back.
 *
 * Found in LUCID first (77f126311): the update worked, the package moved, and the person was left on the home
 * screen - "reopen: no - 90s of reading, the app was never the resumed activity". His standing rule is that a fix
 * found in one app applies to all of them, so this is the same receiver in this app's own package.
 *
 * ACTION_MY_PACKAGE_REPLACED arrives in the NEW process, so the launch from here is a launch of the new build. A
 * system broadcast reaches a receiver declared exported="false", which is why this one is not exported.
 */
public final class AfterUpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (ctx == null || intent == null) return;
        if (!Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) return;
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        try {
            ctx.startActivity(open);
        } catch (RuntimeException ignored) {
            // A refused background start is a refusal, not a crash: the app stays closed.
        }
    }
}
