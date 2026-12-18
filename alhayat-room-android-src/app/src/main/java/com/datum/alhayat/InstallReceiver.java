package com.datum.alhayat;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/* The installer tells us how it went. Until this arrives nothing is claimed on screen: "installed"
   is only ever said here, from the system's own status, never from the fact that we asked. */
public class InstallReceiver extends BroadcastReceiver {
    static final String ACTION = "com.datum.alhayat.INSTALL_STATUS";

    @Override public void onReceive(Context c, Intent i) {
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            /* some Android versions hand the install confirmation back to the app to launch */
            Intent confirm = (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { c.startActivity(confirm); } catch (Throwable e) {}
            }
            MainActivity.js("window.__upd&&window.__upd('confirm','')");
            Updater.note("confirm", "", "");
            return;
        }
        if (status == PackageInstaller.STATUS_SUCCESS) {
            MainActivity.js("window.__upd&&window.__upd('installed','')");
            Updater.note("installed", "", "");
        } else {
            String code = codeFor(status, msg);
            /* A CANCELLED INSTALL IS THE PERSON'S CHOICE AND IS NOT RE-OPENED; anything else that failed is
               handed to the file opener, so a phone whose session path cannot commit still has a way to
               install. The status the system gave us is kept in the message either way. */
            boolean opened = !"cancelled".equals(code) && Updater.fallbackOpen(c);
            MainActivity.js("window.__upd&&window.__upd('failed','install','" + code + "')");
            Updater.note("failed", "install", code + (opened ? "+openfile" : ""));
        }
    }

    /* The installer's own words, reduced to the few things a person can act on. A cancelled install
       is not a failure and used to be reported as one, which is how a person who closed the system
       screen got told their update was broken. */
    private static String codeFor(int status, String msg) {
        String m = msg == null ? "" : msg;
        if (m.contains("UPDATE_INCOMPATIBLE") || status == PackageInstaller.STATUS_FAILURE_CONFLICT) return "conflict";
        if (m.contains("INSUFFICIENT_STORAGE") || status == PackageInstaller.STATUS_FAILURE_STORAGE) return "storage";
        if (status == PackageInstaller.STATUS_FAILURE_ABORTED) return "cancelled";
        if (status == PackageInstaller.STATUS_FAILURE_BLOCKED) return "blocked";
        if (status == PackageInstaller.STATUS_FAILURE_INVALID || m.contains("INVALID_APK")) return "invalid";
        if (m.contains("USER_RESTRICTED") || m.contains("VERIFICATION_FAILURE")) return "blocked";
        // No STATUS_FAILURE_TIMEOUT here: the compile SDK is platform 33 and that constant is not in it,
        // so this line failed the 2.7.5 build with "cannot find symbol" after the page and the version
        // had both been proved. The installer's own message is what this function already classifies
        // several cases by, so a timeout is read from the message rather than from a constant that may
        // or may not exist depending on the SDK the runner installs.
        if (m.contains("TIMEOUT") || m.contains("Timeout")) return "net";
        return "status" + status;
    }
}
