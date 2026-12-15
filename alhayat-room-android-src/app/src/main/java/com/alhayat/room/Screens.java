package com.alhayat.room;

import android.graphics.Color;
import android.graphics.Typeface;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/** The screens. Each one is a method that returns a view: the app has no layout XML, so what a screen is
 *  and what it says sit together, and a colour comes from the theme instead of being written here. */
final class Screens {

    private Screens() { }

    /** Strings that exist only in the app. The page's own table covers the shared language; these are the
     *  few lines the page never had to say, and they are here in both languages rather than left in one. */
    static String app(MainActivity a, String key) {
        boolean en = "en".equals(a.store.lang());
        if ("task_here".equals(key)) {
            return en ? "This exercise is done inside the room page - open it there; it is not marked here."
                      : "التمرين ده بيتعمل في صفحة الغرفة - افتحها من المتصفح. هنا مش بيتحسب.";
        }
        if ("task_title".equals(key)) return en ? "In the room page" : "في صفحة الغرفة";
        if ("task_open".equals(key)) return en ? "Open the page" : "افتح الصفحة";
        if ("not_marked".equals(key)) return en ? "Not counted" : "مش محسوب";
        if ("offline_note".equals(key)) {
            return en ? "The room is not answering. Your lessons and progress still work."
                      : "الغرفة مش بترد. الدروس والتقدم شغالين عادي.";
        }
        if ("accent".equals(key)) return en ? "Accent" : "لون التطبيق";
        if ("sign_out".equals(key)) return en ? "Sign out" : "خروج";
        if ("signed_in_as".equals(key)) return en ? "Signed in as" : "داخل باسم";
        if ("no_account_yet".equals(key)) return en ? "No account yet" : "مفيش حساب لسه";
        if ("retry".equals(key)) return en ? "Try again" : "جرّب تاني";
        return key;
    }

    static String s(MainActivity a, String key) { return a.content.s(key, a.store.lang()); }

    private static LinearLayout page(MainActivity a) {
        LinearLayout l = Ui.column(a);
        l.setPadding(Ui.dp(a, 14), Ui.dp(a, 12), Ui.dp(a, 14), Ui.dp(a, 18));
        l.setBackgroundColor(a.th.bg);
        return l;
    }

    private static ScrollView scrolled(MainActivity a, View v) {
        ScrollView s = Ui.scroll(a, v);
        s.setBackgroundColor(a.th.bg);
        return s;
    }

    private static TextView heading(MainActivity a, String text) {
        TextView t = Ui.text(a, text, 19f, a.th.fg, true);
        t.setPadding(0, 0, 0, Ui.dp(a, 8));
        return t;
    }

    private static TextView label(MainActivity a, String text) {
        TextView t = Ui.text(a, text, 12f, a.th.fgDim, true);
        t.setPadding(0, Ui.dp(a, 2), 0, Ui.dp(a, 6));
        return t;
    }

