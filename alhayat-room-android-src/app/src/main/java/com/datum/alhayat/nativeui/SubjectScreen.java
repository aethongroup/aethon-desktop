package com.datum.alhayat.nativeui;

import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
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

    private String subjectId() { return subject == null ? "" : subject.optString("id", ""); }

    /* The strip of open subjects: beside each other, each one closable with the x on it, and each one a
       way back to that subject while it stays open. Drawn natively - a row of views in the screen, not a
       page and not a control the bundled pages provide. */
    private View tabStrip(final NativeRoot r) {
        HorizontalScrollView hs = new HorizontalScrollView(r.act);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout strip = new LinearLayout(r.act);
        strip.setOrientation(LinearLayout.HORIZONTAL);
        final String here = subjectId();
        for (final String id : new java.util.ArrayList<String>(r.openSubjects)) {
            LinearLayout tab = new LinearLayout(r.act);
            tab.setOrientation(LinearLayout.HORIZONTAL);
            tab.setGravity(Gravity.CENTER_VERTICAL);
            boolean on = id.equals(here);
            tab.setBackground(r.p.rounded(on ? r.p.accent : r.p.ground, 12, r.act));
            int tp = Palette.dp(r.act, 8);
            tab.setPadding(tp, Palette.dp(r.act, 5), tp, Palette.dp(r.act, 5));
            TextView label = new TextView(r.act);
            label.setText(subjectName(id));
            label.setTextSize(12f);
            label.setTextColor(on ? r.p.accentInk : r.p.text);
            tab.addView(label);
            TextView close = new TextView(r.act);
            close.setText("\u00d7");
            close.setTextSize(15f);
            close.setPadding(Palette.dp(r.act, 8), 0, 0, 0);
            close.setTextColor(on ? r.p.accentInk : r.p.textDim);
            close.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    root.closeSubject(id);
                    if (id.equals(here)) {
                        if (root.openSubjects.isEmpty()) root.go(new SubjectsScreen(root));
                        else root.go(new SubjectScreen(root, subjectById(root.openSubjects.get(0))));
                    } else {
                        /* closing a tab that is not the one being read leaves him where he is: the strip is
                           redrawn without that tab. Navigating to the tab just closed is the opposite of
                           closing it. */
                        root.go(new SubjectScreen(root, subject));
                    }
                }
            });
            tab.addView(close);
            tab.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    if (!id.equals(here)) root.go(new SubjectScreen(root, subjectById(id)));
                }
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.setMarginEnd(Palette.dp(r.act, 6));
            strip.addView(tab, lp);
        }
        hs.addView(strip);
        return hs;
    }

    private String subjectName(String id) {
        JSONObject s = subjectById(id);
        if (s == null) return id;
        return Course.text(s, "name", "ar".equals(root.lang()) ? "ar" : "en");
    }

    private JSONObject subjectById(String id) {
        if (subject != null && id != null && id.equals(subject.optString("id", ""))) return subject;
        JSONArray subs = root.course().subjects();
        for (int i = 0; i < subs.length(); i++) {
            JSONObject s = subs.optJSONObject(i);
            if (s != null && id != null && id.equals(s.optString("id", ""))) return s;
        }
        return subject;
    }

    @Override public View build(final NativeRoot r) {
        r.openSubject(subjectId());
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        /* the strip first: the subjects he has open sit beside each other above the one he is reading */
        if (!r.openSubjects.isEmpty()) col.addView(tabStrip(r));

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

                /* A ROW THAT OPENS ITS LESSON. Until now these rows said what a lesson was and did nothing
                   when pressed - the screen's own note called the lesson body "the next slice". It is this:
                   the same row, now a way in, and the lesson drawn natively behind it. */
                final JSONObject open = l;
                row.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        root.go(new LessonScreen(root, subject, open, progress));
                    }
                });
                row.setClickable(true);
                /* the row says what it opens, for a screen reader and for anything reading the glass:
                   the lesson's own title, never an internal id */
                row.setContentDescription(Course.text(l, "title", lang));
            }
        }
        addReference(col, r);
        return sc;
    }

    /* THE REFERENCE ITEMS ON THE PHONE, which is the surface he hands over: the count at the top from the number the
       build stamps from the same file the floor check counts, the topic as a heading so five hundred items are not one
       wall, the dialect line with the English under it, and a search that says in words when it finds nothing. */
    private void addReference(final LinearLayout col, final NativeRoot r) {
        JSONObject items = subject.optJSONObject("items");
        final int count = subject.optInt("itemCount", 0);
        if (items == null || count <= 0) return;
        final boolean en = "en".equals(root.lang());

        TextView head = new TextView(r.act);
        head.setText(count + root.t(" معلومة مرجعية", " reference items"));
        head.setTextSize(15f);
        head.setTextColor(root.p.text);
        head.setTypeface(head.getTypeface(), Typeface.BOLD);
        head.setPadding(0, Palette.dp(r.act, 22), 0, Palette.dp(r.act, 6));
        col.addView(head);

        final EditText q = new EditText(r.act);
        q.setHint(root.t("دوّر على معلومة", "Search the items"));
        q.setSingleLine(true);
        q.setTextSize(14f);
        q.setTextColor(root.p.text);
        q.setHintTextColor(root.p.textDim);
        GradientDrawable bg = root.p.rounded(root.p.ground, 12, r.act);
        bg.setStroke(Palette.dp(r.act, 1), root.p.line);
        q.setBackground(bg);
        int qp = Palette.dp(r.act, 12);
        q.setPadding(qp, qp, qp, qp);
        col.addView(q);

        final java.util.List<View> rows = new java.util.ArrayList<View>();
        final java.util.List<String> hay = new java.util.ArrayList<String>();
        final java.util.List<TextView> topics = new java.util.ArrayList<TextView>();

        java.util.Iterator<String> keys = items.keys();
        while (keys.hasNext()) {
            String topic = keys.next();
            JSONArray arr = items.optJSONArray(topic);
            if (arr == null || arr.length() == 0) continue;
            TextView th = new TextView(r.act);
            th.setText(topic);
            th.setTextSize(12f);
            th.setTextColor(root.p.textDim);
            th.setPadding(0, Palette.dp(r.act, 14), 0, Palette.dp(r.act, 4));
            col.addView(th);
            topics.add(th);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject it = arr.optJSONObject(i);
                if (it == null) continue;
                String ar = it.optString("ar", "");
                String ens = it.optString("en", "");
                LinearLayout row = new LinearLayout(r.act);
                row.setOrientation(LinearLayout.VERTICAL);
                row.setPadding(0, Palette.dp(r.act, 6), 0, Palette.dp(r.act, 6));
                TextView main = new TextView(r.act);
                main.setText(en ? ens : ar);
                main.setTextSize(14f);
                main.setTextColor(root.p.text);
                row.addView(main);
                if (!en && !ens.isEmpty()) {
                    TextView sub = new TextView(r.act);
                    sub.setText(ens);
                    sub.setTextSize(11f);
                    sub.setTextColor(root.p.textDim);
                    row.addView(sub);
                }
                /* the explanation, under the term, always visible, with no control in front of it:
                   content.json carries a "plain" line for every one of the 3,243 items, and a student
                   reading the reference list should not have to press anything to reach it. The web
                   room page already paints these; this is the same line, drawn natively. */
                String plain = it.optString("plain", "");
                if (!plain.isEmpty()) {
                    TextView ex = new TextView(r.act);
                    ex.setText(plain);
                    ex.setTextSize(12f);
                    ex.setTextColor(root.p.textDim);
                    ex.setLineSpacing(Palette.dp(r.act, 3), 1f);
                    ex.setPadding(0, Palette.dp(r.act, 4), 0, 0);
                    row.addView(ex);
                }
                col.addView(row);
                rows.add(row);
                hay.add((ar + " " + ens + " " + plain).toLowerCase());
            }
        }

        final TextView none = new TextView(r.act);
        none.setText(root.t("مفيش معلومة بالكلمة دي. جرّب كلمة تانية.", "Nothing matches that word. Try another."));
        none.setTextSize(13f);
        none.setTextColor(root.p.textDim);
        none.setPadding(0, Palette.dp(r.act, 14), 0, Palette.dp(r.act, 6));
        none.setVisibility(View.GONE);
        col.addView(none);

        q.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(android.text.Editable e) {
                String want = e.toString().trim().toLowerCase();
                int shown = 0;
                for (int i = 0; i < rows.size(); i++) {
                    boolean hit = want.isEmpty() || hay.get(i).indexOf(want) >= 0;
                    rows.get(i).setVisibility(hit ? View.VISIBLE : View.GONE);
                    if (hit) shown++;
                }
                for (TextView t : topics) t.setVisibility(shown > 0 ? View.VISIBLE : View.GONE);
                none.setVisibility(shown > 0 ? View.GONE : View.VISIBLE);
            }
        });
    }
}
