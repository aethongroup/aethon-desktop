package com.aethon.stash;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * What a share hands STASH: text that holds a link, or one or more files.
 *
 * Free of Android on purpose. What a share actually contains is the part most likely to differ from
 * one app to the next - a title, a link, a caption, tracking junk - and none of that can be checked
 * on a phone that is not here. The rules that decide what gets fetched live in this class so the
 * tests can run them.
 */
public final class ShareIn {

    /**
     * Query parameters that only describe where a share came from. Removing them is not a guess:
     * none of them select the media, and several make one link look like a different link to the site.
     */
    private static final Set<String> JUNK = new HashSet<String>(Arrays.asList(
            "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "utm_name",
            "utm_brand", "utm_social", "utm_social-type", "utm_source_platform", "utm_creative_format",
            "utm_marketing_tactic",
            "si", "ab_channel",
            "igsh", "igshid", "img_index",
            "fbclid", "mibextid", "mibextid_ljid", "paipv",
            "gclid", "dclid", "msclkid", "ttclid", "twclid", "yclid", "s_kwcid", "wickedid",
            "is_from_webapp", "sender_device", "sender_web_id", "web_id", "share_app_id",
            "share_id", "share_link_id", "share_source", "share_medium", "share_platform", "share_from",
            "feature", "ref", "ref_src", "ref_url", "referrer", "_r", "_t",
            "app", "app_name", "cmpid", "campaign_id", "trk", "trkcampaign",
            "sc_channel", "sc_campaign", "sc_medium", "sc_content", "sc_geo", "sc_country",
            "__twitter_impression", "guccounter", "guce_referrer", "guce_referrer_sig",
            "vero_conv", "vero_id", "oly_anon_id", "oly_enc_id", "rb_clickid", "s_cid",
            "elqtrackid", "elqtrack", "assettype", "assetid", "campaignid"));

    private static final String[] EXT = new String[]{
            "mp4", "mkv", "webm", "mov", "3gp", "m4v", "mp3", "m4a", "opus", "wav", "flac", "aac", "ogg",
            "jpg", "jpeg", "png", "webp", "gif", "heic"};

    private ShareIn() { }

    /** One link with the share-tracking taken off it. Everything that selects the media is kept. */
    public static String clean(String url) {
        if (url == null) return "";
        String u = url.trim();
        if (u.length() == 0) return "";
        String frag = "";
        int h = u.indexOf('#');
        if (h >= 0) { frag = u.substring(h); u = u.substring(0, h); }
        int q = u.indexOf('?');
        if (q < 0) return u + frag;
        String base = u.substring(0, q);
        StringBuilder keep = new StringBuilder();
        String[] parts = u.substring(q + 1).split("&");
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i];
            if (part.length() == 0) continue;
            int eq = part.indexOf('=');
            String name = (eq < 0 ? part : part.substring(0, eq)).toLowerCase(Locale.US);
            if (JUNK.contains(name)) continue;
            if (keep.length() > 0) keep.append('&');
            keep.append(part);
        }
        return keep.length() == 0 ? base + frag : base + "?" + keep + frag;
    }

    /** The first real link in whatever arrived, or "" when the share carried none. */
    public static String pick(String text) {
        List<String> all = Site.extractAll(text);
        for (int i = 0; i < all.size(); i++) {
            String c = clean(all.get(i));
            if (Site.valid(c)) return c;
        }
        return "";
    }

    /** Every distinct link in the text, cleaned, in the order they appear: a share of several posts is a batch. */
    public static List<String> pickAll(String text) {
        List<String> out = new ArrayList<String>();
        List<String> all = Site.extractAll(text);
        for (int i = 0; i < all.size(); i++) {
            String c = clean(all.get(i));
            if (Site.valid(c) && !out.contains(c)) out.add(c);
        }
        return out;
    }

    /** A shared file is copied as it is; only the kinds STASH can hold are worth copying. */
    public static boolean isMedia(String mime) {
        if (mime == null) return false;
        String m = mime.toLowerCase(Locale.US);
        return m.startsWith("video/") || m.startsWith("audio/") || m.startsWith("image/");
    }

    /** The name to save a shared file under: what the sharing app called it, else the type, never empty. */
    public static String fileName(String displayName, String mime, long now) {
        String name = displayName == null ? "" : displayName.trim();
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        if (slash >= 0) name = name.substring(slash + 1);
        String ext = "";
        int dot = name.lastIndexOf('.');
        if (dot > 0 && dot < name.length() - 1) {
            String tail = name.substring(dot + 1).toLowerCase(Locale.US);
            if (isExt(tail)) { ext = tail; name = name.substring(0, dot); }
        }
        if (ext.length() == 0) ext = extFor(mime);
        // Nothing was named, so there is nothing to clean: NameCleaner turns an empty name into
        // "video", which would save a shared song as video.mp3.
        String base = name.trim().length() == 0 ? "" : NameCleaner.clean(name);
        if (base.length() == 0) base = "shared-" + now;
        return base + "." + ext;
    }

    /** A name nothing else in the folder is using, so a second share never overwrites the first. */
    public static String unique(File dir, String name) {
        if (dir == null || name == null || name.length() == 0) return name;
        if (!new File(dir, name).exists()) return name;
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        for (int n = 2; n < 1000; n++) {
            String cand = base + " (" + n + ")" + ext;
            if (!new File(dir, cand).exists()) return cand;
        }
        return base + "-" + System.currentTimeMillis() + ext;
    }

    private static boolean isExt(String t) {
        for (int i = 0; i < EXT.length; i++) if (EXT[i].equals(t)) return true;
        return false;
    }

    private static String extFor(String mime) {
        String m = mime == null ? "" : mime.toLowerCase(Locale.US);
        if (m.equals("video/quicktime")) return "mov";
        if (m.startsWith("video/")) return "mp4";
        if (m.equals("audio/mpeg")) return "mp3";
        if (m.startsWith("audio/")) return "m4a";
        if (m.equals("image/png")) return "png";
        if (m.equals("image/webp")) return "webp";
        if (m.startsWith("image/")) return "jpg";
        return "bin";
    }
}
