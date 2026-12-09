package com.aethon.stash;

import java.io.File;
import java.io.FileInputStream;
import java.security.MessageDigest;

/** Checks an update package before it is handed to the installer. Pure logic, unit-tested. */
public final class Verify {
    public static boolean newer(int remoteCode, int localCode) {
        return remoteCode > localCode;
    }

    public static boolean validHash(String sha) {
        if (sha == null) return false;
        String s = sha.trim();
        if (s.length() != 64) return false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            boolean hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
            if (!hex) return false;
        }
        return true;
    }

    public static String sha256(File f) {
        if (f == null || !f.isFile()) return null;
        FileInputStream in = null;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            in = new FileInputStream(f);
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            byte[] d = md.digest();
            StringBuilder sb = new StringBuilder(64);
            for (int i = 0; i < d.length; i++) {
                int v = d[i] & 0xFF;
                if (v < 16) sb.append('0');
                sb.append(Integer.toHexString(v));
            }
            return sb.toString();
        } catch (Throwable t) {
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Throwable t) { }
        }
    }

    /** Size and hash must both match. A missing or malformed hash is never a pass. */
    public static boolean matches(File f, long expectedSize, String expectedSha) {
        if (f == null || !f.isFile()) return false;
        if (!validHash(expectedSha)) return false;
        if (expectedSize > 0 && f.length() != expectedSize) return false;
        String got = sha256(f);
        return got != null && got.equalsIgnoreCase(expectedSha.trim());
    }
}
