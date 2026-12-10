package com.aethon.orion;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.util.ArrayList;
import java.util.List;

/**
 * What this device's kernel says about its processor, as the JSON the shell's Performance panel parses.
 *
 * Why it lives in the wrapper: a page cannot read /sys. The shell asks window.ORION_HOST.perfJson() and
 * prints whatever comes back; a browser tab that is not inside the app gets the honest "a browser tab
 * cannot read the CPU it runs on" line instead. This is the answer for the app.
 *
 * The rule this file is written to: a file this device refuses produces a reason, never a zero. Android's
 * SELinux policy closes some /sys paths to apps and the set varies by vendor and release, so every read
 * below can fail and every failure is carried out as a "why" string the panel prints in place of a number.
 * A zero would read as a measurement; "refused (EACCES)" reads as what happened.
 */
final class Perf {

    private Perf() { }

    private static final String CPU = "/sys/devices/system/cpu";

    /** The whole reading. Never throws: a failure inside a section becomes that section's "why". */
    static String read() {
        StringBuilder b = new StringBuilder(1024);
        b.append('{');
        b.append("\"read_at\":").append(System.currentTimeMillis());
        b.append(",\"cpu\":");
        cpu(b);
        b.append(",\"cpufreq\":");
        cpufreq(b);
        b.append(",\"thermal\":");
        thermal(b);
        b.append('}');
        return b.toString();
    }

    /** online/present masks and the counts behind them. logical_total is the runtime's own number. */
    private static void cpu(StringBuilder b) {
        String online = slurp(new File(CPU, "online"));
        String present = slurp(new File(CPU, "present"));
        int logical;
        try {
            logical = Runtime.getRuntime().availableProcessors();
        } catch (Throwable t) {
            logical = -1;
        }
        b.append('{');
        b.append("\"online\":").append(q(online));
        b.append(",\"present\":").append(q(present));
        b.append(",\"online_count\":").append(online == null ? "null" : String.valueOf(countCpus(online)));
        b.append(",\"present_count\":").append(present == null ? "null" : String.valueOf(countCpus(present)));
        b.append(",\"logical_total\":").append(logical);
        b.append(",\"why\":").append(q(why(new File(CPU, "online"), online)));
        b.append('}');
    }

    /**
     * One entry per processor policy. Android exposes cpufreq through /sys/devices/system/cpu/cpufreq/policyN
     * on every release that has it; the per-CPU directories are the older layout and are used only when the
     * policy directories are absent, so a device is never counted twice.
     */
    private static void cpufreq(StringBuilder b) {
        List<File> dirs = new ArrayList<File>();
        File pol = new File(CPU, "cpufreq");
        File[] kids = pol.listFiles();
        if (kids != null) {
            for (int i = 0; i < kids.length; i++) {
                String n = kids[i].getName();
                if (n != null && n.startsWith("policy") && kids[i].isDirectory()) dirs.add(kids[i]);
            }
        }
        String why = null;
        if (dirs.isEmpty()) {
            File cpuDir = new File(CPU);
            File[] cpus = cpuDir.listFiles();
            if (cpus != null) {
                for (int i = 0; i < cpus.length; i++) {
                    String n = cpus[i].getName();
                    if (n != null && n.startsWith("cpu") && n.length() > 3) {
                        File f = new File(cpus[i], "cpufreq");
                        if (f.isDirectory()) dirs.add(f);
                    }
                }
            }
            if (dirs.isEmpty()) why = why(new File(pol, "policy0"), null);
        }

        b.append("{\"policies\":[");
        for (int i = 0; i < dirs.size(); i++) {
            File d = dirs.get(i);
            if (i > 0) b.append(',');
            String gov = slurp(new File(d, "scaling_governor"));
            String avail = slurp(new File(d, "scaling_available_governors"));
            String cpus = slurp(new File(d, "affected_cpus"));
            if (cpus == null) cpus = slurp(new File(d, "related_cpus"));
            Long hwMax = num(new File(d, "cpuinfo_max_freq"));
            Long setMax = num(new File(d, "scaling_max_freq"));
            Long setMin = num(new File(d, "scaling_min_freq"));
            Long cur = num(new File(d, "scaling_cur_freq"));
            b.append('{');
            b.append("\"name\":").append(q(d.getName()));
            b.append(",\"cpus\":").append(q(cpus));
            b.append(",\"governor\":").append(q(gov));
            b.append(",\"available_governors\":");
            if (avail == null) {
                b.append("null");
            } else {
                String[] parts = avail.trim().split("\\s+");
                b.append('[');
                for (int k = 0; k < parts.length; k++) {
                    if (k > 0) b.append(',');
                    b.append(q(parts[k]));
                }
                b.append(']');
            }
            b.append(",\"cpuinfo_max_khz\":").append(hwMax == null ? "null" : hwMax.toString());
            b.append(",\"scaling_max_khz\":").append(setMax == null ? "null" : setMax.toString());
            b.append(",\"scaling_min_khz\":").append(setMin == null ? "null" : setMin.toString());
            b.append(",\"scaling_cur_khz\":").append(cur == null ? "null" : cur.toString());
            b.append(",\"why\":").append(q(gov == null ? why(new File(d, "scaling_governor"), null) : null));
            b.append('}');
        }
        b.append(']');

        /* Turbo: two kernels, two spellings, and a device may have neither. */
        String boost = slurp(new File(pol, "boost"));
        String noTurbo = slurp(new File(CPU, "intel_pstate/no_turbo"));
        b.append(",\"turbo\":");
        if (boost != null) {
            b.append("1".equals(boost.trim()) ? "true" : "false");
            b.append(",\"turbo_why\":null");
        } else if (noTurbo != null) {
            b.append("0".equals(noTurbo.trim()) ? "true" : "false");
            b.append(",\"turbo_why\":null");
        } else {
            b.append("null,\"turbo_why\":").append(q(why(new File(pol, "boost"), null)));
        }
        b.append(",\"why\":").append(q(why));
        b.append('}');
    }

