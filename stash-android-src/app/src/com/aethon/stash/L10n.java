package com.aethon.stash;

import android.content.Context;
import android.content.res.Configuration;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.Locale;
import java.util.Properties;

public final class L10n {
    public static final String[][] LANGS = new String[][]{
        {"en","English"},{"ar","العربية"},{"fa","فارسی"},{"ur","اردو"},{"he","עברית"},{"tr","Türkçe"},
        {"fr","Français"},{"de","Deutsch"},{"es","Español"},{"it","Italiano"},{"pt","Português"},{"pt-BR","Português (Brasil)"},
        {"nl","Nederlands"},{"sv","Svenska"},{"no","Norsk"},{"da","Dansk"},{"fi","Suomi"},{"pl","Polski"},
        {"cs","Čeština"},{"sk","Slovenčina"},{"hu","Magyar"},{"ro","Română"},{"bg","Български"},{"el","Ελληνικά"},
        {"ru","Русский"},{"uk","Українська"},{"be","Беларуская"},{"sr","Српски"},{"hr","Hrvatski"},{"bs","Bosanski"},
        {"sl","Slovenščina"},{"mk","Македонски"},{"sq","Shqip"},{"lt","Lietuvių"},{"lv","Latviešu"},{"et","Eesti"},
        {"hi","हिन्दी"},{"bn","বাংলা"},{"pa","ਪੰਜਾਬੀ"},{"gu","ગુજરાતી"},{"mr","मराठी"},{"ta","தமிழ்"},
        {"te","తెలుగు"},{"kn","ಕನ್ನಡ"},{"ml","മലയാളം"},{"si","සිංහල"},{"ne","नेपाली"},{"th","ไทย"},
        {"lo","ລາວ"},{"km","ខ្មែរ"},{"my","မြန်မာ"},{"vi","Tiếng Việt"},{"id","Bahasa Indonesia"},{"ms","Bahasa Melayu"},
        {"tl","Filipino"},{"jv","Basa Jawa"},{"su","Basa Sunda"},{"zh-CN","简体中文"},{"zh-TW","繁體中文"},{"ja","日本語"},
        {"ko","한국어"},{"mn","Монгол"},{"kk","Қазақ"},{"uz","Oʻzbek"},{"ky","Кыргызча"},{"tg","Тоҷикӣ"},
        {"az","Azərbaycan"},{"hy","Հայերեն"},{"ka","ქართული"},{"sw","Kiswahili"},{"am","አማርኛ"},{"ti","ትግርኛ"},
        {"so","Soomaali"},{"ha","Hausa"},{"yo","Yorùbá"},{"ig","Igbo"},{"zu","isiZulu"},{"xh","isiXhosa"},
        {"af","Afrikaans"},{"mg","Malagasy"},{"ny","Chichewa"},{"st","Sesotho"},{"sn","chiShona"},{"rw","Ikinyarwanda"},
        {"lb","Lëtzebuergesch"},{"ga","Gaeilge"},{"cy","Cymraeg"},{"gd","Gàidhlig"},{"is","Íslenska"},{"mt","Malti"},
        {"eu","Euskara"},{"ca","Català"},{"gl","Galego"},{"ht","Kreyòl ayisyen"},{"mi","Māori"},{"sm","Gagana Samoa"},
        {"haw","ʻŌlelo Hawaiʻi"},{"eo","Esperanto"}
    };

    private static Properties cur = new Properties();
    private static Properties en = new Properties();
    private static String code = "en";

    public static int count() { return LANGS.length; }

    /**
     * Test seam: read one pack as the chosen language, with the English pack behind it.
     *
     * A language pack may be missing keys - a translator has not reached them yet - and the app answers with
     * the English sentence rather than a blank. That rule is only worth anything if something exercises it,
     * and on a build machine there is no phone to put a half-translated pack on.
     */
    /**
     * Whether a pack is one a person can read: every key English has is present and filled in, and the pack
     * is not a copy of English. A pack with 120 of 127 keys is not 94% translated, it is not translated, so
     * this is all-or-nothing per key set rather than a percentage - the one thing the number must not do is
     * round up.
     */
    public static boolean countsAsTranslated(Properties pack, Properties english) {
        if (pack == null || english == null || english.isEmpty()) return false;
        int same = 0, keys = 0;
        for (Object k : english.keySet()) {
            keys++;
            String want = english.getProperty((String) k);
            String got = pack.getProperty((String) k);
            if (got == null || got.trim().length() == 0) return false;
            if (want != null && want.equals(got)) same++;
        }
        // A pack that agrees with English on nearly every line is English under another name. The line sits
        // well above every pack that was really translated: the least-translated real pack here agrees with
        // English on 43% of its lines, a copied one on 100%.
        return same * 10 < keys * 9;
    }

