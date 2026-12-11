package app.ferry;

import android.content.Context;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** The address to read out loud: the hotspot one first, because that is the one that works. */
final class Address {

    static String first(Context c, int port) {
        List<String> ips = new ArrayList<String>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address)) continue;
                    String ip = a.getHostAddress();
                    if (ip.startsWith("127.")) continue;
                    ips.add(ip);
                }
            }
        } catch (Exception e) { return null; }
        Collections.sort(ips, new java.util.Comparator<String>() {
            public int compare(String a, String b) { return rank(a) - rank(b); }
            private int rank(String ip) {
                if (ip.startsWith("192.168.43.")) return 0;
                if (ip.startsWith("192.168.")) return 1;
                if (ip.startsWith("10.")) return 2;
                if (ip.startsWith("172.")) return 3;
                return 4;
            }
        });
        if (ips.isEmpty()) return null;
        return "http://" + ips.get(0) + ":" + port + "/";
    }
}
