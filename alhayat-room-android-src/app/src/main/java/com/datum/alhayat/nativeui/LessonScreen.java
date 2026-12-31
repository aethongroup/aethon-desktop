package com.datum.alhayat.nativeui;

import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/* A lesson, drawn natively: the explanation first, then the exercises - the order his own words set on
   2026-12-23 («الشاشة اللي بتوضيح زبالة ... كأن مفيش شرح»), which the page fixed by moving the body above the
   questions. This screen follows the page's composition block for block, because a student who moves from
   الدروس to a lesson must not feel a seam: the same title, the same minutes and exercise count, the same goal
   line, then the blocks in the order the pack lists them, then the questions.

   THE CONTENT IS THE PACK'S, NOT THIS FILE'S. Every string comes from assets/content.json, which the build
   generates from the room page's own content.js (tools/alhayat-room/gen-android-content.mjs) - so a lesson
   edited for the page is edited for this screen, and there is no second copy of the curriculum to drift.

   THE ANSWER IS NOT ALWAYS THE FIRST OPTION. The stored data has a: 0 on every choice question, which is the
   defect he reported on 2026-12-26 («كل الاختيارات الصحيحة بتكون في أول اختيار ودا خطأ»). The order is
   shuffled once when the screen is built and then held, and the stored index is what is graded - the same
   rule the page follows, so the shuffle can never move the right answer away from the option that carries it.

   PROGRESS IS THE ACCOUNT'S. Answering writes into the same shape the page posts ({lessonId: {ex: {i: true},
   done: true}}) and pushes it to /progress, so a lesson finished here is finished in the browser, and the tick
   on the subjects screen is the same tick either way. */
