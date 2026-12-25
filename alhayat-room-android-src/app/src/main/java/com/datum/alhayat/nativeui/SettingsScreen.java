package com.datum.alhayat.nativeui;

import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/* The page's settings screen, drawn natively.

   WHERE THIS COMES FROM, AND WHAT IT IS NOT. The page is the shell this build ships (MainActivity
   NATIVE_UI=false), and its settings view carries four controls the owner chose the look of: the theme,
   the language, the lighting and the colour. This screen is those four, built from that view and not from
   a new design - same cards, same order, same two radii, same segmented look. The proportions are the
   page's and not its pixels: the theme segment measures 186px and the language segment 132px inside a
   360dp viewport, which is 52% and 37% of the row, and those fractions are what is used here so the
   controls keep their weight at any density.

   WHAT IT DOES NOT DO YET, said here rather than drawn dead:
   - the page's "colours rotate on their own" switch has no native equivalent: Palette.step() advances the
     accent, but nothing in the native shell runs it on a timer, so a switch here would be a control that
     does nothing. It is not drawn until there is a clock behind it.
   - the picture/avatar card that the page puts first is a screen of its own and is not built yet.
   - nothing opens this screen from the nav: it exists so it can be photographed and reviewed before it is
     wired, which is the order the owner's direction was given in. */
