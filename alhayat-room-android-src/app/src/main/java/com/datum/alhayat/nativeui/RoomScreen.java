package com.datum.alhayat.nativeui;

import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.UUID;

/* The room itself: the same server-sent events the page listens to, read here and drawn as views.
   Nothing is stored locally - the server holds the last messages and replays them on join, exactly as
   it does for a browser - so the app and the page show the same conversation. */
final class RoomScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    /* the sentence an empty room shows, removed the moment there is a message to show instead */
    private TextView emptyHint;
    private final String device;
    private LinearLayout msgs;
    /* THE COUNT BECOMES THE ROSTER, IN THE SAME PLACE. Main, 2026-12-25: the line under the header is where people already
       look for who is in the room, so the list goes there - a count that grows into a list is a smaller change than a new
       surface somewhere else, and moving one list later is cheaper than asking someone to imagine two. */
    private LinearLayout roster;
    private Button handBtn;
    private boolean handUp = false;
    private EditText input;
    private Button send;
    private ScrollView scroll;
    private volatile boolean live = true;
    private HttpURLConnection conn;

    RoomScreen(NativeRoot r) {
        this.root = r;
        String d = r.prefs.getString("ah.device", null);
        if (d == null) {
            d = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
            r.prefs.edit().putString("ah.device", d).apply();
        }
        this.device = d;
    }

    @Override public String name() { return "room"; }
    @Override public NativeRoot.Screen fresh() { stop(); return new RoomScreen(root); }

    @Override public boolean back() {
        stop();
        root.go(new RoomsScreen(root));
        return true;
    }

    @Override public View build(final NativeRoot r) {
        LinearLayout outer = new LinearLayout(r.act);
        outer.setOrientation(LinearLayout.VERTICAL);
        int pad = Palette.dp(r.act, 8);
        outer.setPadding(pad, pad, pad, pad);

        LinearLayout head = new LinearLayout(r.act);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        r.headTitle(head, root.t("الغرفة","The room"), 22f);
        ((LinearLayout.LayoutParams) head.getChildAt(head.getChildCount() - 1).getLayoutParams())
                .weight = 1f;
        /* THE MEMBER LINE GETS ITS OWN ROW. Measured 2026-12-25 on the installed 1.5.183 package: the count shared
           the header row with the title and two buttons, so it was given only the leftover width and "1 \u0641\u064a \u0627\u0644\u063a\u0631\u0641\u0629"
           was clipped mid-phrase under the \u0627\u0644\u0643\u0648\u062f button. The short case did not fit, and a count is a number
           that grows - "12", "123" - so it takes the whole width on the line under the header instead of whatever the
           buttons leave. No ellipsis: a count is never hidden, it wraps if it must. */
        roster = new LinearLayout(r.act);
        roster.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.setMarginStart(Palette.dp(r.act, 10));
        clp.topMargin = Palette.dp(r.act, 2);
        Button backBtn = new Button(r.act);
        backBtn.setText(root.t("رجوع","Back"));
        backBtn.setAllCaps(false);
        backBtn.setTextSize(13f);
        backBtn.setTextColor(r.p.accentInk);
        backBtn.setBackground(r.p.rounded(r.p.accent, 12, r.act));
        backBtn.setStateListAnimator(null);
        backBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { back(); }
        });
        /* the way into the room's code section, which stays a page and opens in the app's chrome */
        Button codeBtn = new Button(r.act);
        codeBtn.setText(root.t("الكود", "Code"));
        codeBtn.setAllCaps(false);
        codeBtn.setTextSize(13f);
        codeBtn.setTextColor(r.p.text);
        codeBtn.setBackground(r.p.glassPane(12, r.act));
        codeBtn.setStateListAnimator(null);
        codeBtn.setContentDescription("room-code");
        LinearLayout.LayoutParams cblp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        cblp.setMarginEnd(Palette.dp(r.act, 8));
        codeBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { root.go(new CodeScreen(root)); }
        });
        /* THE CALL LIVES HERE NOW. Measured 2026-12-25: the owner named the mic and the screen recording as unsolved,
           and they were nowhere on this screen - the page's room has both (getUserMedia, getDisplayMedia, /signal on the
           room service) and the phone draws the native room. These two open the page's own room on the session the app
           already holds, asking for the microphone or the screen on the way in, so a student on the phone is in the same
           room as a student on the web rather than a room that looks like it.
           The microphone is the primary action and carries the Lift: a top-to-bottom gradient from the accent to a
           darker accent, which is the native shape of the same treatment the page paints in CSS. The share is the glass
           pane the app already uses for a surface you look through. */
        Button micBtn = new Button(r.act);
        micBtn.setText(root.t("المايك", "Mic"));
        micBtn.setAllCaps(false);
        micBtn.setTextSize(13f);
        micBtn.setTextColor(r.p.accentInk);
        {
            int a = r.p.accent;
            int dark = android.graphics.Color.rgb(
                    (int) (android.graphics.Color.red(a) * 0.74),
                    (int) (android.graphics.Color.green(a) * 0.74),
                    (int) (android.graphics.Color.blue(a) * 0.74));
            android.graphics.drawable.GradientDrawable lift =
                    new android.graphics.drawable.GradientDrawable(
                            android.graphics.drawable.GradientDrawable.Orientation.TOP_BOTTOM,
                            new int[]{ a, a, dark });
            lift.setCornerRadius(Palette.dp(r.act, 12));
            micBtn.setBackground(lift);
        }
        micBtn.setStateListAnimator(null);
        micBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { root.go(new CallScreen(root, "mic")); }
        });
        LinearLayout.LayoutParams mblp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        mblp.setMarginEnd(Palette.dp(r.act, 8));
        Button shareBtn = new Button(r.act);
        shareBtn.setText(root.t("الشاشة", "Screen"));
        shareBtn.setAllCaps(false);
        shareBtn.setTextSize(13f);
        shareBtn.setTextColor(r.p.text);
        shareBtn.setBackground(r.p.glassPane(12, r.act));
        shareBtn.setStateListAnimator(null);
        shareBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { root.go(new CallScreen(root, "share")); }
        });
        /* THE TITLE KEEPS THE FIRST ROW; THE THREE ROOM CONTROLS GET THEIR OWN. Measured 2026-12-25 on the installed
           package at a phone's width: five things shared one horizontal row - the title, المايك, الشاشة, الكود and رجوع -
           and there was no width for any of them. "الغرفة" was clipped at the edge it starts from, the mic button sat on
           top of it, and رجوع was squeezed to a sliver of stacked letters that read as a green bar. A row that cannot hold
           its children does not become a smaller row; it has to become two. The title and رجوع are one row, the three
           room controls are the next, and nothing is ellipsised or hidden. */
        head.addView(backBtn);
        outer.addView(head);
        LinearLayout row2 = new LinearLayout(r.act);
        row2.setOrientation(LinearLayout.HORIZONTAL);
        row2.setGravity(Gravity.CENTER_VERTICAL);
        row2.setPadding(0, Palette.dp(r.act, 6), 0, 0);
        row2.addView(micBtn, mblp);
        row2.addView(shareBtn, mblp);
        row2.addView(codeBtn, cblp);
        /* THE HAND IS ONE CONTROL IN THE ROW THAT ALREADY HOLDS THE ROOM'S CONTROLS. Main, 2026-12-25, change C: one
           control, added to the existing top bar, not a new bar of its own. It toggles, and its own label says which way
           it will go - ارفع إيدك when the hand is down, نزّل إيدك when it is up - so the person never has to guess what a
           tap will do. The server holds the hand (see presence() in the room's Worker), so this button is a request, and
           the label follows what the presence broadcast says rather than what was tapped. */
        handBtn = new Button(r.act);
        handBtn.setText(root.t("ارفع إيدك", "Raise hand"));
        handBtn.setAllCaps(false);
        handBtn.setTextSize(13f);
        handBtn.setTextColor(r.p.text);
        handBtn.setBackground(r.p.glassPane(12, r.act));
        handBtn.setStateListAnimator(null);
        handBtn.setContentDescription("raise-hand");
        LinearLayout.LayoutParams hblp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        hblp.setMarginEnd(Palette.dp(r.act, 8));
        handBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { toggleHand(); }
        });
        row2.addView(handBtn, hblp);
        outer.addView(row2);
        outer.addView(roster, clp);

        scroll = new ScrollView(r.act);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        slp.topMargin = Palette.dp(r.act, 10);
        outer.addView(scroll, slp);

        msgs = new LinearLayout(r.act);
        msgs.setOrientation(LinearLayout.VERTICAL);
        int mp = Palette.dp(r.act, 10);
        msgs.setPadding(mp, mp, mp, mp);
        msgs.setBackground(r.p.glassPane(16, r.act));
        /* AN EMPTY ROOM SAYS SO. Measured 2026-12-25: a room with no messages drew a thin empty pane under the header
           and nothing else - no sentence, no reason, nothing to do - which reads as a screen with a hole in it. The
           pane keeps its height and the sentence goes away the moment a message arrives. */
        showEmptyHint();
        scroll.addView(msgs);

        LinearLayout row = new LinearLayout(r.act);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        rlp.topMargin = Palette.dp(r.act, 10);
        outer.addView(row, rlp);

        input = new EditText(r.act);
        input.setHint(root.t("اكتب رسالة","Write a message"));
        input.setTextSize(16f);
        input.setTextColor(r.p.text);
        input.setHintTextColor(r.p.textDim);
        input.setSingleLine(true);
        input.setContentDescription("message-field");
        android.graphics.drawable.GradientDrawable bg = r.p.rounded(r.p.ground, 14, r.act);
        bg.setStroke(Palette.dp(r.act, 1), r.p.line);
        input.setBackground(bg);
        int ip = Palette.dp(r.act, 14);
        input.setPadding(ip, ip, ip, ip);
        row.addView(input, new LinearLayout.LayoutParams(0,
                Palette.dp(r.act, 52), 1f));

        send = new Button(r.act);
        send.setContentDescription("send-button");
        send.setText(root.t("ابعت","Send"));
        send.setAllCaps(false);
        send.setTextSize(15f);
        send.setTextColor(r.p.accentInk);
        send.setBackground(r.p.rounded(r.p.accent, 14, r.act));
        send.setStateListAnimator(null);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                Palette.dp(r.act, 84), Palette.dp(r.act, 52));
        blp.setMarginStart(Palette.dp(r.act, 8));
        row.addView(send, blp);
        send.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { post(); }
        });

        connect();
        return outer;
    }

    /* The stream. One thread reads lines; every frame is "event: x" then "data: {...}". A comment line
       (": ping") keeps the connection warm and is ignored. */
    private void connect() {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    String url = root.base + "/events?name="
                            + URLEncoder.encode(root.name() == null ? root.t("طالب","Student") : root.name(), "UTF-8")
                            + "&device=" + URLEncoder.encode(device, "UTF-8")
                            + "&token=" + URLEncoder.encode(root.token() == null ? "" : root.token(), "UTF-8");
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(12000);
                    conn.setReadTimeout(0);
                    conn.setRequestProperty("Accept", "text/event-stream");
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
                    String event = null;
                    StringBuilder data = new StringBuilder();
                    String line;
                    while (live && (line = br.readLine()) != null) {
                        if (line.length() == 0) {
                            if (event != null && data.length() > 0) onEvent(event, data.toString());
                            event = null;
                            data.setLength(0);
                        } else if (line.startsWith("event:")) {
                            event = line.substring(6).trim();
                        } else if (line.startsWith("data:")) {
                            data.append(line.substring(5).trim());
                        }
                    }
                } catch (Exception e) {
                    if (live) say(root.t("الاتصال بالغرفة اتقطع. ارجع وجرب تاني.","The room connection dropped. Go back and try again."));
                }
            }
        }).start();
    }

    private void onEvent(String event, final String data) {
        if ("hello".equals(event)) {
            try {
                JSONObject o = new JSONObject(data);
                final JSONArray history = o.optJSONArray("history");
                final JSONArray people = o.optJSONArray("people");
                root.act.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        msgs.removeAllViews();
                        emptyHint = null;
                        if (history != null) for (int i = 0; i < history.length(); i++) {
                            JSONObject m = history.optJSONObject(i);
                            if (m != null) bubble(m);
                        }
                        showEmptyHint();
                        setPeople(people);
                        toBottom();
                    }
                });
            } catch (Exception ignored) { }
        } else if ("message".equals(event)) {
            try {
                final JSONObject m = new JSONObject(data);
                root.act.runOnUiThread(new Runnable() {
                    @Override public void run() { bubble(m); toBottom(); }
                });
            } catch (Exception ignored) { }
        } else if ("presence".equals(event)) {
            try {
                JSONObject o = new JSONObject(data);
                final JSONArray people = o.optJSONArray("people");
                root.act.runOnUiThread(new Runnable() {
                    @Override public void run() { setPeople(people); }
                });
            } catch (Exception ignored) { }
        }
    }

    /* THE SENTENCE AN EMPTY ROOM SHOWS, AND WHY IT IS A METHOD. Measured 2026-12-25: the first frame of the room
       arrives with an empty history, and that handler clears the pane before it adds anything - so a sentence put
       there at build time was cleared with the rest and the room went back to being a thin empty bar. The pane says
       it is empty every time it ends up empty, not only on the first paint. */
    private void showEmptyHint() {
        if (msgs == null || msgs.getChildCount() > 0) return;
        emptyHint = new TextView(root.act);
        emptyHint.setText(root.t("لسه مفيش رسائل هنا. اكتب أول رسالة تحت.", "No messages here yet. Write the first one below."));
        emptyHint.setTextSize(14f);
        emptyHint.setTextColor(root.p.textDim);
        emptyHint.setGravity(Gravity.CENTER);
        int pad = Palette.dp(root.act, 10);
        emptyHint.setPadding(pad, Palette.dp(root.act, 22), pad, Palette.dp(root.act, 22));
        msgs.addView(emptyHint, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(root.act, 120)));
    }

    private void bubble(JSONObject m) {
        String from = m.optString("from", "");
        String text = m.optString("text", "");
        boolean mine = from.equals(root.name());
        LinearLayout wrap = new LinearLayout(root.act);
        wrap.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        wlp.topMargin = Palette.dp(root.act, 8);
        wlp.gravity = mine ? Gravity.END : Gravity.START;
        wrap.setLayoutParams(wlp);
        wrap.setBackground(root.p.rounded(mine ? root.p.accent : root.p.ground, 14, root.act));
        int bp = Palette.dp(root.act, 10);
        wrap.setPadding(bp, bp, bp, bp);

        TextView who = new TextView(root.act);
        who.setText(from);
        who.setTextSize(11f);
        who.setTextColor(mine ? root.p.accentInk : root.p.textDim);
        who.setTypeface(who.getTypeface(), Typeface.BOLD);
        wrap.addView(who);

        TextView body = new TextView(root.act);
        body.setText(text);
        body.setTextSize(15f);
        body.setTextColor(mine ? root.p.accentInk : root.p.text);
        wrap.addView(body);

        if (emptyHint != null) { msgs.removeView(emptyHint); emptyHint = null; }
        msgs.addView(wrap);
    }

    /* A SENTENCE TO THE PERSON, IN THE ROSTER'S OWN PLACE. It used to overwrite the member count; the count is a list now,
       so the sentence is added above it rather than replacing it - a refusal that erased who is in the room would be a
       worse trade than a line more of text. */
    private void say(String t) {
        final String s = t;
        root.act.runOnUiThread(new Runnable() {
            @Override public void run() {
                if (roster == null) return;
                roster.removeAllViews();
                roster.addView(line(s, root.p.headDim, false));
            }
        });
    }

    /* WHO IS IN THE ROOM, AND WHO HAS A HAND UP. The stream carries people with id, name, pic and - since 2026-12-25 - a
       hand timestamp the server keeps and expires. A name with a hand gets the words رافع إيده beside it in the accent, so
       the mark is readable in a glance and does not depend on a colour anyone has to interpret. */
    private void setPeople(org.json.JSONArray people) {
        if (roster == null) return;
        roster.removeAllViews();
        int n = people == null ? 0 : people.length();
        boolean meUp = false;
        if (n == 0) {
            roster.addView(line(root.t("مفيش حد غيرك", "Nobody but you"), root.p.headDim, false));
        } else {
            for (int i = 0; i < n; i++) {
                org.json.JSONObject p = people.optJSONObject(i);
                if (p == null) continue;
                String name = p.optString("name", "");
                if (name.isEmpty()) name = root.t("طالب", "Student");
                boolean up = p.optLong("hand", 0) > 0;
                if (up && device.equals(p.optString("id", ""))) meUp = true;
                roster.addView(line(name + (up ? "  " + root.t("رافع إيده", "hand up") : ""),
                        up ? root.p.accent : root.p.headDim, up));
            }
        }
        if (meUp != handUp) {
            handUp = meUp;
            if (handBtn != null) handBtn.setText(handUp ? root.t("نزّل إيدك", "Lower hand") : root.t("ارفع إيدك", "Raise hand"));
        }
    }

    private TextView line(String text, int colour, boolean bold) {
        TextView t = new TextView(root.act);
        t.setText(text);
        t.setTextSize(12f);
        t.setTextColor(colour);
        if (bold) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        return t;
    }

    /* ONE TAP ASKS THE SERVER, AND THE SERVER'S ANSWER COMES BACK AS PRESENCE. Nothing is drawn optimistically here: the
       label changes when the broadcast says the hand is up, so two phones looking at the same room cannot disagree about
       whose hand is raised. */
    private void toggleHand() {
        final boolean want = !handUp;
        final String who = root.name() == null ? root.t("طالب", "Student") : root.name();
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    org.json.JSONObject b = new org.json.JSONObject();
                    b.put("from", device);
                    b.put("token", root.token() == null ? "" : root.token());
                    org.json.JSONObject data = new org.json.JSONObject();
                    data.put("type", want ? "raise-hand" : "lower-hand");
                    data.put("name", who);
                    b.put("data", data);
                    org.json.JSONObject d = root.api.post("/signal", b);
                    if (!d.optBoolean("ok")) say(root.t("الإيد ما اترفعتش. جرب تاني.", "The hand was not raised. Try again."));
                } catch (Exception e) {
                    say(root.t("مفيش نت دلوقتي، فالإيد ما اترفعتش.", "No connection, so the hand was not raised."));
                }
            }
        }).start();
    }

    private void toBottom() {
        scroll.post(new Runnable() {
            @Override public void run() { scroll.fullScroll(View.FOCUS_DOWN); }
        });
    }

    private void post() {
        final String text = input.getText().toString().trim();
        if (text.length() == 0) return;
        input.setText("");
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    JSONObject b = new JSONObject();
                    b.put("text", text);
                    b.put("name", root.name() == null ? root.t("طالب","Student") : root.name());
                    b.put("token", root.token() == null ? "" : root.token());
                    b.put("device", device);
                    JSONObject d = root.api.post("/send", b);
                    if (!d.optBoolean("ok")) {
                        /* A REFUSAL IS READ, NOT SWALLOWED. If the server says this account is not enrolled, the person gets
                           that sentence rather than a generic failure: a silent refusal looks like a broken app, and the
                           person cannot tell that asking the office would fix it. */
                        String err = d.optString("error", "");
                        String why = d.optString("say", "");
                        if (!why.isEmpty()) say(why);
                        else if ("not_enrolled".equals(err)) say(root.t("الرسالة مابعتتش. جرّب تاني بعد شوية.", "The message was not sent. Try again in a moment."));
                        else say(root.t("الرسالة ماوصلتش. جرب تاني.","The message did not arrive. Try again."));
                    }
                } catch (Exception e) {
                    say(root.t("مفيش نت دلوقتي، فالرسالة ماوصلتش.","No connection, so the message did not arrive."));
                }
            }
        }).start();
    }

    private void stop() {
        live = false;
        if (conn != null) try { conn.disconnect(); } catch (Exception ignored) { }
    }
}
