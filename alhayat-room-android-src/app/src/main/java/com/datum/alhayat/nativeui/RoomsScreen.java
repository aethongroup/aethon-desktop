package com.datum.alhayat.nativeui;

import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/* Who is in the room right now, read from the same /state the page reads. This is the screen the app
   opens on once there is an account. The room itself and the classroom are the next screens; until
   they exist this one shows presence and says what the account is, which is true, rather than a
   placeholder pretending to be them. */
final class RoomsScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private LinearLayout list;
    private TextView status;
    private UpdateRow upd;

    RoomsScreen(NativeRoot r) { this.root = r; }

    @Override public String name() { return "rooms"; }

    /* THE NOW BLOCK, AND THE ONE ACTION IT CARRIES. Main, 2026-12-25, from the directions lane: the home gains a block
       that is the thing happening now - a room that is live - with what it is, how many are inside and exactly one
       action, and it is the only coloured element on the screen. When nothing is live the block does not exist at all:
       no empty box, and the standalone action below stands as it does today. So the action lives in the block while a
       room is live and outside it while one is not; two controls that open the same room would be two actions.
       WHAT THE SERVER DOES NOT SEND YET: how long the room has been running. /state answers people and count and nothing
       else, so the block shows the count now and reads a startedAt the day the Worker sends one - it does not invent a
       clock, and it does not print "0 دقيقة". */
    private LinearLayout nowBlock;
    private TextView nowLine;
    private android.widget.Button openBtn;
    @Override public NativeRoot.Screen fresh() { return new RoomsScreen(root); }
    @Override public boolean back() { return false; }

    @Override public View build(final NativeRoot r) {
        /* THE SCREEN HE SAID LOOKS GENERATED, REBUILT INSIDE THE SAME LOOK.
           Measured 2026-12-23 on the 1.5.20 frames and on run 51310468949, and named by the owner on 23
           December ("the current one is good, we need improvements to the look and design"): three
           equal-weight buttons where only one of them is the thing to do, a four-word empty state drawn as a
           block as heavy as the actions, an update card competing with the content, half the screen empty
           below the buttons, and every element the same rounded card at the same weight. What changed:
           one primary action in the accent and nothing else in it; the two destinations are rows with a
           hairline, not buttons; the empty state is a line of text; the update offer is a slim line; the
           room's own block is the one card on the screen and it takes the space the void used to hold, with
           the people in the room and the lessons to pick up. Two radii on the whole screen. */
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 16);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        /* the header: the name and the line under it, with the two switches at the end of the same row, so
           the switches stop being a block of their own */
        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        /* TOP, not CENTER_VERTICAL: measured on the first frames of this rebuild (run 51316429239, phone), the
           subtitle wraps to two lines and the two switches then sit beside the second line, reading as if they
           belonged to it. */
        head.setGravity(Gravity.TOP);
        LinearLayout names = new LinearLayout(r.act);
        names.setOrientation(LinearLayout.VERTICAL);
        r.headTitle(names, root.t("الحياة","Al-Hayat"), 26f);
        String nm = r.name();
        r.headSub(names, nm == null ? root.t("مرخص من وزارة العمل","Licensed by the Ministry of Labour")
                : NativeRoot.bidi(root.t("أهلاً ","Hello ") + nm + root.t(" · مرخص من وزارة العمل"," · Licensed by the Ministry of Labour")));
        LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        head.addView(names, nlp);

        Button langBtn = ghost(r, "ar".equals(r.lang()) ? "EN" : "ع");
        langBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { r.setLang("ar".equals(r.lang()) ? "en" : "ar"); }
        });
        head.addView(langBtn);

        Button themeBtn = ghost(r, r.dark() ? "\u2600" : "\u263e");
        themeBtn.setContentDescription(r.dark() ? "theme-toggle dark" : "theme-toggle light");
        LinearLayout.LayoutParams thlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        thlp.setMarginStart(Palette.dp(r.act, 4));
        themeBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { r.setTheme(r.dark() ? "light" : "dark"); }
        });
        head.addView(themeBtn, thlp);
        col.addView(head);

        /* the update offer: one slim line, not a card at the top of the screen */
        upd = new UpdateRow(r);
        LinearLayout.LayoutParams ulp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        ulp.topMargin = Palette.dp(r.act, 6);
        col.addView(upd.view(), ulp);
        upd.view().setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { upd.ask(); }
        });
        upd.check();

        /* THE ROOM'S STATE IS A LINE, NOT A SURFACE. Measured on the first frames of this rebuild (run
           51316429239): the card was given the remaining height and became a large white block holding two
           short lines - the void again, wearing a card. A card is for content that fills it. */
        /* THE LABEL GOES AND THE VALUE STANDS ALONE. Measured on run 51319354321: subtitle, "In the room" and
           "Nobody in the room" were three lines of the same colour at similar weights and even spacing, so the
           eye read three equal things before it reached the button. "Nobody in the room" says everything the
           label was going to say, so the label is gone and the value is louder than the line above it. */
        nowBlock = new LinearLayout(r.act);
        nowBlock.setOrientation(LinearLayout.VERTICAL);
        nowBlock.setVisibility(android.view.View.GONE);
        nowBlock.setBackground(r.p.glassPane(Palette.RADIUS_SURFACE, r.act));
        int np = Palette.dp(r.act, 16);
        nowBlock.setPadding(np, np, np, np);
        LinearLayout.LayoutParams nblp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        nblp.topMargin = Palette.dp(r.act, 10);
        col.addView(nowBlock, nblp);
        TextView nowK = new TextView(r.act);
        nowK.setText(root.t("دلوقتي في الغرفة","Happening now"));
        nowK.setTextSize(12f);
        nowK.setTextColor(r.p.accent);
        nowBlock.addView(nowK);
        nowLine = new TextView(r.act);
        nowLine.setTextSize(17f);
        nowLine.setTextColor(r.p.text);
        nowLine.setPadding(0, Palette.dp(r.act, 4), 0, Palette.dp(r.act, 10));
        nowBlock.addView(nowLine);

        status = new TextView(r.act);
        status.setTextSize(15f);
        status.setTextColor(r.p.text);
        status.setText(root.t("بيسأل الغرفة…","Asking the room…"));
        status.setPadding(0, Palette.dp(r.act, 14), 0, Palette.dp(r.act, 2));
        col.addView(status);

        list = new LinearLayout(r.act);
        list.setOrientation(LinearLayout.VERTICAL);
        col.addView(list);

        /* THE ONE ACTION. The room is what the screen is for; the two destinations below are rows. */
        android.widget.Button open = new android.widget.Button(r.act);
        open.setText(root.t("افتح الغرفة","Open the room"));
        open.setAllCaps(false);
        open.setTextSize(16f);
        open.setTextColor(r.p.actionInk);
        open.setBackground(r.p.rounded(r.p.actionFill, Palette.RADIUS_SURFACE, r.act));
        open.setStateListAnimator(null);
        LinearLayout.LayoutParams olp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 54));
        olp.topMargin = Palette.dp(r.act, 16);
        col.addView(open, olp);
        openBtn = open;
        /* the same action inside the block, and the two are never both visible */
        android.widget.Button inNow = new android.widget.Button(r.act);
        inNow.setText(root.t("ادخل الغرفة","Enter the room"));
        inNow.setAllCaps(false);
        inNow.setTextSize(15f);
        inNow.setTextColor(r.p.actionInk);
        inNow.setBackground(r.p.rounded(r.p.actionFill, Palette.RADIUS_SMALL, r.act));
        inNow.setStateListAnimator(null);
        inNow.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { r.go(new RoomScreen(r)); }
        });
        nowBlock.addView(inNow, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 46)));
        open.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { r.go(new RoomScreen(r)); }
        });

        /* the two destinations: rows with a hairline, at the weight a destination has, not the weight an
           action has. The room-lessons row keeps the handle the walk taps by name. */
        col.addView(dest(r, root.t("دروس الغرفة","Room lessons"), "room-lessons", new View.OnClickListener() {
            @Override public void onClick(View v) { r.go(new SubjectsScreen(r)); }
        }));
        /* THE ENTRY FOLLOWS THE FILE. The classroom page is no longer part of this app - build-apk.sh refuses an
           APK that carries it - so this row is drawn only when the packaged page is really there. A row that opens
           on "this isn't in this build" is a dead end, and the absence of the file is the product's own decision,
           not a failure to explain on the glass. Asked of the package and not of a constant: the day a build
           carries the page again, the row comes back with it and nothing here has to be edited. */
        if (classroomPresent(r)) {
            col.addView(dest(r, root.t("الفصول","Classroom"), "classroom", new View.OnClickListener() {
                @Override public void onClick(View v) { r.go(new ClassroomScreen(r)); }
            }));
        }

        /* THE ONE CARD, AND IT HOLDS CONTENT THAT FILLS IT: the lessons to pick up, four of them. It hugs its
           own height instead of being stretched to the bottom of the screen. */
        LinearLayout card = new LinearLayout(r.act);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(r.p.glassPane(Palette.RADIUS_SURFACE, r.act));
        int cp = Palette.dp(r.act, 16);
        card.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.topMargin = Palette.dp(r.act, 16);
        col.addView(card, clp);
        card.addView(label(r, root.t("كمّل من هنا","Pick up from here")));
        java.util.List<String[]> recent = recentLessons(r);
        for (int i = 0; i < recent.size(); i++) {
            String[] l = recent.get(i);
            TextView row = new TextView(r.act);
            row.setText(NativeRoot.bidi(l[0] + " · " + l[1]));
            row.setTextSize(14f);
            row.setTextColor(r.p.text);
            row.setPadding(0, Palette.dp(r.act, 8), 0, Palette.dp(r.act, 8));
            card.addView(row);
        }

        refresh(r);
        return sc;
    }

    /* a section label: small, dim, no box - the opposite of a card */
    /* ONE BIT, ASKED OF THE PACKAGE ITSELF: is the classroom page inside this APK? A missing asset throws
       FileNotFoundException, which is the same "no" a 404 is on the page. Nothing is cached: this runs once per
       rooms screen build, and a stale answer here would be a row that outlives its file. */
    private static boolean classroomPresent(NativeRoot r) {
        java.io.InputStream in = null;
        try { in = r.act.getAssets().open("classroom.html"); return true; }
        catch (java.io.IOException e) { return false; }
        finally { if (in != null) { try { in.close(); } catch (java.io.IOException ignored) { } } }
    }

    private TextView label(NativeRoot r, String text) {
        TextView t = new TextView(r.act);
        t.setText(text);
        t.setTextSize(12f);
        t.setTextColor(r.p.textDim);
        return t;
    }

    /* a destination: label, a hairline under it, an arrow at the end. No fill, no accent, no shadow. */
    private LinearLayout dest(final NativeRoot r, String text, String handle, View.OnClickListener click) {
        LinearLayout row = new LinearLayout(r.act);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setContentDescription(handle);
        row.setMinimumHeight(Palette.dp(r.act, 48));
        TextView t = new TextView(r.act);
        t.setText(text);
        t.setTextSize(15f);
        t.setTextColor(r.p.text);
        row.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        TextView arrow = new TextView(r.act);
        arrow.setText("\u203a");
        arrow.setTextSize(18f);
        arrow.setTextColor(r.p.textDim);
        row.addView(arrow);
        row.setOnClickListener(click);
        LinearLayout wrap = new LinearLayout(r.act);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.addView(row);
        View line = new View(r.act);
        line.setBackgroundColor(r.p.line);
        wrap.addView(line, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Math.max(1, Palette.dp(r.act, 1) / 2)));
        return wrap;
    }

    /* the lessons to pick up: the first two of the first subject, named the way the lesson list names them */
    private java.util.List<String[]> recentLessons(NativeRoot r) {
        java.util.List<String[]> out = new java.util.ArrayList<String[]>();
        try {
            Course c = Course.load(r.act);
            JSONArray subjects = c.subjects();
            if (subjects == null || subjects.length() == 0) return out;
            JSONObject first = subjects.optJSONObject(0);
            String lang = "ar".equals(r.lang()) ? "ar" : "en";
            String subject = Course.text(first, "name", lang);
            JSONArray lessons = Course.lessons(first);
            for (int i = 0; i < lessons.length() && out.size() < 4; i++) {
                JSONObject l = lessons.optJSONObject(i);
                if (l == null) continue;
                out.add(new String[] { subject, Course.text(l, "title", lang) });
            }
        } catch (Throwable ignored) { }
        return out;
    }

    /* a switch on the header: text only. The accent is spent on the one action, so nothing else wears it. */
    private Button ghost(NativeRoot r, String label) {
        Button b = new Button(r.act);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(14f);
        b.setTextColor(r.p.textDim);
        b.setBackground(null);
        b.setStateListAnimator(null);
        int h = Palette.dp(r.act, 40);
        b.setPadding(Palette.dp(r.act, 10), 0, Palette.dp(r.act, 10), 0);
        b.setMinWidth(h);
        b.setMinimumWidth(h);
        b.setHeight(h);
        return b;
    }

    private void refresh(final NativeRoot r) {
        new Thread(new Runnable() {
            @Override public void run() {
                JSONObject d = null;
                String msg = null;
                final String[] settleNote = new String[1];
                /* A PENDING ACCOUNT SETTLES HERE, before anything asks the room who is in it. The account was made on
                   the device when there was no connection; the first request that reaches the room creates it there
                   with the same name and PIN, and the token it answers with becomes the session. If the name already
                   exists - the same person on another phone - the same PIN signs in to it instead of making a second
                   account. Nothing is invented: the two calls are the two the entry screen already made. */
                if (r.pending()) {
                    try {
                        JSONObject made = new JSONObject();
                        made.put("name", r.name());
                        made.put("pin", r.pendingPin() == null ? "" : r.pendingPin());
                        made.put("mode", "create");
                        JSONObject res = r.api.post("/account", made);
                        if (!res.optBoolean("ok") && "taken".equals(res.optString("error", ""))) {
                            JSONObject login = new JSONObject();
                            login.put("name", r.name());
                            login.put("pin", r.pendingPin() == null ? "" : r.pendingPin());
                            login.put("mode", "login");
                            res = r.api.post("/account", login);
                        }
                        if (res.optBoolean("ok")) r.pendingSettled(res.optString("token", ""));
                        else if ("wrong_pin".equals(res.optString("error", ""))) {
                            /* THE NAME IS ALREADY SOMEONE'S, WITH A DIFFERENT PIN. Nothing is merged and nothing is
                               duplicated: the account stays pending, the work on this device stays with it, and the
                               student is told which name is in the way. Silently making a second account here is how a
                               student's work disappears - the two accounts look alike and only one of them is his. */
                            settleNote[0] = root.t("الاسم ده موجود بالفعل بـ PIN تاني. شغلك على الجهاز محفوظ. ادخل بالـ PIN الصح.",
                                                   "That name already exists with a different PIN. Your work on this device is safe. Sign in with the right PIN.");
                        }
                    } catch (Exception ignored) {
                        /* still no connection: the account stays pending and the next open tries again */
                    }
                }
                try {
                    d = r.api.get("/state");
                } catch (Exception e) {
                    msg = root.t("مش قادر أوصل للغرفة دلوقتي. اتأكد من النت.","Cannot reach the room right now. Check the connection.");
                }
                final JSONObject st = d;
                final String err = msg;
                r.act.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        list.removeAllViews();
                        if (err != null) { status.setText(err); return; }
                        /* A MISSING ROUTE IS NOT A DEAD NETWORK, AND THE SCREEN MUST NOT APOLOGISE FOR THE WRONG ONE.
                           Measured 2026-12-25: this screen calls /state, the Worker had no such route, and the answer was
                           a 404 that this code turned into "مفيش حد في الغرفة" - a calm sentence about an empty room,
                           over a request that never worked. A refusal by the server is its own line, and only a request
                           that could not be made at all is the network's. */
                        String apiErr = st == null ? "" : st.optString("error", "");
                        if (apiErr.startsWith("http_")) {
                            status.setText(root.t("الغرفة مش بترد على السؤال ده. جرّب تحدّث البرنامج.",
                                                  "The room does not answer this question. Try updating the app."));
                            if (nowBlock != null) nowBlock.setVisibility(android.view.View.GONE);
                            if (openBtn != null) openBtn.setVisibility(android.view.View.VISIBLE);
                            return;
                        }
                        if (settleNote[0] != null) status.setText(settleNote[0]);
                        int count = st.optInt("count", 0);
                        status.setText(count == 0 ? root.t("مفيش حد في الغرفة","Nobody in the room") : count + root.t(" في الغرفة"," in the room"));
                        /* A LIVE ROOM IS THE NOW BLOCK; an empty one is the line it always was, and the standalone action
                           is the only action while nothing is happening. */
                        boolean live = count > 0;
                        nowBlock.setVisibility(live ? android.view.View.VISIBLE : android.view.View.GONE);
                        if (openBtn != null) openBtn.setVisibility(live ? android.view.View.GONE : android.view.View.VISIBLE);
                        if (live) {
                            long startedAt = st.optLong("startedAt", 0L);
                            String running = "";
                            if (startedAt > 0) {
                                long mins = Math.max(1L, (System.currentTimeMillis() - startedAt) / 60000L);
                                running = root.t(" · شغالة من ", " · running for ") + mins + root.t(" دقيقة", " min");
                            }
                            nowLine.setText(root.t("الغرفة", "The room") + " · " + count
                                    + root.t(" طالب", count == 1 ? " student" : " students") + running);
                        }
                        JSONArray people = st.optJSONArray("people");
                        if (people == null) return;
                        for (int i = 0; i < people.length(); i++) {
                            JSONObject p = people.optJSONObject(i);
                            if (p == null) continue;
                            TextView row = new TextView(r.act);
                            row.setText(p.optString("name", p.optString("id", "")));
                            row.setTextSize(15f);
                            row.setTextColor(r.p.text);
                            row.setPadding(0, Palette.dp(r.act, 8), 0, Palette.dp(r.act, 8));
                            list.addView(row);
                        }
                    }
                });
            }
        }).start();
    }
}