    /**
     * Thermal zones, as rows that can say they could not be read. Temperatures are not a throttle verdict:
     * a zone at 41 C says nothing about whether the CPU was throttled, so this reports what the kernel
     * exposes and nothing beyond it.
     */
    private static void thermal(StringBuilder b) {
        File root = new File("/sys/class/thermal");
        File[] zones = root.listFiles();
        List<File> found = new ArrayList<File>();
        if (zones != null) {
            for (int i = 0; i < zones.length; i++) {
                String n = zones[i].getName();
                if (n != null && n.startsWith("thermal_zone")) found.add(zones[i]);
            }
        }
        b.append('[');
        for (int i = 0; i < found.size(); i++) {
            File z = found.get(i);
            if (i > 0) b.append(',');
            String type = slurp(new File(z, "type"));
            Long milli = num(new File(z, "temp"));
            b.append('{');
            b.append("\"zone\":").append(q(z.getName()));
            b.append(",\"type\":").append(q(type));
            b.append(",\"temp_c\":").append(milli == null ? "null" : trim1(milli / 1000.0));
            b.append(",\"why\":").append(q(milli == null ? why(new File(z, "temp"), null) : null));
            b.append('}');
        }
        b.append(']');
    }

    /** "0-3,5,7-8" -> 6. A mask this cannot parse counts as unreadable rather than as zero. */
    static int countCpus(String mask) {
        int total = 0;
        String[] parts = mask.trim().split(",");
        for (int i = 0; i < parts.length; i++) {
            String p = parts[i].trim();
            if (p.isEmpty()) continue;
            int dash = p.indexOf('-');
            if (dash > 0) {
                int a = parse(p.substring(0, dash));
                int z = parse(p.substring(dash + 1));
                if (a >= 0 && z >= a) total += z - a + 1;
            } else if (parse(p) >= 0) {
                total += 1;
            }
        }
        return total;
    }

    private static int parse(String s) {
        try {
            return Integer.parseInt(s.trim());
        } catch (Throwable t) {
            return -1;
        }
    }

    /** The whole file, trimmed, or null. A file that exists but cannot be read is still null. */
    static String slurp(File f) {
        BufferedReader r = null;
        try {
            if (f == null || !f.isFile() || !f.canRead()) return null;
            r = new BufferedReader(new FileReader(f), 64);
            String line = r.readLine();
            return line == null ? null : line.trim();
        } catch (Throwable t) {
            return null;
        } finally {
            if (r != null) {
                try { r.close(); } catch (Throwable ignored) { }
            }
        }
    }

    private static Long num(File f) {
        String s = slurp(f);
        if (s == null) return null;
        try {
            return Long.valueOf(Long.parseLong(s.trim()));
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * Why a read produced nothing: absent, refused, or empty. The three are different facts and the panel
     * prints whichever it was, because "no such file" and "this device will not let an app read it" call
     * for different next steps.
     */
    private static String why(File f, String value) {
        if (value != null) return null;
        try {
            if (f == null || !f.exists()) return "absent: " + (f == null ? "no path" : f.getAbsolutePath());
            if (!f.canRead()) return "refused (EACCES): " + f.getAbsolutePath();
            return "empty: " + f.getAbsolutePath();
        } catch (Throwable t) {
            return "unreadable: " + (f == null ? "no path" : f.getAbsolutePath());
        }
    }

    private static String trim1(double d) {
        long r = Math.round(d * 10.0);
        return (r / 10) + "." + Math.abs(r % 10);
    }

    /** JSON string escaping, or null for a Java null. */
    private static String q(String s) {
        if (s == null) return "null";
        StringBuilder b = new StringBuilder(s.length() + 2);
        b.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') {
                b.append('\\').append(c);
            } else if (c < 0x20) {
                b.append(String.format("\\u%04x", (int) c));
            } else {
                b.append(c);
            }
        }
        return b.append('"').toString();
    }
}