    private static LinearLayout bar(MainActivity a, int done, int total) {
        LinearLayout holder = new LinearLayout(a);
        holder.setOrientation(LinearLayout.HORIZONTAL);
        holder.setBackground(Ui.round(a, a.th.cardAlt, 999));
        holder.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(a, 7)));
        View fill = new View(a);
        fill.setBackground(Ui.round(a, a.th.accent, 999));
        float frac = total <= 0 ? 0f : Math.min(1f, (float) done / (float) total);
        holder.addView(fill, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, frac));
        View rest = new View(a);
        holder.addView(rest, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f - frac));
        return holder;
    }

    /* ---------- the account ---------- */

    static View welcome(final MainActivity a) {
        LinearLayout p = page(a);
        LinearLayout brand = Ui.row(a);
        TextView mark = Ui.text(a, "الحياة", 26f, a.th.accent, true);
        brand.addView(mark);
        p.addView(brand);
        p.addView(Ui.text(a, s(a, "licence"), 11.5f, a.th.fgDim, false));
        p.addView(Ui.gap(a, 18));

        LinearLayout card = Ui.card(a, a.th);
        card.addView(Ui.text(a, s(a, "name_lbl"), 14f, a.th.fg, true));
        card.addView(Ui.gap(a, 8));

        final EditText name = new EditText(a);
        name.setHint(s(a, "name_ph"));
        name.setTextColor(a.th.fg);
        name.setHintTextColor(a.th.fgDim);
        name.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        name.setSingleLine(true);
        name.setContentDescription("field:name");
        card.addView(name);

        card.addView(Ui.gap(a, 10));
        final EditText pin = new EditText(a);
        pin.setHint(s(a, "pin_ph"));
        pin.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        pin.setTextColor(a.th.fg);
        pin.setHintTextColor(a.th.fgDim);
        pin.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        pin.setSingleLine(true);
        pin.setContentDescription("field:pin");
        card.addView(pin);

        final TextView msg = Ui.text(a, "", 12.5f, a.th.danger, false);
        msg.setPadding(0, Ui.dp(a, 8), 0, 0);
        card.addView(msg);

        card.addView(Ui.gap(a, 10));
        Button enter = Ui.button(a, a.th, s(a, "sign_in"), v -> account(a, name, pin, msg, false));
        card.addView(enter);
        card.addView(Ui.gap(a, 8));
        Button create = Ui.ghost(a, a.th, s(a, "create_account"), v -> account(a, name, pin, msg, true));
        card.addView(create);
        p.addView(card);
        return scrolled(a, p);
    }

    private static void account(final MainActivity a, EditText name, EditText pin, TextView msg, final boolean create) {
        final String n = name.getText().toString().trim();
        final String p = pin.getText().toString().trim();
        if (n.length() < 2) { msg.setText(s(a, "name_short")); return; }
        if (!p.matches("[0-9]{4,8}")) { msg.setText(s(a, "pin_bad")); return; }
        msg.setText(s(a, "saving"));
        new Thread(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("mode", create ? "create" : "login");
                body.put("name", n);
                body.put("pin", p);
                final JSONObject r = Api.post(a.base + "/account", body);
                a.runOnUiThread(() -> {
                    if (r.optBoolean("ok", false)) {
                        a.signedIn(r.optString("token", ""), r.optString("name", n));
                        return;
                    }
                    String err = r.optString("error", "");
                    String say;
                    if ("taken".equals(err)) say = s(a, "name_taken");
                    else if ("wrong_pin".equals(err)) say = s(a, "pin_wrong");
                    else if ("no_account".equals(err)) say = s(a, "no_account");
                    else if ("bad_input".equals(err)) say = s(a, "pin_bad");
                    else say = s(a, "name_fail");
                    msg.setText(say);
                });
            } catch (Exception e) {
                a.runOnUiThread(() -> msg.setText(s(a, "room_offline")));
            }
        }, "account").start();
    }

    /* ---------- the room ---------- */

    static View room(final MainActivity a) {
        LinearLayout p = page(a);

        LinearLayout head = Ui.row(a);
        head.addView(Ui.text(a, "الحياة", 20f, a.th.fg, true));
        head.addView(Ui.fill(a));
        head.addView(Ui.chip(a, a.th, a.people.length() + " " + s(a, "live")));
        p.addView(head);
        p.addView(Ui.gap(a, 10));

        LinearLayout peopleCard = Ui.card(a, a.th);
        peopleCard.addView(label(a, s(a, "live")));
        LinearLayout peopleRow = Ui.row(a);
        if (a.people.length() == 0) {
            peopleRow.addView(Ui.text(a, s(a, a.connected ? "room_empty" : "room_offline"), 13f, a.th.fgDim, false));
        } else {
            for (int i = 0; i < a.people.length() && i < 8; i++) {
                JSONObject person = a.people.optJSONObject(i);
                if (person == null) continue;
                LinearLayout one = Ui.column(a);
                one.setGravity(Gravity.CENTER);
                TextView av = Ui.text(a, String.valueOf(person.optString("name", "?").trim().charAt(0)),
                        16f, a.th.accent, true);
                av.setGravity(Gravity.CENTER);
                av.setBackground(Ui.round(a, a.th.accentSoft, 999));
                LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(Ui.dp(a, 38), Ui.dp(a, 38));
                one.addView(av, ap);
                TextView nm = Ui.text(a, person.optString("name", ""), 11f, a.th.fgDim, false);
                nm.setGravity(Gravity.CENTER);
                nm.setMaxWidth(Ui.dp(a, 64));
                one.addView(nm);
                LinearLayout.LayoutParams op = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                op.rightMargin = Ui.dp(a, 12);
                peopleRow.addView(one, op);
            }
        }
        peopleCard.addView(peopleRow);
        p.addView(peopleCard);

        LinearLayout chatCard = Ui.card(a, a.th);
        chatCard.addView(label(a, s(a, "chat") + " · " + a.messages.length()));
        if (a.messages.length() == 0) {
            chatCard.addView(Ui.text(a, s(a, a.connected ? "chat_empty" : "room_offline"), 13f, a.th.fgDim, false));
        }
        for (int i = 0; i < a.messages.length(); i++) {
            JSONObject m = a.messages.optJSONObject(i);
            if (m == null) continue;
            LinearLayout line = Ui.column(a);
            line.setPadding(0, Ui.dp(a, 6), 0, Ui.dp(a, 6));
            line.addView(Ui.text(a, m.optString("from", ""), 11.5f, a.th.accent, true));
            line.addView(Ui.text(a, m.optString("text", ""), 14f, a.th.fg, false));
            chatCard.addView(line);
        }
        p.addView(chatCard);

        LinearLayout sendRow = Ui.row(a);
        final EditText input = new EditText(a);
        input.setHint(s(a, "type_msg"));
        input.setTextColor(a.th.fg);
        input.setHintTextColor(a.th.fgDim);
        input.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        input.setSingleLine(true);
        input.setBackground(Ui.stroke(a, a.th.card, a.th.line, 1, 14));
        input.setPadding(Ui.dp(a, 12), Ui.dp(a, 8), Ui.dp(a, 12), Ui.dp(a, 8));
        sendRow.addView(input, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button send = Ui.button(a, a.th, s(a, "chat"), v -> {
            String text = input.getText().toString().trim();
            if (text.isEmpty()) return;
            input.setText("");
            a.sendMessage(text);
        });
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sp.leftMargin = Ui.dp(a, 8);
        sendRow.addView(send, sp);
        p.addView(sendRow);
        return scrolled(a, p);
    }

    /* ---------- the lessons ---------- */

    static View subjects(final MainActivity a) {
        LinearLayout p = page(a);
        p.addView(heading(a, s(a, "subjects")));
        JSONObject progress = a.progress();
        int[] all = Content.stats(a.content, null, progress);
        LinearLayout top = Ui.card(a, a.th);
        top.addView(Ui.text(a, s(a, "progress"), 12f, a.th.fgDim, true));
        top.addView(Ui.text(a, all[0] + " " + s(a, "of") + " " + all[1] + " " + s(a, "lessons"), 15f, a.th.fg, true));
        top.addView(Ui.gap(a, 8));
        top.addView(bar(a, all[0], all[1]));
        p.addView(top);

        for (int i = 0; i < a.content.subjects.length(); i++) {
            final JSONObject sub = a.content.subjects.optJSONObject(i);
            if (sub == null) continue;
            int[] st = Content.stats(a.content, sub, progress);
            LinearLayout card = Ui.card(a, a.th);
            card.setOnClickListener(v -> a.go("subject", sub.optString("id")));
            LinearLayout row = Ui.row(a);
            row.addView(Ui.text(a, Content.loc(sub, "name", a.store.lang()), 16f, a.th.fg, true));
            row.addView(Ui.fill(a));
            row.addView(Ui.chip(a, a.th, st[0] + "/" + st[1]));
            card.addView(row);
            TextView desc = Ui.text(a, Content.loc(sub, "desc", a.store.lang()), 12.5f, a.th.fgDim, false);
            desc.setPadding(0, Ui.dp(a, 4), 0, Ui.dp(a, 8));
            card.addView(desc);
            card.addView(bar(a, st[0], st[1]));
            p.addView(card);
        }
        return scrolled(a, p);
    }

    static View subject(final MainActivity a, String id) {
        LinearLayout p = page(a);
        JSONObject sub = a.content.subject(id);
        if (sub == null) { p.addView(Ui.text(a, "?", 14f, a.th.fg, false)); return scrolled(a, p); }
        Button back = Ui.ghost(a, a.th, s(a, "back"), v -> a.go("subjects"));
        p.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        p.addView(Ui.gap(a, 10));
        p.addView(heading(a, Content.loc(sub, "name", a.store.lang())));
        JSONObject progress = a.progress();
        JSONArray units = sub.optJSONArray("units");
        for (int u = 0; units != null && u < units.length(); u++) {
            JSONObject unit = units.optJSONObject(u);
            if (unit == null) continue;
            p.addView(label(a, Content.loc(unit, "title", a.store.lang())));
            JSONArray ls = unit.optJSONArray("lessons");
            for (int i = 0; ls != null && i < ls.length(); i++) {
                final JSONObject l = ls.optJSONObject(i);
                if (l == null) continue;
                LinearLayout card = Ui.card(a, a.th);
                card.setOnClickListener(v -> a.go("lesson", l.optString("id")));
                LinearLayout row = Ui.row(a);
                boolean done = Content.isDone(progress, l);
                row.addView(Ui.text(a, done ? "✓" : "•", 15f, done ? a.th.ok : a.th.fgDim, true));
                TextView title = Ui.text(a, Content.loc(l, "title", a.store.lang()), 14.5f, a.th.fg, false);
                title.setPadding(Ui.dp(a, 8), 0, 0, 0);
                row.addView(title);
                row.addView(Ui.fill(a));
                int exDone = Content.exercisesDone(progress, l);
                JSONArray ex = l.optJSONArray("ex");
                row.addView(Ui.chip(a, a.th, exDone + "/" + (ex == null ? 0 : ex.length())));
                card.addView(row);
                p.addView(card);
            }
        }
        return scrolled(a, p);
    }

    static View lesson(final MainActivity a, String id) {
        LinearLayout p = page(a);
        final JSONObject lesson = a.content.lesson(id);
        if (lesson == null) { p.addView(Ui.text(a, "?", 14f, a.th.fg, false)); return scrolled(a, p); }
        String lang = a.store.lang();

        Button back = Ui.ghost(a, a.th, s(a, "back"), v -> a.go("subject", a.content.subjectIdOfLesson(id)));
        p.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        p.addView(Ui.gap(a, 10));
        p.addView(heading(a, Content.loc(lesson, "title", lang)));

        LinearLayout meta = Ui.row(a);
        meta.addView(Ui.chip(a, a.th, lesson.optInt("mins", 0) + " " + s(a, "minutes")));
        JSONObject progress = a.progress();
        int exDone = Content.exercisesDone(progress, lesson);
        JSONArray exs = lesson.optJSONArray("ex");
        int exTotal = exs == null ? 0 : exs.length();
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        mp.leftMargin = Ui.dp(a, 8);
        meta.addView(Ui.chip(a, a.th, exDone + "/" + exTotal), mp);
        p.addView(meta);
        p.addView(Ui.gap(a, 10));

        String goal = Content.loc(lesson, "goal", lang);
        if (!goal.isEmpty()) {
            LinearLayout g = Ui.card(a, a.th);
            g.addView(label(a, s(a, "goal")));
            g.addView(Ui.text(a, goal, 14f, a.th.fg, false));
            p.addView(g);
        }

        JSONArray blocks = lesson.optJSONArray("blocks");
        for (int i = 0; blocks != null && i < blocks.length(); i++) {
            JSONObject b = blocks.optJSONObject(i);
            if (b == null) continue;
            String t = b.optString("t", "p");
            if ("words".equals(t)) {
                LinearLayout card = Ui.card(a, a.th);
                card.addView(label(a, s(a, "words")));
                JSONArray items = b.optJSONArray("items");
                for (int k = 0; items != null && k < items.length(); k++) {
                    JSONArray pair = items.optJSONArray(k);
                    if (pair == null) continue;
                    LinearLayout row = Ui.row(a);
                    row.addView(Ui.text(a, pair.optString(0, ""), 14f, a.th.fg, true));
                    row.addView(Ui.fill(a));
                    row.addView(Ui.text(a, pair.optString(1, ""), 14f, a.th.fgDim, false));
                    row.setPadding(0, Ui.dp(a, 4), 0, Ui.dp(a, 4));
                    card.addView(row);
                }
                p.addView(card);
            } else if ("tbl".equals(t)) {
                LinearLayout card = Ui.card(a, a.th);
                JSONArray head = b.optJSONArray("head");
                if (head != null) {
                    LinearLayout row = Ui.row(a);
                    for (int k = 0; k < head.length(); k++) {
                        TextView th = Ui.text(a, head.optString(k, ""), 12.5f, a.th.fgDim, true);
                        row.addView(th, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                    }
                    card.addView(row);
                    card.addView(Ui.gap(a, 4));
                }
                JSONArray rows = b.optJSONArray("rows");
                for (int k = 0; rows != null && k < rows.length(); k++) {
                    JSONArray r = rows.optJSONArray(k);
                    if (r == null) continue;
                    LinearLayout row = Ui.row(a);
                    for (int j = 0; j < r.length(); j++) {
                        TextView cell = Ui.text(a, r.optString(j, ""), 13.5f, a.th.fg, false);
                        row.addView(cell, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                    }
                    row.setPadding(0, Ui.dp(a, 3), 0, Ui.dp(a, 3));
                    card.addView(row);
                }
                p.addView(card);
            } else if ("ex".equals(t)) {
                LinearLayout card = Ui.card(a, a.th);
                card.addView(label(a, Content.loc(b, "title", lang).isEmpty() ? s(a, "example") : Content.loc(b, "title", lang)));
                JSONArray lines = b.optJSONArray("lines");
                for (int k = 0; lines != null && k < lines.length(); k++) {
                    JSONObject line = lines.optJSONObject(k);
                    TextView tv = Ui.text(a, Content.loc(line, lang), 13.5f, a.th.fg, false);
                    tv.setPadding(0, Ui.dp(a, 3), 0, Ui.dp(a, 3));
                    card.addView(tv);
                }
                p.addView(card);
            } else if ("note".equals(t)) {
                LinearLayout card = Ui.card(a, a.th);
                card.setBackground(Ui.stroke(a, a.th.accentSoft, a.th.accentLine, 1, 16));
                card.addView(label(a, s(a, "note")));
                card.addView(Ui.text(a, Content.loc(b, lang), 13.5f, a.th.fg, false));
                p.addView(card);
            } else {
                LinearLayout card = Ui.card(a, a.th);
                card.addView(Ui.text(a, Content.loc(b, lang), 14.5f, a.th.fg, false));
                p.addView(card);
            }
        }

        if (exTotal > 0) {
            p.addView(Ui.gap(a, 6));
            p.addView(heading(a, s(a, "exercises")));
            for (int i = 0; i < exTotal; i++) {
                JSONObject e = exs.optJSONObject(i);
                if (e == null) continue;
                p.addView(exercise(a, id, i, e));
            }
        }
        return scrolled(a, p);
    }

    /** One exercise. Choice and fill are marked here; a task is not marked at all - see the note below. */
    private static View exercise(final MainActivity a, final String lessonId, final int index, final JSONObject e) {
        String lang = a.store.lang();
        String type = e.optString("type", "choice");
        LinearLayout card = Ui.card(a, a.th);
        card.addView(label(a, (index + 1) + " / " + type));
        card.addView(Ui.text(a, Content.loc(e, "q", lang), 14.5f, a.th.fg, false));
        card.addView(Ui.gap(a, 8));

        JSONObject prog = a.progress().optJSONObject(lessonId);
        JSONObject exMap = prog == null ? null : prog.optJSONObject("ex");
        boolean already = exMap != null && exMap.optBoolean(String.valueOf(index), false);

        if ("task".equals(type)) {
            /* A task is done in the room page - a mock Office window the page draws and checks. The app does
               not have that window, so it cannot mark it, and marking it anyway would tell a learner they
               finished something they never did. The card says so, in his language, and carries no control
               that writes progress. */
            LinearLayout note = Ui.column(a);
            note.setPadding(Ui.dp(a, 10), Ui.dp(a, 8), Ui.dp(a, 10), Ui.dp(a, 8));
            note.setBackground(Ui.stroke(a, a.th.cardAlt, a.th.line, 1, 12));
            note.addView(Ui.text(a, app(a, "task_title"), 12f, a.th.accent, true));
            note.addView(Ui.text(a, app(a, "task_here"), 13f, a.th.fgDim, false));
            card.addView(note);
            card.addView(Ui.gap(a, 6));
            card.addView(Ui.chip(a, a.th, app(a, "not_marked")));
            String why = Content.loc(e, "why", lang);
            if (!why.isEmpty()) {
                TextView w = Ui.text(a, why, 12.5f, a.th.fgDim, false);
                w.setPadding(0, Ui.dp(a, 6), 0, 0);
                card.addView(w);
            }
            return card;
        }

        final TextView verdict = Ui.text(a, already ? s(a, "correct") : "", 13f,
                already ? a.th.ok : a.th.fgDim, true);
        verdict.setPadding(0, Ui.dp(a, 8), 0, 0);

        if ("choice".equals(type)) {
            JSONArray opts = e.optJSONArray("opts");
            final int right = e.optInt("a", 0);
            for (int k = 0; opts != null && k < opts.length(); k++) {
                final int idx = k;
                Button b = Ui.ghost(a, a.th, opts.optString(k, ""), v -> {
                    if (idx == right) {
                        verdict.setTextColor(a.th.ok);
                        verdict.setText(s(a, "correct"));
                        if (!already) a.markExercise(lessonId, index);
                    } else {
                        verdict.setTextColor(a.th.danger);
                        verdict.setText(s(a, "wrong"));
                    }
                    String why = Content.loc(e, "why", a.store.lang());
                    if (!why.isEmpty()) verdict.setText(verdict.getText() + " — " + why);
                });
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.bottomMargin = Ui.dp(a, 6);
                card.addView(b, lp);
            }
        } else {
            final EditText answer = new EditText(a);
            answer.setHint(s(a, "your_answer"));
            answer.setTextColor(a.th.fg);
            answer.setHintTextColor(a.th.fgDim);
            answer.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
            answer.setSingleLine(true);
            answer.setBackground(Ui.stroke(a, a.th.cardAlt, a.th.line, 1, 12));
            answer.setPadding(Ui.dp(a, 12), Ui.dp(a, 8), Ui.dp(a, 12), Ui.dp(a, 8));
            card.addView(answer);
            card.addView(Ui.gap(a, 8));
            Button check = Ui.button(a, a.th, s(a, "check"), v -> {
                String got = answer.getText().toString().trim().toLowerCase();
                JSONArray accepts = e.optJSONArray("a");
                boolean ok = false;
                for (int k = 0; accepts != null && k < accepts.length(); k++) {
                    if (got.equals(String.valueOf(accepts.optString(k, "")).trim().toLowerCase())) ok = true;
                }
                verdict.setTextColor(ok ? a.th.ok : a.th.danger);
                verdict.setText(ok ? s(a, "correct") : s(a, "wrong"));
                String why = Content.loc(e, "why", a.store.lang());
                if (!why.isEmpty()) verdict.setText(verdict.getText() + " — " + why);
                if (ok && !already) a.markExercise(lessonId, index);
            });
            card.addView(check);
        }
        card.addView(verdict);
        return card;
    }

    /* ---------- progress ---------- */

    static View progress(final MainActivity a) {
        LinearLayout p = page(a);
        p.addView(heading(a, s(a, "progress")));
        JSONObject prog = a.progress();
        int[] all = Content.stats(a.content, null, prog);
        LinearLayout top = Ui.card(a, a.th);
        top.addView(Ui.text(a, s(a, "lessons_done"), 12f, a.th.fgDim, true));
        top.addView(Ui.text(a, all[0] + " " + s(a, "of") + " " + all[1], 22f, a.th.accent, true));
        top.addView(Ui.gap(a, 8));
        top.addView(bar(a, all[0], all[1]));
        p.addView(top);
        for (int i = 0; i < a.content.subjects.length(); i++) {
            JSONObject sub = a.content.subjects.optJSONObject(i);
            if (sub == null) continue;
            int[] st = Content.stats(a.content, sub, prog);
            LinearLayout card = Ui.card(a, a.th);
            LinearLayout row = Ui.row(a);
            row.addView(Ui.text(a, Content.loc(sub, "name", a.store.lang()), 14.5f, a.th.fg, true));
            row.addView(Ui.fill(a));
            row.addView(Ui.text(a, st[0] + "/" + st[1], 13f, a.th.fgDim, false));
            card.addView(row);
            card.addView(Ui.gap(a, 8));
            card.addView(bar(a, st[0], st[1]));
            p.addView(card);
        }
        if (all[0] == 0) {
            LinearLayout card = Ui.card(a, a.th);
            card.addView(Ui.text(a, s(a, "nothing_done"), 14f, a.th.fg, true));
            card.addView(Ui.text(a, s(a, "nothing_done_hint"), 12.5f, a.th.fgDim, false));
            p.addView(card);
        }
        return scrolled(a, p);
    }

    /* ---------- settings ---------- */

    static View settings(final MainActivity a) {
        LinearLayout p = page(a);
        p.addView(heading(a, s(a, "settings")));

        LinearLayout lang = Ui.card(a, a.th);
        lang.addView(label(a, s(a, "lang")));
        LinearLayout langRow = Ui.row(a);
        langRow.addView(choiceButton(a, "العربية", "ar".equals(a.store.lang()), v -> a.setLang("ar")));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = Ui.dp(a, 8);
        langRow.addView(choiceButton(a, "English", "en".equals(a.store.lang()), v -> a.setLang("en")), lp);
        lang.addView(langRow);
        p.addView(lang);

        LinearLayout theme = Ui.card(a, a.th);
        theme.addView(label(a, s(a, "theme")));
        LinearLayout themeRow = Ui.row(a);
        themeRow.addView(choiceButton(a, s(a, "theme_system"), "system".equals(a.store.theme()), v -> a.setTheme("system")));
        themeRow.addView(choiceButton(a, s(a, "theme_light"), "light".equals(a.store.theme()), v -> a.setTheme("light")));
        themeRow.addView(choiceButton(a, s(a, "theme_dark"), "dark".equals(a.store.theme()), v -> a.setTheme("dark")));
        theme.addView(themeRow);
        p.addView(theme);

        LinearLayout accent = Ui.card(a, a.th);
        accent.addView(label(a, app(a, "accent")));
        LinearLayout swatches = Ui.row(a);
        float[] hues = {172f, 205f, 262f, 330f, 20f, 45f};
        for (final float h : hues) {
            View dot = new View(a);
            dot.setBackground(Ui.round(a, Theme.hsv(h, 0.62f, 0.72f), 999));
            LinearLayout.LayoutParams dp = new LinearLayout.LayoutParams(Ui.dp(a, 30), Ui.dp(a, 30));
            dp.rightMargin = Ui.dp(a, 10);
            dot.setOnClickListener(v -> a.setHue(h));
            swatches.addView(dot, dp);
        }
        accent.addView(swatches);
        p.addView(accent);

        LinearLayout account = Ui.card(a, a.th);
        account.addView(label(a, s(a, "name_lbl")));
        account.addView(Ui.text(a, a.store.name().isEmpty() ? app(a, "no_account_yet") : a.store.name(), 15f, a.th.fg, true));
        account.addView(Ui.gap(a, 8));
        account.addView(Ui.ghost(a, a.th, app(a, "sign_out"), v -> a.signOut()));
        p.addView(account);

        LinearLayout about = Ui.card(a, a.th);
        about.addView(Ui.text(a, s(a, "licence"), 12f, a.th.fgDim, false));
        String vn;
        try {
            vn = a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionName;
        } catch (Exception e) {
            vn = "";
        }
        about.addView(Ui.text(a, s(a, "version") + " " + vn, 12f, a.th.fgDim, false));
        p.addView(about);
        return scrolled(a, p);
    }

    private static Button choiceButton(final MainActivity a, String label, boolean on, View.OnClickListener click) {
        Button b = on ? Ui.button(a, a.th, label, click) : Ui.ghost(a, a.th, label, click);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = Ui.dp(a, 8);
        b.setLayoutParams(lp);
        return b;
    }
}
