package com.datum.alhayat.nativeui;

import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/* One subject's lessons, in the order the pack lists them, grouped by unit. The lesson body is the next
   slice: these rows say what a lesson is and whether it is done, and they do not open anything yet. */
final class SubjectScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private final JSONObject subject;
    private final JSONObject progress;

    SubjectScreen(NativeRoot r, JSONObject subject) { this(r, subject, null); }

    SubjectScreen(NativeRoot r, JSONObject subject, JSONObject progress) {
        this.root = r;
        this.subject = subject;
        this.progress = progress;
    }

    @Override public String name() { return "room-subject"; }
    @Override public NativeRoot.Screen fresh() { return new SubjectScreen(root, subject, progress); }
    @Override public boolean back() { root.go(new SubjectsScreen(root)); return true; }

    @Override public View build(final NativeRoot r) {
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        r.headTitle(head, Course.text(subject, "name", "ar".equals(root.lang()) ? "ar" : "en"), 22f);
        head.addView(new TextView(r.act), new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Button backBtn = new Button(r.act);
        backBtn.setText(root.t("رجوع", "Back"));
        backBtn.setAllCaps(false);
        backBtn.setTextSize(13f);
        backBtn.setTextColor(root.p.accentInk);
        backBtn.setBackground(root.p.rounded(root.p.accent, 12, r.act));
        backBtn.setStateListAnimator(null);
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { back(); }
        });
        head.addView(backBtn);
        col.addView(head);
        r.headSub(col, root.t("دروس الغرفة", "Room lessons"));

        JSONArray units = subject.optJSONArray("units");
        String lang = "ar".equals(root.lang()) ? "ar" : "en";
        if (units != null) for (int i = 0; i < units.length(); i++) {
            JSONObject u = units.optJSONObject(i);
            if (u == null) continue;
            TextView ut = new TextView(r.act);
            ut.setText(Course.text(u, "title", lang));
            ut.setTextSize(13f);
            ut.setTextColor(root.p.textDim);
            ut.setPadding(0, Palette.dp(r.act, 14), 0, Palette.dp(r.act, 4));
            col.addView(ut);

            JSONArray ls = u.optJSONArray("lessons");
            if (ls == null) continue;
            for (int j = 0; j < ls.length(); j++) {
                JSONObject l = ls.optJSONObject(j);
                if (l == null) continue;
                boolean done = Course.done(l, progress);

                LinearLayout row = new LinearLayout(r.act);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setBackground(r.p.rounded(r.p.card, 14, r.act));
                int cp = Palette.dp(r.act, 12);
                row.setPadding(cp, cp, cp, cp);
                LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                rlp.topMargin = Palette.dp(r.act, 6);
                col.addView(row, rlp);

                TextView mark = new TextView(r.act);
                mark.setText(done ? "\u2713" : "\u2022");
                mark.setTextSize(14f);
                mark.setTextColor(done ? root.p.accent : root.p.textDim);
                mark.setPadding(0, 0, Palette.dp(r.act, 10), 0);
                row.addView(mark);

                LinearLayout tx = new LinearLayout(r.act);
                tx.setOrientation(LinearLayout.VERTICAL);
                TextView tt = new TextView(r.act);
                tt.setText(Course.text(l, "title", lang));
                tt.setTextSize(15f);
                tt.setTextColor(root.p.text);
                TextView mm = new TextView(r.act);
                mm.setTextSize(11.5f);
                mm.setTextColor(root.p.textDim);
                mm.setText(l.optInt("mins", 0) + root.t(" دقيقة", " min"));
                tx.addView(tt);
                tx.addView(mm);
                row.addView(tx, new LinearLayout.LayoutParams(0,
                        LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            }
        }
        return sc;
    }
}
