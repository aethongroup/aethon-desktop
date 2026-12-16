package com.datum.alhayat.nativeui;

import android.view.View;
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

    RoomsScreen(NativeRoot r) { this.root = r; }

    @Override public String name() { return "rooms"; }
    @Override public boolean back() { return false; }

    @Override public View build(final NativeRoot r) {
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        r.title(col, "الحياة", 26f, true);
        String nm = r.name();
        r.body(col, nm == null ? "مرخص من وزارة العمل" : "أهلاً " + nm + " · مرخص من وزارة العمل");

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
        status.setText("بيسأل الغرفة…");
        card.addView(status);

        list = new LinearLayout(r.act);
        list.setOrientation(LinearLayout.VERTICAL);
        card.addView(list);

        android.widget.Button open = new android.widget.Button(r.act);
        open.setText("افتح الغرفة");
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

        refresh(r);
        return sc;
    }

    private void refresh(final NativeRoot r) {
        new Thread(new Runnable() {
            @Override public void run() {
                JSONObject d = null;
                String msg = null;
                try {
                    d = r.api.get("/state");
                } catch (Exception e) {
                    msg = "مش قادر أوصل للغرفة دلوقتي. اتأكد من النت.";
                }
                final JSONObject st = d;
                final String err = msg;
                r.act.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        list.removeAllViews();
                        if (err != null) { status.setText(err); return; }
                        int count = st.optInt("count", 0);
                        status.setText(count == 0 ? "مفيش حد في الغرفة" : count + " في الغرفة");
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
