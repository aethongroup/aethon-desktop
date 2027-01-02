package com.aethon.stash;

import java.io.File;
import java.io.FileInputStream;
import java.security.MessageDigest;

/**
 * The digest {@link Duplicate} asks for: the bytes of one file, read once, hashed.
 *
 * Why this class exists at all: the grouping, the "different sizes are never compared" rule and the
 * keep-the-favourite rule were built and tested in Phase 5, and nothing computed a digest, so no group could
 * ever be confirmed and no screen could offer to delete on one. This is the missing half.
 *
 * Three decisions, each of which is about not claiming something that was not measured:
 *
 * 1. A digest means the whole file was read. There is no "hash the first 64 KB" mode, because two files that
 *    agree for 64 KB and differ afterwards would then be called the same file, and the screen would offer to
 *    delete one of them.
 * 2. A file larger than the byte budget is refused rather than sampled. Refusing returns null, which
 *    {@link Duplicate} already handles by leaving the group unconfirmed and saying the two look alike - the
 *    honest answer for a file this run decided not to read.
 * 3. A file that cannot be read is refused for the same reason: a missing file, a permission, a bad sector.
 *    The group stays a suspicion, which is what it is.
 *
 * No Android type appears here, so the tests drive it on a plain JVM with real files in a temporary folder.
 */
public final class FileDigest implements Duplicate.Hash {
    /** Read this many bytes of any one file before refusing it. 0 means no limit. */
    private final long budgetBytes;
    private final byte[] buf = new byte[64 * 1024];

    public FileDigest() { this(0L); }

    public FileDigest(long budgetBytes) { this.budgetBytes = budgetBytes < 0 ? 0 : budgetBytes; }

    /** The digest of one file, or null when it was not read to the end. */
    public String of(String path) {
        if (path == null || path.length() == 0) return null;
        File f = new File(path);
        if (!f.isFile()) return null;
        long size = f.length();
        if (budgetBytes > 0 && size > budgetBytes) return null;
        FileInputStream in = null;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            in = new FileInputStream(f);
            int n;
            long read = 0;
            while ((n = in.read(buf)) > 0) {
                read += n;
                // A file that grew while it was being read is not the file that was measured. Refuse it
                // rather than digest a prefix and call it the whole thing.
                if (budgetBytes > 0 && read > budgetBytes) return null;
                md.update(buf, 0, n);
            }
            // The size can also change downwards between the scan and the read; the digest is still of what
            // was actually read, and the caller compares digests of rows whose sizes already agree.
            return hex(md.digest());
        } catch (Exception e) {
            Diag.w("a file could not be read for duplicate detection: " + path, e);
            return null;
        } finally {
            try { if (in != null) in.close(); } catch (Exception e) { Diag.w("a digest stream would not close: " + path, e); }
        }
    }

    /** Lowercase hex, the form a person can compare by eye and a test can quote. */
    public static String hex(byte[] bytes) {
        if (bytes == null) return "";
        StringBuilder b = new StringBuilder(bytes.length * 2);
        for (int i = 0; i < bytes.length; i++) {
            int v = bytes[i] & 0xff;
            if (v < 16) b.append('0');
            b.append(Integer.toHexString(v));
        }
        return b.toString();
    }

    /** The digest of a string's UTF-8 bytes, which is what the tests pin the vector with. */
    public static String ofBytes(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return hex(md.digest(bytes == null ? new byte[0] : bytes));
        } catch (Exception e) {
            Diag.w("SHA-256 is not available on this runtime", e);
            return "";
        }
    }
}
