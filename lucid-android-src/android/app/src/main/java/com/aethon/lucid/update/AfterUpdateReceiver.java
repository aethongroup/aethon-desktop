package com.aethon.lucid.update;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Android kills the app when its own package is replaced, and nothing brought it back.
 *
 * Measured on the glass on 14 December (run 49377566690): the update itself worked - the package went from
 * 1.10.41 to 1.10.44 from inside the app - and the verdict's other line read "reopen: no - 90s of reading,
 * the app was never the resumed activity". So the bytes moved and the person was left looking at their home
 * screen, which is the half of the promise they can actually see. There was no relaunch path anywhere in the
 * app: no receiver for the one broadcast Android sends to a package that has just been replaced.
 *
 * This answers that broadcast by opening the app again. A system broadcast reaches a receiver declared
 * exported="false", which is why this one is not exported: only the system may start it.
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
            // A background start Android refuses is a refusal, not a crash: the app stays closed and the
            // next launch is the person's own.
        }
    }
}
