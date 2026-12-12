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

    /* The address a person reads out loud has to be the one the other phone can actually reach, and
     * the interface matters as much as the subnet. A phone can hold several at once - Wi-Fi, a
     * hotspot it is running, mobile data, a USB tether, a VPN - and the first one the system lists is
     * not the one that reaches anybody. Measured 2026-12-13: on the emulator this returned 10.0.2.15,
     * which is the emulator's own NAT address on eth0, while wlan0 held 10.0.2.16; both ranked the
     * same and enumeration order decided it. So the interface name is ranked first now, a link-local
     * address is last, and an interface that only exists on an emulator or a container is ranked
     * below every real one. */
    static String first(Context c, int port) {
        List<String> ips = new ArrayList<String>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                String name = ni.getName() == null ? "" : ni.getName();
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address)) continue;
                    String ip = a.getHostAddress();
                    if (ip.startsWith("127.")) continue;
                    if (ip.startsWith("169.254.")) continue;
                    ips.add(name + " " + ip);
                }
            }
        } catch (Exception e) { return null; }
        Collections.sort(ips, new java.util.Comparator<String>() {
            public int compare(String a, String b) { return rank(a) - rank(b); }
            private int rank(String s) {
                int sp = s.indexOf(' ');
                String name = sp > 0 ? s.substring(0, sp) : "";
                String ip = sp > 0 ? s.substring(sp + 1) : s;
                return ifaceRank(name) * 10 + subnetRank(ip);
            }
            private int ifaceRank(String name) {
                // the hotspot a phone runs is the point of this product, so it comes first
                if (name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("softap")) return 0;
                if (name.startsWith("wlan")) return 1;
                if (name.startsWith("eth")) return 2;
                if (name.startsWith("rndis") || name.startsWith("usb")) return 3;
                if (name.startsWith("rmnet") || name.startsWith("ccmni") || name.startsWith("pdp")) return 4;
                if (name.startsWith("tun") || name.startsWith("ppp")) return 6;
                if (name.startsWith("v4-") || name.startsWith("dummy") || name.startsWith("sit")) return 7;
                return 5;
            }
            private int subnetRank(String ip) {
                if (ip.startsWith("192.168.")) return 0;
                if (ip.startsWith("10.")) return 1;
                if (ip.startsWith("172.")) return 2;
                return 3;
            }
        });
        if (ips.isEmpty()) return null;
        String best = ips.get(0);
        int sp = best.indexOf(' ');
        return "http://" + (sp > 0 ? best.substring(sp + 1) : best) + ":" + port + "/";
    }
}
