package com.datum.alhayat.nativeui;

import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/* دروس الغرفة: the room's own six subjects, from the one file the build generates.

   Three things this screen is careful about. The subject names come from the pack in the language the
   shell is in, so an Arabic screen never shows a Latin course name. The lesson count is on the row, so a
   student knows the size of a course without opening it. And progress is read from the account on the
   room server: when that read fails the screen says it could not read it, because a student who has done
   four lessons and is shown 0% will believe the number, not the network. */
final class SubjectsScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private final Course course;
    private LinearLayout list;
    private TextView progressNote;
    /* null until the server answers; "" when it answered with nothing */
    private JSONObject progress;

    SubjectsScreen(NativeRoot r) {
        this.root = r;
        this.course = Course.load(r.act);
    }

    @Override public String name() { return "room-subjects"; }
    @Override public NativeRoot.Screen fresh() { return new SubjectsScreen(root); }
    @Override public boolean back() { root.go(new RoomsScreen(root)); return true; }

    @Override public View build(final NativeRoot r) {
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        r.title(head, root.t("دروس الغرفة", "Room lessons"), 22f, true);
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        head.addView(new TextView(r.act), glp);
        Button backBtn = new Button(r.act);
        backBtn.setText(root.t("رجوع", "Back"));
        backBtn.setAllCaps(false);
        backBtn.setTextSize(13f);
        backBtn.setTextColor(r.p.accentInk);
        backBtn.setBackground(r.p.rounded(r.p.accent, 12, r.act));
        backBtn.setStateListAnimator(null);
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { back(); }
        });
        head.addView(backBtn);
        col.addView(head);

        /* which place this is: the room's own lessons, not the classroom */
        r.body(col, root.t("دروس الغرفة · ست مواد", "Room lessons · six subjects"));

        progressNote = new TextView(r.act);
        progressNote.setTextSize(12f);
        progressNote.setTextColor(r.p.textDim);
        progressNote.setPadding(0, Palette.dp(r.act, 4), 0, Palette.dp(r.act, 8));
        progressNote.setText(root.t("بيسأل السيرفر على تقدمك…", "Asking the server for your progress…"));
        col.addView(progressNote);

        list = new LinearLayout(r.act);
        list.setOrientation(LinearLayout.VERTICAL);
        col.addView(list);

        if (!course.ok()) {
            TextView bad = new TextView(r.act);
            bad.setText(root.t("مفيش ملف الدروس جوه التطبيق.", "The lesson file is not in the app."));
            bad.setTextColor(r.p.text);
            list.addView(bad);
            return sc;
        }
        render();
        loadProgress();
        return sc;
    }

    private void render() {
        list.removeAllViews();
        JSONArray subs = course.subjects();
        String lang = "ar".equals(root.lang()) ? "ar" : "en";
        for (int i = 0; i < subs.length(); i++) {
            final JSONObject s = subs.optJSONObject(i);
            if (s == null) continue;
            JSONArray lessons = Course.lessons(s);

            LinearLayout card = new LinearLayout(root.act);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setBackground(root.p.rounded(root.p.card, 16, root.act));
            int cp = Palette.dp(root.act, 14);
            card.setPadding(cp, cp, cp, cp);
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            clp.topMargin = Palette.dp(root.act, 10);
            list.addView(card, clp);

            LinearLayout row = new LinearLayout(root.act);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);

            TextView code = new TextView(root.act);
            code.setText(s.optString("code", ""));
            code.setTextSize(12f);
            code.setTypeface(code.getTypeface(), android.graphics.Typeface.BOLD);
            code.setTextColor(root.p.accentInk);
            code.setBackground(root.p.rounded(root.p.accent, 10, root.act));
            int bp = Palette.dp(root.act, 8);
            code.setPadding(bp, bp / 2, bp, bp / 2);
            row.addView(code);

            LinearLayout tx = new LinearLayout(root.act);
            tx.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0,
                    LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            tlp.setMarginStart(Palette.dp(root.act, 12));
            TextView nm = new TextView(root.act);
            nm.setText(Course.text(s, "name", lang));
            nm.setTextSize(16f);
            nm.setTypeface(nm.getTypeface(), android.graphics.Typeface.BOLD);
            nm.setTextColor(root.p.text);
            TextView sub = new TextView(root.act);
            sub.setTextSize(12f);
            sub.setTextColor(root.p.textDim);
            /* the count is on the row: no need to open a course to know its size */
            sub.setText(lessons.length() + root.t(" درس", " lessons"));
            tx.addView(nm);
            tx.addView(sub);
            row.addView(tx, tlp);
            card.addView(row);

            card.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { root.go(new SubjectScreen(root, s, progress)); }
            });
        }
    }

    /* progress lives on the account, not on the phone. Three states, and they are not the same thing:
       not asked yet, asked and answered, asked and failed. */
    private void loadProgress() {
        new Thread(new Runnable() {
            @Override public void run() {
                JSONObject got = null;
                String note;
                try {
                    String tok = root.token();
                    JSONObject d = root.api.get("/progress?token=" + (tok == null ? "" : tok));
                    if (d.optBoolean("ok", false)) {
                        got = d.optJSONObject("progress");
                        if (got == null) got = new JSONObject();
                        note = null;
                    } else {
                        note = root.t("مش قادر أقرأ تقدمك من السيرفر دلوقتي، فمش هعرض أرقام.",
                                "Could not read your progress from the server, so no numbers are shown.");
                    }
                } catch (Exception e) {
                    note = root.t("مفيش نت، فمش قادر أقرأ تقدمك. الأرقام مش معروضة.",
                            "No connection, so your progress could not be read. No numbers are shown.");
                }
                final JSONObject p = got;
                final String n = note;
                root.act.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        progress = p;
                        if (n != null) {
                            progressNote.setText(n);
                            progressNote.setTextColor(root.p.text);
                        } else {
                            progressNote.setText(summary(p));
                            progressNote.setTextColor(root.p.textDim);
                        }
                    }
                });
            }
        }).start();
    }

    private String summary(JSONObject p) {
        JSONArray subs = course.subjects();
        int done = 0, total = 0;
        for (int i = 0; i < subs.length(); i++) {
            JSONArray ls = Course.lessons(subs.optJSONObject(i));
            total += ls.length();
            for (int j = 0; j < ls.length(); j++) if (Course.done(ls.optJSONObject(j), p)) done++;
        }
        if (total == 0) return "";
        return done + root.t(" من ", " of ") + total + root.t(" درس خلصت", " lessons done");
    }

    JSONObject progressNow() { return progress; }
}
