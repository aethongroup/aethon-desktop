package com.aethon.stash;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;

/** Whether the current connection is one the person allowed downloads on. */
public final class NetPolicy {
    /** True when downloads may run now: always, unless Wi-Fi only is on and the connection is not Wi-Fi. */
    public static boolean allowed(Context c) {
        if (!Prefs.wifiOnly(c)) return true;
        return onWifi(c);
    }

    /** Wi-Fi or a wired connection, including a VPN running over one. When the state cannot be read, do not block. */
    public static boolean onWifi(Context c) {
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network n = cm.getActiveNetwork();
            if (n == null) return false;
            NetworkCapabilities nc = cm.getNetworkCapabilities(n);
            if (nc == null) return false;
            return nc.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || nc.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
                    || nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
        } catch (Throwable t) {
            return true;
        }
    }
}