final class LessonScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private final JSONObject subject;
    private final JSONObject lesson;
    private final JSONObject progress;
    private final JSONObject mine;
    private final String lang;

    LessonScreen(NativeRoot r, JSONObject subject, JSONObject lesson, JSONObject progress) {
        this.root = r;
        this.subject = subject;
        this.lesson = lesson;
        this.progress = progress;
        this.lang = "ar".equals(r.lang()) ? "ar" : "en";
        String id = lesson == null ? "" : lesson.optString("id", "");
        JSONObject m = progress == null ? null : progress.optJSONObject(id);
        if (m == null) m = new JSONObject();
        this.mine = m;
        /* the node has to be ON the map before an answer is written, or Course.done() cannot see it */
        if (progress != null && progress.optJSONObject(id) == null) {
            try { progress.put(id, mine); } catch (Exception ignored) { }
        }
    }

    @Override public String name() { return "room-lesson"; }
    @Override public NativeRoot.Screen fresh() { return new LessonScreen(root, subject, lesson, progress); }
    @Override public boolean back() { root.go(new SubjectScreen(root, subject, progress)); return true; }

    private JSONArray exercises() {
        JSONArray a = lesson == null ? null : lesson.optJSONArray("ex");
        return a == null ? new JSONArray() : a;
    }

    private int solved() {
        JSONObject marked = mine.optJSONObject("ex");
        JSONArray ex = exercises();
        if (marked == null) return 0;
        int n = 0;
        for (int i = 0; i < ex.length(); i++) if (marked.optBoolean(String.valueOf(i), false)) n++;
        return n;
    }

    @Override public View build(final NativeRoot r) {
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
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
        LinearLayout.LayoutParams gapLp = new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        head.addView(new TextView(r.act), gapLp);
        col.addView(head);

        TextView title = new TextView(r.act);
        title.setText(Course.text(lesson, "title", lang));
        title.setTextSize(22f);
        title.setTypeface(title.getTypeface(), Typeface.BOLD);
        title.setTextColor(r.p.text);
        title.setPadding(0, Palette.dp(r.act, 10), 0, Palette.dp(r.act, 4));
        col.addView(title);

        /* the two numbers the page puts beside the title, as chips */
        LinearLayout chips = new LinearLayout(r.act);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        chips.setPadding(0, 0, 0, Palette.dp(r.act, 8));
        chips.addView(chip(r, lesson.optInt("mins", 0) + root.t(" دقيقة", " min")));
        chips.addView(chip(r, exercises().length() + root.t(" تمرين", " exercises")));
        col.addView(chips);

        String goal = Course.text(lesson, "goal", lang);
        if (!goal.isEmpty()) {
            LinearLayout g = card(r);
            TextView lab = new TextView(r.act);
            lab.setText(root.t("الهدف", "Goal"));
            lab.setTextSize(11.5f);
            lab.setTextColor(r.p.textDim);
            g.addView(lab);
            g.addView(prose(r, goal, lang, 14f));
            col.addView(g);
        }

        JSONArray blocks = lesson == null ? null : lesson.optJSONArray("blocks");
        if (blocks != null) for (int i = 0; i < blocks.length(); i++) {
            JSONObject b = blocks.optJSONObject(i);
            if (b == null) continue;
            String t = b.optString("t", "");
            if ("p".equals(t)) {
                LinearLayout c = card(r);
                addBoth(c, r, b.optString("en", ""), b.optString("ar", ""));
                col.addView(c);
            } else if ("words".equals(t)) {
                LinearLayout c = card(r);
                JSONArray items = b.optJSONArray("items");
                if (items != null) for (int k = 0; k < items.length(); k++) {
                    JSONArray pair = items.optJSONArray(k);
                    if (pair == null || pair.length() < 2) continue;
                    LinearLayout row = new LinearLayout(r.act);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    row.setGravity(Gravity.CENTER_VERTICAL);
                    row.setPadding(0, Palette.dp(r.act, 3), 0, Palette.dp(r.act, 3));
                    TextView en = new TextView(r.act);
                    en.setText(pair.optString(0, ""));
                    en.setTextSize(14f);
                    en.setTypeface(en.getTypeface(), Typeface.BOLD);
                    en.setTextColor(r.p.text);
                    en.setTextDirection(View.TEXT_DIRECTION_LTR);
                    row.addView(en, new LinearLayout.LayoutParams(0,
                            LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                    TextView ar = new TextView(r.act);
                    ar.setText(pair.optString(1, ""));
                    ar.setTextSize(14f);
                    ar.setTextColor(r.p.textDim);
                    ar.setTextDirection(View.TEXT_DIRECTION_RTL);
                    ar.setGravity(Gravity.END);
                    row.addView(ar, new LinearLayout.LayoutParams(0,
                            LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                    c.addView(row);
                }
                col.addView(c);
            } else if ("ex".equals(t)) {
                LinearLayout c = card(r);
                TextView lab = new TextView(r.act);
                lab.setText(root.t("مثال", "Example"));
                lab.setTextSize(11.5f);
                lab.setTextColor(r.p.accent);
                c.addView(lab);
                JSONArray lines = b.optJSONArray("lines");
                if (lines != null) for (int k = 0; k < lines.length(); k++) {
                    JSONObject ln = lines.optJSONObject(k);
                    if (ln == null) continue;
                    LinearLayout row = new LinearLayout(r.act);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    row.setPadding(0, Palette.dp(r.act, 4), 0, Palette.dp(r.act, 4));
                    TextView n = new TextView(r.act);
                    n.setText(String.valueOf(k + 1));
                    n.setTextSize(11.5f);
                    n.setTextColor(r.p.textDim);
                    n.setPadding(0, 0, Palette.dp(r.act, 8), 0);
                    row.addView(n);
                    LinearLayout body = new LinearLayout(r.act);
                    body.setOrientation(LinearLayout.VERTICAL);
                    addBoth(body, r, ln.optString("en", ""), ln.optString("ar", ""));
                    row.addView(body, new LinearLayout.LayoutParams(0,
                            LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                    c.addView(row);
                }
                col.addView(c);
            } else if ("note".equals(t)) {
                LinearLayout c = card(r);
                TextView lab = new TextView(r.act);
                lab.setText(root.t("ملاحظة", "Note"));
                lab.setTextSize(11.5f);
                lab.setTextColor(r.p.textDim);
                c.addView(lab);
                addBoth(c, r, b.optString("en", ""), b.optString("ar", ""));
                col.addView(c);
            } else if ("tbl".equals(t)) {
                LinearLayout c = card(r);
                JSONArray hd = b.optJSONArray("head");
                if (hd != null) c.addView(tableRow(r, hd, true));
                JSONArray rows = b.optJSONArray("rows");
                if (rows != null) for (int k = 0; k < rows.length(); k++) {
                    JSONArray row = rows.optJSONArray(k);
                    if (row != null) c.addView(tableRow(r, row, false));
                }
                col.addView(c);
            }
        }

        /* THE EXERCISES, AFTER THE EXPLANATION - and the count is the account's, not this screen's */
        TextView exHead = new TextView(r.act);
        exHead.setText(root.t("التمارين", "Exercises") + "  " + solved() + "/" + exercises().length());
        exHead.setTextSize(14f);
        exHead.setTypeface(exHead.getTypeface(), Typeface.BOLD);
        exHead.setTextColor(r.p.text);
        exHead.setPadding(0, Palette.dp(r.act, 14), 0, Palette.dp(r.act, 4));
        col.addView(exHead);

        for (int i = 0; i < exercises().length(); i++) {
            JSONObject e = exercises().optJSONObject(i);
            if (e == null || !"choice".equals(e.optString("type", ""))) continue;
            col.addView(question(r, i, e));
        }
        return sc;
    }

    private TextView chip(NativeRoot r, String text) {
        TextView t = new TextView(r.act);
        t.setText(text);
        t.setTextSize(11.5f);
        t.setTextColor(r.p.textDim);
        t.setBackground(r.p.rounded(r.p.card, 10, r.act));
        t.setPadding(Palette.dp(r.act, 8), Palette.dp(r.act, 3),
                Palette.dp(r.act, 8), Palette.dp(r.act, 3));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = Palette.dp(r.act, 6);
        t.setLayoutParams(lp);
        return t;
    }

    private LinearLayout card(NativeRoot r) {
        LinearLayout c = new LinearLayout(r.act);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setBackground(r.p.rounded(r.p.card, 14, r.act));
        int cp = Palette.dp(r.act, 12);
        c.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = Palette.dp(r.act, 8);
        c.setLayoutParams(lp);
        return c;
    }

    /* the page's two paragraphs, in the page's order and direction: the English line left-to-right, the
       Arabic line right-to-left under it, both at the same weight so neither reads as the translation */
    private void addBoth(LinearLayout parent, NativeRoot r, String en, String ar) {
        if (en != null && !en.isEmpty()) parent.addView(prose(r, en, "en", 14f));
        if (ar != null && !ar.isEmpty()) parent.addView(prose(r, ar, "ar", 14f));
    }

    private TextView prose(NativeRoot r, String text, String which, float sp) {
        TextView t = new TextView(r.act);
        t.setText(text);
        t.setTextSize(sp);
        t.setTextColor(r.p.text);
        t.setTextDirection("ar".equals(which) ? View.TEXT_DIRECTION_RTL : View.TEXT_DIRECTION_LTR);
        t.setPadding(0, Palette.dp(r.act, 3), 0, Palette.dp(r.act, 3));
        t.setLineSpacing(Palette.dp(r.act, 3), 1f);
        return t;
    }

    private LinearLayout tableRow(NativeRoot r, JSONArray cells, boolean head) {
        LinearLayout row = new LinearLayout(r.act);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, Palette.dp(r.act, 3), 0, Palette.dp(r.act, 3));
        for (int i = 0; i < cells.length(); i++) {
            TextView cell = new TextView(r.act);
            cell.setText(cells.optString(i, ""));
            cell.setTextSize(13f);
            cell.setTextColor(head ? r.p.textDim : r.p.text);
            if (head) cell.setTypeface(cell.getTypeface(), Typeface.BOLD);
            cell.setPadding(0, 0, Palette.dp(r.act, 8), 0);
            row.addView(cell, new LinearLayout.LayoutParams(0,
                    LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        }
        return row;
    }

    /* ONE QUESTION: the number, the question in the shell's language, the options in an order drawn once, and
       the reason behind the answer once it has been answered. */
    private View question(final NativeRoot r, final int index, final JSONObject e) {
        LinearLayout c = card(r);
        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        TextView num = new TextView(r.act);
        num.setText(String.format("%02d", index + 1));
        num.setTextSize(12f);
        num.setTextColor(r.p.accent);
        num.setPadding(0, 0, Palette.dp(r.act, 8), 0);
        head.addView(num);
        TextView q = new TextView(r.act);
        q.setText(Course.text(e, "q", lang));
        q.setTextSize(14.5f);
        q.setTextColor(r.p.text);
        head.addView(q, new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        c.addView(head);

        final int answer = e.optInt("a", 0);
        final JSONArray opts = e.optJSONArray("opts");
        final JSONObject marked = mine.optJSONObject("ex");
        final boolean already = marked != null && marked.optBoolean(String.valueOf(index), false);
        final TextView why = new TextView(r.act);
        why.setText(root.t("صح", "Correct") + " - " + Course.text(e, "why", lang));
        why.setTextSize(12.5f);
        why.setTextColor(r.p.textDim);
        why.setPadding(0, Palette.dp(r.act, 6), 0, 0);
        why.setVisibility(already ? View.VISIBLE : View.GONE);

        if (opts != null) {
            int n = opts.length();
            int[] order = new int[n];
            for (int i = 0; i < n; i++) order[i] = i;
            /* drawn once, held for the life of this screen: an order that changed between two paints would
               move the option under the student's finger */
            java.util.Random rnd = new java.util.Random(lesson.optString("id", "").hashCode() * 31L + index);
            for (int i = n - 1; i > 0; i--) {
                int j = rnd.nextInt(i + 1);
                int tmp = order[i]; order[i] = order[j]; order[j] = tmp;
            }
            for (int k = 0; k < n; k++) {
                final int stored = order[k];
                final Button opt = new Button(r.act);
                opt.setText(opts.optString(stored, ""));
                opt.setAllCaps(false);
                opt.setTextSize(13.5f);
                opt.setStateListAnimator(null);
                opt.setTextColor(already && stored == answer ? r.p.accentInk : r.p.text);
                opt.setBackground(r.p.rounded(already && stored == answer ? r.p.accent : r.p.ground, 12, r.act));
                LinearLayout.LayoutParams olp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                olp.topMargin = Palette.dp(r.act, 6);
                opt.setLayoutParams(olp);
                opt.setEnabled(!already);
                opt.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        boolean right = stored == answer;
                        if (right) {
                            opt.setBackground(r.p.rounded(r.p.accent, 12, r.act));
                            opt.setTextColor(r.p.accentInk);
                            record(index);
                        } else {
                            opt.setTextColor(r.p.textDim);
                        }
                        why.setVisibility(View.VISIBLE);
                        for (int i2 = 0; i2 < ((LinearLayout) v.getParent()).getChildCount(); i2++) {
                            View sib = ((LinearLayout) v.getParent()).getChildAt(i2);
                            if (sib instanceof Button && sib != v) sib.setEnabled(false);
                        }
                        ((Button) v).setEnabled(false);
                    }
                });
                c.addView(opt);
            }
        }
        c.addView(why);
        return c;
    }

    /* the answer is written into the account's shape and pushed; a push that fails must not take the answer
       with it, so the tick stays and the map is what the next screen reads */
    private void record(int index) {
        try {
            JSONObject ex = mine.optJSONObject("ex");
            if (ex == null) { ex = new JSONObject(); mine.put("ex", ex); }
            ex.put(String.valueOf(index), true);
            int need = exercises().length();
            int have = 0;
            for (int i = 0; i < need; i++) if (ex.optBoolean(String.valueOf(i), false)) have++;
            if (need > 0 && have >= need) mine.put("done", true);
        } catch (Exception ignored) { }
        final String tok = root.token();
        if (tok == null || progress == null) return;
        final JSONObject body = new JSONObject();
        try {
            body.put("token", tok);
            body.put("progress", progress);
        } catch (Exception e) { return; }
        new Thread(new Runnable() {
            @Override public void run() {
                try { root.api.post("/progress", body); } catch (Exception ignored) { }
            }
        }).start();
    }
}
