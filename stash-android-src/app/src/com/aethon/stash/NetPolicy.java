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

    /**
     * Whether the phone had a network at all. This is not the same question as allowed(): that one asks
     * whether the person let downloads run on this connection, and a Wi-Fi-only phone on mobile data is
     * "not allowed" with a perfectly good network. A failure with no network is a network failure, so the
     * diagnostic needs the second question answered separately.
     *
     * When the state cannot be read it answers true: blaming the connection for a failure nobody measured
     * would send a person to fix something that is not broken, and the engine's own words are a better
     * answer than an invented cause.
     */
    public static boolean up(Context c) {
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network n = cm.getActiveNetwork();
            if (n == null) return false;
            NetworkCapabilities nc = cm.getNetworkCapabilities(n);
            if (nc == null) return false;
            return nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Throwable t) {
            return true;
        }
    }
}