final class SettingsScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private UpdateRow upd;

    SettingsScreen(NativeRoot r) { this.root = r; }

    @Override public String name() { return "settings"; }
    @Override public boolean back() { return false; }
    @Override public NativeRoot.Screen fresh() { return new SettingsScreen(root); }

    @Override public View build(final NativeRoot r) {
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 16);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        LinearLayout head = r.column();
        r.headTitle(head, root.t("الإعدادات", "Settings"), 24f);
        r.headSub(head, NativeRoot.bidi(root.t("برنامج الحياة · مرخص من وزارة العمل",
                "Al-Hayat app · Licensed by the Ministry of Labour")));
        col.addView(head);

        /* THE THEME: the three the page offers, in the page's own words. "System" is a real choice and not
           a fourth state - it hands the decision back to the phone, which is what a person who has set the
           phone once expects to happen on every app. */
        LinearLayout themeCard = card(r);
        themeCard.addView(label(r, root.t("الشكل", "Appearance"),
                root.t("نهاري أو ليلي، أو زي إعداد الموبايل", "Day, night, or follow the phone")));
        String theme = r.prefs.getString("ah.theme", "system");
        themeCard.addView(seg(r, 0.52f, new String[] {
                root.t("تلقائي", "Auto"), root.t("نهاري", "Day"), root.t("ليلي", "Night") },
                new String[] { "system", "light", "dark" }, theme, new SegPick() {
                    @Override public void picked(String value) { r.setTheme(value); r.go(fresh()); }
                }));

        /* THE LANGUAGE: two, and the interface follows immediately. A screen that holds a live connection
           lets go of it first, which is what fresh() is for. */
        LinearLayout langCard = card(r);
        langCard.addView(label(r, root.t("اللغة", "Language"),
                root.t("لغة واجهة البرنامج", "Interface language")));
        langCard.addView(seg(r, 0.37f, new String[] { root.t("عربي", "Arabic"), root.t("English", "English") },
                new String[] { "ar", "en" }, r.lang(), new SegPick() {
                    @Override public void picked(String value) { r.setLang(value); r.go(fresh()); }
                }));

        /* THE COLOUR: the six the app walks, each with the name the page gives it, and the one in use
           marked. Pressing one makes it the accent and redraws this screen in it, so the choice is seen
           before it is kept. */
        LinearLayout colourCard = card(r);
        colourCard.addView(label(r, root.t("اختار لون", "Pick a colour"),
                root.t("بيتطبق على طول ويفضل محفوظ", "Applies immediately and stays saved")));
        LinearLayout sw = new LinearLayout(r.act);
        sw.setOrientation(LinearLayout.HORIZONTAL);
        sw.setGravity(Gravity.CENTER_VERTICAL);
        for (int i = 0; i < Palette.SIX.length; i++) {
            final int idx = i;
            boolean on = i == Palette.index();
            View dot = new View(r.act);
            int size = Palette.dp(r.act, on ? 30 : 24);
            android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable();
            d.setShape(android.graphics.drawable.GradientDrawable.OVAL);
            d.setColor(hsl(Palette.SIX[i][0], Palette.SIX[i][1], Palette.SIX[i][2]));
            if (on) d.setStroke(Palette.dp(r.act, 2), r.p.text);
            dot.setBackground(d);
            dot.setContentDescription("colour " + i + (on ? " chosen" : ""));
            LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(size, size);
            dlp.setMarginEnd(Palette.dp(r.act, 10));
            dot.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    /* the accent walks in order and there is no setter, so the choice is reached by stepping
                       to it - bounded by the length of the walk, never a loop that can spin */
                    for (int guard = 0; guard < Palette.SIX.length && Palette.index() != idx; guard++) Palette.step();
                    r.go(fresh());
                }
            });
            sw.addView(dot, dlp);
        }
        colourCard.addView(sw);
        colourCard.addView(note(r, root.t("اللون الحالي: ", "Current colour: ") + NativeRoot.bidi(Palette.name())));

        /* THE VERSION AND THE CHECK. The offer line above the button is the same UpdateRow the rooms screen
           carries, so the settings screen does not grow a second update path: the button asks the same
           checker, and the line says what it found. */
        LinearLayout upCard = card(r);
        upd = new UpdateRow(r);
        LinearLayout.LayoutParams ulp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        upCard.addView(upd.view(), ulp);
        upd.view().setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { upd.ask(); }
        });
        LinearLayout verRow = new LinearLayout(r.act);
        verRow.setOrientation(LinearLayout.HORIZONTAL);
        verRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout verTx = r.column();
        verTx.addView(bold(r, root.t("النسخة", "Version")));
        verTx.addView(note(r, versionName()));
        verRow.addView(verTx, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Button check = new Button(r.act);
        check.setText(root.t("تحقق من التحديثات", "Check for updates"));
        check.setAllCaps(false);
        check.setTextSize(13f);
        check.setTextColor(r.p.accentInk);
        check.setBackground(r.p.rounded(r.p.actionFill, Palette.RADIUS_SMALL, r.act));
        check.setStateListAnimator(null);
        check.setContentDescription("check-updates");
        check.setPadding(Palette.dp(r.act, 14), Palette.dp(r.act, 8), Palette.dp(r.act, 14), Palette.dp(r.act, 8));
        check.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { if (upd != null) upd.check(); }
        });
        verRow.addView(check);
        upCard.addView(verRow);
        upCard.addView(note(r, root.t("التحديث بينزل ويتثبت من جوه البرنامج",
                "Downloads and installs from inside the app")));

        /* THE ABOUT LINE, the same words the entry screen carries: the centre's name and the licence. */
        LinearLayout aboutCard = card(r);
        aboutCard.addView(label(r, root.t("برنامج الحياة لمركز الحياة للتدريب المهني",
                        "Al-Hayat app for Al-Hayat Vocational Training Center"),
                root.t("مرخص من وزارة العمل", "Licensed by the Ministry of Labour")));

        return sc;
    }

    /* ---- the small shapes this screen is built from, kept here so the screen reads as one design ---- */

    private interface SegPick { void picked(String value); }

    private LinearLayout card(NativeRoot r) {
        LinearLayout card = new LinearLayout(r.act);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(r.p.glassPane(Palette.RADIUS_SURFACE, r.act));
        int cp = Palette.dp(r.act, 16);
        card.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = Palette.dp(r.act, 14);
        card.setLayoutParams(lp);
        return card;
    }

    private LinearLayout label(NativeRoot r, String title, String hint) {
        LinearLayout tx = new LinearLayout(r.act);
        tx.setOrientation(LinearLayout.VERTICAL);
        tx.addView(bold(r, title));
        tx.addView(note(r, hint));
        return tx;
    }

    private TextView bold(NativeRoot r, String s) {
        TextView t = new TextView(r.act);
        t.setText(s);
        t.setTextSize(14f);
        t.setTextColor(r.p.text);
        t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        return t;
    }

    private TextView note(NativeRoot r, String s) {
        TextView t = new TextView(r.act);
        t.setText(s);
        t.setTextSize(11f);
        t.setTextColor(r.p.textDim);
        t.setPadding(0, Palette.dp(r.act, 2), 0, 0);
        return t;
    }

    /* THE SEGMENTED CONTROL, IN THE PAGE'S PROPORTIONS. One rounded track, the chosen option filled, the
       others plain - the same shape the page draws at 186px and 132px, carried here as a fraction of the
       row so the weight survives a different density. */
    private LinearLayout seg(NativeRoot r, float widthFraction, String[] labels, String[] values,
                             String current, final SegPick pick) {
        LinearLayout track = new LinearLayout(r.act);
        track.setOrientation(LinearLayout.HORIZONTAL);
        track.setBackground(r.p.rounded(r.p.glass, Palette.RADIUS_SMALL, r.act));
        int p = Palette.dp(r.act, 3);
        track.setPadding(p, p, p, p);
        for (int i = 0; i < labels.length; i++) {
            final String value = values[i];
            boolean on = value.equals(current);
            Button b = new Button(r.act);
            b.setText(labels[i]);
            b.setAllCaps(false);
            b.setTextSize(12.5f);
            b.setTextColor(on ? r.p.accentInk : r.p.textDim);
            b.setBackground(on ? r.p.rounded(r.p.actionFill, Palette.RADIUS_SMALL - 2, r.act) : null);
            b.setStateListAnimator(null);
            b.setPadding(0, Palette.dp(r.act, 6), 0, Palette.dp(r.act, 6));
            b.setContentDescription(value + (on ? " chosen" : ""));
            b.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { pick.picked(value); }
            });
            track.addView(b, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT,
                    widthFraction / labels.length));
        }
        return track;
    }

    /* the six are HSL in the page (hsl(h s% l%)), so they are drawn from the same numbers rather than
       from a different colour space that would put a swatch next to a screen it does not match */
    private static int hsl(int h, int s, int l) {
        float sf = s / 100f, lf = l / 100f;
        float c = (1 - Math.abs(2 * lf - 1)) * sf;
        float hp = ((h % 360) + 360) % 360 / 60f;
        float x = c * (1 - Math.abs(hp % 2 - 1));
        float rr = 0, gg = 0, bb = 0;
        if (hp < 1) { rr = c; gg = x; }
        else if (hp < 2) { rr = x; gg = c; }
        else if (hp < 3) { gg = c; bb = x; }
        else if (hp < 4) { gg = x; bb = c; }
        else if (hp < 5) { rr = x; bb = c; }
        else { rr = c; bb = x; }
        float m = lf - c / 2;
        return android.graphics.Color.rgb(
                Math.round((rr + m) * 255), Math.round((gg + m) * 255), Math.round((bb + m) * 255));
    }

    private String versionName() {
        try {
            return root.act.getPackageManager().getPackageInfo(root.act.getPackageName(), 0).versionName;
        } catch (Throwable e) {
            return "?";
        }
    }
}
