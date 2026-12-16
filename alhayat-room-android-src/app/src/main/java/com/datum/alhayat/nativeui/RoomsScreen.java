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
    @Override public NativeRoot.Screen fresh() { return new RoomsScreen(root); }
    @Override public boolean back() { return false; }

    @Override public View build(final NativeRoot r) {
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        r.title(col, root.t("الحياة","Al-Hayat"), 26f, true);
        String nm = r.name();
        r.body(col, nm == null ? root.t("مرخص من وزارة العمل","Licensed by the Ministry of Labour") : root.t("أهلاً ","Hello ") + nm + root.t(" · مرخص من وزارة العمل"," · Licensed by the Ministry of Labour"));

        /* Language and theme: the person's own two switches, on the screen they land on. The page has
           the same two; here they are the shell's, so they hold on every screen. */
        LinearLayout tools = new LinearLayout(r.act);
        tools.setOrientation(LinearLayout.HORIZONTAL);
        tools.setGravity(Gravity.END);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tlp.topMargin = Palette.dp(r.act, 8);
        col.addView(tools, tlp);

        Button langBtn = small(r, "ar".equals(r.lang()) ? "EN" : "ع");
        langBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                r.setLang("ar".equals(r.lang()) ? "en" : "ar");
            }
        });
        tools.addView(langBtn);

        Button themeBtn = small(r, r.dark() ? "\u2600" : "\u263e");
        themeBtn.setContentDescription(r.dark() ? "theme-toggle dark" : "theme-toggle light");
        LinearLayout.LayoutParams thlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        thlp.setMarginStart(Palette.dp(r.act, 8));
        themeBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                r.setTheme(r.dark() ? "light" : "dark");
            }
        });
        tools.addView(themeBtn, thlp);

        /* The update line, when there is one: drawn here, on the screen the app opens on, and hidden
           when there is nothing to offer or the feed could not be read. */
        upd = new UpdateRow(r);
        LinearLayout.LayoutParams ulp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        ulp.topMargin = Palette.dp(r.act, 12);
        col.addView(upd.view(), ulp);
        upd.view().setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { upd.ask(); }
        });
        upd.check();

        LinearLayout card = new LinearLayout(r.act);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(r.p.rounded(r.p.card, 18, r.act));
        int cp = Palette.dp(r.act, 16);
        card.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.topMargin = Palette.dp(r.act, 16);
        col.addView(card, clp);

        status = new TextView(r.act);
        status.setTextSize(13f);
        status.setTextColor(r.p.textDim);
        status.setText(root.t("بيسأل الغرفة…","Asking the room…"));
        card.addView(status);

        list = new LinearLayout(r.act);
        list.setOrientation(LinearLayout.VERTICAL);
        card.addView(list);

        android.widget.Button open = new android.widget.Button(r.act);
        open.setText(root.t("افتح الغرفة","Open the room"));
        open.setAllCaps(false);
        open.setTextSize(16f);
        open.setTextColor(r.p.accentInk);
        open.setBackground(r.p.rounded(r.p.accent, 14, r.act));
        open.setStateListAnimator(null);
        LinearLayout.LayoutParams olp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 52));
        olp.topMargin = Palette.dp(r.act, 14);
        col.addView(open, olp);
        open.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { r.go(new RoomScreen(r)); }
        });

        android.widget.Button roomLessons = new android.widget.Button(r.act);
        roomLessons.setText(root.t("دروس الغرفة","Room lessons"));
        /* a handle that cannot be confused with the line of text above it: the walk taps by name, and
           two nodes carrying the same words is how a walk presses the wrong one and reports a screen
           that never opened */
        roomLessons.setContentDescription("room-lessons");
        roomLessons.setAllCaps(false);
        roomLessons.setTextSize(16f);
        roomLessons.setTextColor(r.p.accentInk);
        roomLessons.setBackground(r.p.rounded(r.p.accent, 14, r.act));
        roomLessons.setStateListAnimator(null);
        LinearLayout.LayoutParams rllp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 52));
        rllp.topMargin = Palette.dp(r.act, 10);
        col.addView(roomLessons, rllp);
        roomLessons.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { r.go(new SubjectsScreen(r)); }
        });

        android.widget.Button lessons = new android.widget.Button(r.act);
        lessons.setText(root.t("الفصول","Classroom"));
        lessons.setAllCaps(false);
        lessons.setTextSize(16f);
        lessons.setTextColor(r.p.text);
        lessons.setBackground(r.p.rounded(r.p.card, 14, r.act));
        lessons.setStateListAnimator(null);
        LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 52));
        llp.topMargin = Palette.dp(r.act, 10);
        col.addView(lessons, llp);
        lessons.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { r.go(new ClassroomScreen(r)); }
        });

        refresh(r);
        return sc;
    }

    private Button small(NativeRoot r, String label) {
        Button b = new Button(r.act);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(13f);
        b.setTextColor(r.p.text);
        b.setBackground(r.p.rounded(r.p.card, 12, r.act));
        b.setStateListAnimator(null);
        int h = Palette.dp(r.act, 40);
        b.setPadding(Palette.dp(r.act, 14), 0, Palette.dp(r.act, 14), 0);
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
                        int count = st.optInt("count", 0);
                        status.setText(count == 0 ? root.t("مفيش حد في الغرفة","Nobody in the room") : count + root.t(" في الغرفة"," in the room"));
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
