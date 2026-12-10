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
            return;
        }
        if (status == PackageInstaller.STATUS_SUCCESS) {
            MainActivity.js("window.__upd&&window.__upd('installed','')");
        } else {
            String m = msg == null ? ("status " + status) : msg;
            MainActivity.js("window.__upd&&window.__upd('failed','" + m.replace("'", " ").replace("\n", " ") + "')");
        }
    }
}
