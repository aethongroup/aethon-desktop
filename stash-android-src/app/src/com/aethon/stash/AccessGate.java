package com.aethon.stash;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Environment;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * The Android side of {@link Access}: read the real grant, ask for it, and draw the card that explains a
 * refusal. The decisions are in Access, where a JVM test proves them; this file only moves values between
 * the platform and that state machine.
 */
public final class AccessGate {
    private AccessGate() { }

    /** The request code for the runtime dialog, below 30. 12 is the notification ask in MainActivity. */
    public static final int REQ = 13;

    /** Whether this build declares a permission. A Play variant without all-files can never ask for it. */
    static boolean declared(Context c, String perm) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_PERMISSIONS);
            String[] req = pi.requestedPermissions;
            if (req != null) for (int i = 0; i < req.length; i++) if (perm.equals(req[i])) return true;
        } catch (Throwable t) {
            // A manifest that cannot be read is not a grant. The card says the folder cannot be read rather
            // than pretending it can, and this line is how the next reader finds out which case it was.
            Diag.w("the manifest's permissions could not be read, so folder access is treated as absent", t);
        }
        return false;
    }

    public static int state(MainActivity a) {
        int sdk = Build.VERSION.SDK_INT;
        if (sdk < 23) return Access.GRANTED;
        boolean asked = Prefs.askedAllFiles(a);
        if (Access.needsAllFiles(sdk)) {
            if (!declared(a, Manifest.permission.MANAGE_EXTERNAL_STORAGE)) return Access.UNAVAILABLE;
            boolean all = false;
            try { all = Environment.isExternalStorageManager(); }
            catch (Throwable t) { Diag.w("the all-files grant could not be read", t); }
            return Access.state(sdk, all, false, asked, true);
        }
        boolean media = false;
        try {
            media = a.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
        } catch (Throwable t) { Diag.w("the storage grant could not be read", t); }
        boolean canAsk = !asked || a.shouldShowRequestPermissionRationale(Manifest.permission.READ_EXTERNAL_STORAGE);
        return Access.state(sdk, false, media, asked, canAsk);
    }

    /** The ask, recorded before it happens so a return without the grant is read as an answer. */
    public static void ask(MainActivity a) {
        Prefs.askedAllFiles(a, true);
        int sdk = Build.VERSION.SDK_INT;
        if (Access.needsAllFiles(sdk)) { SettingsScreen.requestAllFiles(a); return; }
        if (sdk >= 23) {
            String[] perms = Access.runtimePermissions(sdk);
            if (perms.length > 0) a.requestPermissions(perms, REQ);
        }
    }

    /** The card: what is wrong, what it costs, and one control. Null when the folder is readable. */
    public static View card(final MainActivity a, int state) {
        String title = Access.titleKey(state), body = Access.bodyKey(state), button = Access.buttonKey(state);
        if (title.length() == 0) return null;
        LinearLayout card = UI.card(a);
        card.addView(UI.text(a, L10n.t(title), 14, Theme.text(), true));
        card.addView(UI.spacer(a, 6));
        TextView sub = UI.text(a, L10n.t(body), 12, Theme.dim(), false);
        card.addView(sub);
        if (button.length() > 0) {
            card.addView(UI.spacer(a, 10));
            TextView b = UI.button(a, L10n.t(button), true);
            b.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) { ask(a); }
            });
            card.addView(b);
        }
        return card;
    }
}
