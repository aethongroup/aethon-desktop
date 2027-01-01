package com.aethon.stash;

import java.util.List;
import java.util.Locale;

/**
 * Whether a link is already on its way, so a second tap does not queue the same download twice.
 *
 * Two links are the same download when they point at the same thing in the same format. The same
 * video in another format is a different download and is allowed: people do keep a 1080p and an mp3.
 * A finished or failed task is not in the way either - asking again is how a failed download is
 * retried by hand, and blocking that would be the app arguing with the person.
 */
public final class Dedupe {
    private Dedupe() { }

    /**
     * The link with the noise taken off: the fragment, a trailing slash, the case of the host, and
     * the tracking parameters a site adds when you share from its own app. The path keeps its case,
     * because a path is not case-insensitive.
     */
    public static String normalize(String url) {
        if (url == null) return "";
        String s = url.trim();
        int hash = s.indexOf('#');
        if (hash >= 0) s = s.substring(0, hash);

        int q = s.indexOf('?');
        if (q >= 0) {
            String head = s.substring(0, q);
            String[] parts = s.substring(q + 1).split("&");
            StringBuilder keep = new StringBuilder();
            for (int i = 0; i < parts.length; i++) {
                String p = parts[i];
                if (p.length() == 0) continue;
                String k = p;
                int eq = p.indexOf('=');
                if (eq >= 0) k = p.substring(0, eq);
                k = k.toLowerCase(Locale.ROOT);
                if (k.startsWith("utm_") || k.equals("si") || k.equals("igshid") || k.equals("fbclid")
                        || k.equals("feature") || k.equals("ref") || k.equals("ref_src")) continue;
                if (keep.length() > 0) keep.append('&');
                keep.append(p);
            }
            s = keep.length() > 0 ? head + "?" + keep : head;
        }

        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);

        int scheme = s.indexOf("://");
        if (scheme >= 0) {
            String rest = s.substring(scheme + 3);
            int slash = rest.indexOf('/');
            String host = slash >= 0 ? rest.substring(0, slash) : rest;
            String path = slash >= 0 ? rest.substring(slash) : "";
            s = s.substring(0, scheme + 3) + host.toLowerCase(Locale.ROOT) + path;
        }
        return s;
    }

    /** The id of the task already downloading this link in this format, or null when there is none. */
    public static String match(String url, String format, List<Store.Task> tasks) {
        String want = normalize(url);
        if (want.length() == 0 || tasks == null) return null;
        String f = format == null ? "" : format;
        for (int i = 0; i < tasks.size(); i++) {
            Store.Task t = tasks.get(i);
            if (t == null) continue;
            // A scheduled task counts as on its way: the same link scheduled twice would otherwise become
            // two rows that both fire, and the second one would find the file already written.
            if (t.state != Store.QUEUED && t.state != Store.RUNNING && t.state != Store.SCHEDULED) continue;
            if (!f.equals(t.format == null ? "" : t.format)) continue;
            if (want.equals(normalize(t.url))) return t.id;
        }
        return null;
    }
}
