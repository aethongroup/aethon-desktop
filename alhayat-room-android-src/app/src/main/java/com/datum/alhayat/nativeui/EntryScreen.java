package com.datum.alhayat.nativeui;

import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

/* The opening screen: the name and PIN that already exist on the server, or a new account. The strings
   are the page's own words, so a person who has used the browser sees the same question here. */
final class EntryScreen implements NativeRoot.Screen {
    private final NativeRoot root;
    private boolean create = false;

    EntryScreen(NativeRoot r) { this.root = r; }

    @Override public String name() { return "entry"; }

    @Override public boolean back() { return false; }

    @Override public View build(final NativeRoot r) {
        final Palette p = r.p;
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        r.title(col, "الحياة", 30f, true);
        r.body(col, "مرخص من وزارة العمل");

        LinearLayout card = new LinearLayout(r.act);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(p.rounded(p.card, 18, r.act));
        int cp = Palette.dp(r.act, 16);
        card.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.topMargin = Palette.dp(r.act, 18);
        col.addView(card, clp);

        r.title(card, "اسمك إيه؟", 20f, true);
        r.body(card, "الحساب بيتحفظ على السيرفر: نفس الاسم والـ PIN يفتحوا نفس الحساب ونفس تقدمك على الموبايل والكمبيوتر.");

        final EditText nameIn = field(r, "اكتب اسمك", false);
        final EditText pinIn = field(r, "PIN من 4 لـ 8 أرقام", true);
        card.addView(nameIn);
        card.addView(pinIn);

        final TextView err = new TextView(r.act);
        err.setTextSize(12f);
        err.setTextColor(p.textDim);
        err.setPadding(0, Palette.dp(r.act, 8), 0, 0);
        err.setVisibility(View.GONE);
        card.addView(err);

        LinearLayout modes = new LinearLayout(r.act);
        modes.setOrientation(LinearLayout.HORIZONTAL);
        final Button signIn = pill(r, "دخول", true);
        final Button newAcc = pill(r, "حساب جديد", false);
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        modes.addView(signIn, half);
        LinearLayout.LayoutParams half2 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        half2.setMarginStart(Palette.dp(r.act, 8));
        modes.addView(newAcc, half2);
        LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        mlp.topMargin = Palette.dp(r.act, 12);
        card.addView(modes, mlp);

        final Button go = pill(r, "ادخل الغرفة", true);
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 52));
        glp.topMargin = Palette.dp(r.act, 14);
        card.addView(go, glp);

        r.body(card, "أول دخول محتاج نت عشان الحساب بيتعمل على السيرفر. بعد كده الدروس والمحرر بيفتحوا من غير نت.");

        final Runnable paint = new Runnable() {
            @Override public void run() {
                signIn.setBackground(p.rounded(create ? p.card : p.accent, 14, r.act));
                signIn.setTextColor(create ? p.text : p.accentInk);
                newAcc.setBackground(p.rounded(create ? p.accent : p.card, 14, r.act));
                newAcc.setTextColor(create ? p.accentInk : p.text);
            }
        };
        paint.run();
        signIn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { create = false; paint.run(); }
        });
        newAcc.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { create = true; paint.run(); }
        });

        go.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                final String nm = nameIn.getText().toString().trim();
                final String pin = pinIn.getText().toString().trim();
                err.setVisibility(View.GONE);
                if (nm.length() < 2) { show(err, "اكتب اسمك كامل (حرفين على الأقل)."); return; }
                if (!pin.matches("^[0-9]{4,8}$")) { show(err, "الـ PIN لازم يكون من 4 لـ 8 أرقام."); return; }
                go.setEnabled(false);
                go.setText("بيحفظ…");
                new Thread(new Runnable() {
                    @Override public void run() {
                        String msg = null;
                        try {
                            JSONObject body = new JSONObject();
                            body.put("name", nm);
                            body.put("pin", pin);
                            body.put("mode", create ? "create" : "login");
                            JSONObject d = r.api.post("/account", body);
                            if (d.optBoolean("ok")) {
                                r.signIn(d.optString("token", ""), d.optString("name", nm));
                                r.act.runOnUiThread(new Runnable() {
                                    @Override public void run() { r.go(new RoomsScreen(r)); }
                                });
                                return;
                            }
                            String e = d.optString("error", "");
                            if ("bad_input".equals(e)) msg = "الاسم لازم يكون حرفين على الأقل، والـ PIN من 4 لـ 8 أرقام.";
                            else if ("taken".equals(e)) msg = "الاسم ده مستخدم بالفعل. اختار اسم تاني أو ادخل بالـ PIN بتاعك.";
                            else if ("wrong_pin".equals(e)) msg = "الـ PIN غلط. جرّب تاني.";
                            else if ("no_account".equals(e)) msg = "مفيش حساب بالاسم ده. اعمل حساب جديد.";
                            else msg = "مش قادر أعمل الحساب دلوقتي. جرّب تاني لما النت يرجع.";
                        } catch (Exception ex) {
                            msg = "مفيش نت دلوقتي، فمش قادر أعمل الحساب. جرّب تاني لما النت يرجع.";
                        }
                        final String m = msg;
                        r.act.runOnUiThread(new Runnable() {
                            @Override public void run() {
                                go.setEnabled(true);
                                go.setText("ادخل الغرفة");
                                show(err, m);
                            }
                        });
                    }
                }).start();
            }
        });
        return sc;
    }

    private void show(TextView err, String msg) {
        err.setText(msg);
        err.setVisibility(View.VISIBLE);
    }

    private EditText field(NativeRoot r, String hint, boolean numeric) {
        EditText e = new EditText(r.act);
        e.setHint(hint);
        e.setTextSize(16f);
        e.setTextColor(r.p.text);
        e.setHintTextColor(r.p.textDim);
        e.setSingleLine(true);
        if (numeric) e.setInputType(InputType.TYPE_CLASS_NUMBER);
        GradientDrawable bg = r.p.rounded(r.p.ground, 14, r.act);
        bg.setStroke(Palette.dp(r.act, 1), r.p.line);
        e.setBackground(bg);
        int pad = Palette.dp(r.act, 14);
        e.setPadding(pad, pad, pad, pad);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 52));
        lp.topMargin = Palette.dp(r.act, 10);
        e.setLayoutParams(lp);
        return e;
    }

    private Button pill(NativeRoot r, String text, boolean accent) {
        Button b = new Button(r.act);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(15f);
        b.setTextColor(accent ? r.p.accentInk : r.p.text);
        b.setBackground(r.p.rounded(accent ? r.p.accent : r.p.card, 14, r.act));
        b.setGravity(Gravity.CENTER);
        b.setStateListAnimator(null);
        return b;
    }
}