    private static int translated = -1;

    /** How many packs a person can read, counted once. Settings used to print the number of files. */
    public static int translatedCount(Context c) {
        if (translated >= 0) return translated;
        int n = 0;
        for (int i = 0; i < LANGS.length; i++) {
            Properties p = load(c, LANGS[i][0]);
            if (!p.isEmpty() && countsAsTranslated(p, en)) n++;
        }
        translated = n;
        return n;
    }

    public static void usePackForTest(Properties pack, Properties english) {
        cur = pack == null ? new Properties() : pack;
        en = english == null ? new Properties() : english;
    }

    public static void init(Context c) {
        en = load(c, "en");
        /* The phone's own language comes first, then a choice the person made inside the app, then English.
           2026-12-15: this read only Prefs.lang, which defaults to "en", so an app on an Arabic phone showed
           English until someone went into Settings and picked a language - the platform was never asked. */
        String chosen = Prefs.langOrNull(c);
        set(c, chosen != null ? chosen : systemCode(), false);
    }

    /* The phone's language as one of the codes this app ships. Region matters for the two that need it:
       Portuguese in Brazil and Chinese in Taiwan or Hong Kong are different packs from their parents. */
    public static String systemCode() {
        Locale l = Locale.getDefault();
        String lang = l.getLanguage() == null ? "" : l.getLanguage();
        String region = l.getCountry() == null ? "" : l.getCountry();
        if ("pt".equals(lang) && "BR".equals(region)) return "pt-BR";
        if ("zh".equals(lang)) return ("TW".equals(region) || "HK".equals(region)) ? "zh-TW" : "zh-CN";
        for (int i = 0; i < LANGS.length; i++) if (LANGS[i][0].equals(lang)) return lang;
        return "en";
    }

    public static Properties load(Context c, String cc) {
        Properties p = new Properties();
        try {
            InputStream in = c.getAssets().open("locales/" + cc + ".properties");
            p.load(new InputStreamReader(in, "UTF-8"));
            in.close();
        } catch (Exception e) { Diag.w("locale file locales/" + cc + ".properties is missing or unreadable", e); }
        return p;
    }

    public static void set(Context c, String cc, boolean persist) {
        String found = null;
        for (int i = 0; i < LANGS.length; i++) if (LANGS[i][0].equals(cc)) found = cc;
        if (found == null) found = "en";
        code = found;
        cur = "en".equals(code) ? en : load(c, code);
        if (persist) Prefs.lang(c, code);
    }

    public static String code() { return code; }

    public static String t(String k, Object... a) {
        String v = cur.getProperty(k);
        if (v == null) v = en.getProperty(k);
        if (v == null) v = k;
        if (a != null && a.length > 0) {
            try { v = String.format(v, a); } catch (Exception e) { }
        }
        return v;
    }

    public static String nativeName(String cc) {
        for (int i = 0; i < LANGS.length; i++) if (LANGS[i][0].equals(cc)) return LANGS[i][1];
        return cc;
    }

    public static boolean rtl(String cc) {
        return cc.startsWith("ar") || cc.startsWith("he") || cc.startsWith("fa") || cc.startsWith("ur");
    }

    public static Locale locale(String cc) {
        String[] p = cc.split("-");
        return p.length > 1 ? new Locale(p[0], p[1]) : new Locale(p[0]);
    }

    public static Context wrap(Context base) {
        /* The language this app resolved in init, not the raw stored preference: after 15 December the phone's
           own language is asked first, so a wrapped Context that still said "en" would carry the wrong locale
           and the wrong layout direction for every phone that never had a choice made in the app. */
        String cc = code != null && code.length() > 0 ? code : Prefs.lang(base);
        Configuration cfg = new Configuration(base.getResources().getConfiguration());
        Locale l = locale(cc);
        cfg.setLocale(l);
        cfg.setLayoutDirection(l);
        return base.createConfigurationContext(cfg);
    }
}
