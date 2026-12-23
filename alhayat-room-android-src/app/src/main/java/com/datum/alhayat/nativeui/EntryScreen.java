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
    @Override public NativeRoot.Screen fresh() { return new EntryScreen(root); }

    @Override public boolean back() { return false; }

    @Override public View build(final NativeRoot r) {
        final Palette p = r.p;
        ScrollView sc = new ScrollView(r.act);
        LinearLayout col = r.column();
        int pad = Palette.dp(r.act, 8);
        col.setPadding(pad, pad, pad, pad);
        sc.addView(col);

        r.title(col, root.t("الحياة","Al-Hayat"), 30f, true);
        r.body(col, root.t("مرخص من وزارة العمل","Licensed by the Ministry of Labour"));

        LinearLayout card = new LinearLayout(r.act);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(p.glassPane(18, r.act));
        int cp = Palette.dp(r.act, 16);
        card.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.topMargin = Palette.dp(r.act, 18);
        col.addView(card, clp);

        r.title(card, root.t("اسمك إيه؟","What is your name?"), 20f, true);
        r.body(card, root.t("الحساب بيتحفظ على السيرفر: نفس الاسم والـ PIN يفتحوا نفس الحساب ونفس تقدمك على الموبايل والكمبيوتر.","Your account lives on the server: the same name and PIN open the same account and the same progress on the phone and the computer."));

        final EditText nameIn = field(r, root.t("اكتب اسمك","Your name"), false);
        final EditText pinIn = field(r, root.t("PIN من 4 لـ 8 أرقام","PIN, 4 to 8 digits"), true);
        /* Named the way the old native slice named them, so a harness taps the field by what a screen
           reader would say instead of by a coordinate that moves when a font does. */
        nameIn.setContentDescription("field:name");
        pinIn.setContentDescription("field:pin");
        card.addView(nameIn);
        card.addView(pinIn);
        /* THE REFUSAL SITS UNDER THE FIELD IT IS ABOUT. Measured 2026-12-23: the sentence "The PIN must be 4 to 8
           digits." was in the pinned footer, about 250px below the PIN input with the card's lower half and an
           empty band in between - a refusal a person has to go looking for. It belongs where the eye already is,
           so it goes directly under the fields, inside the card; the footer keeps only the switch and the action. */
        card.addView(err, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        /* THE FIELD BEING TYPED INTO IS SCROLLED WHOLE ABOVE THE KEYBOARD. Measured 2026-12-23 on run
           51294643839: the footer was whole but the card ended in a hard cut at the keyboard boundary and the
           PIN field's lower half was under it, so the one thing the person was asked to type into was the one
           thing partly hidden, with nothing on screen to say the card scrolls. A footer that is whole does not
           make the form whole.
           Focus is the moment the person needs that field, so focus is when the scroll happens: the field's
           position inside the card is scrolled to the top of the visible area, which leaves it whole with the
           footer still below it. */
        final View.OnFocusChangeListener bringIntoView = new View.OnFocusChangeListener() {
            @Override public void onFocusChange(final View v, boolean has) {
                if (!has) return;
                sc.post(new Runnable() {
                    @Override public void run() {
                        int y = v.getTop() + (v.getParent() instanceof View ? ((View) v.getParent()).getTop() : 0);
                        sc.smoothScrollTo(0, Math.max(0, y - Palette.dp(r.act, 12)));
                    }
                });
            }
        };
        nameIn.setOnFocusChangeListener(bringIntoView);
        pinIn.setOnFocusChangeListener(bringIntoView);

        final TextView err = new TextView(r.act);
        err.setTextSize(12f);
        err.setTextColor(p.textDim);
        err.setPadding(0, Palette.dp(r.act, 8), 0, 0);
        err.setVisibility(View.GONE);
        // The sentence about what went wrong lives in the footer with the action, not in the scrolling card:
        // a failure the person cannot see is the same as a silent return, which is what this screen did before.
        err.setPadding(0, 0, 0, Palette.dp(r.act, 6));

        /* THE NOTE LIVES BELOW THE CARD, NOT INSIDE IT. Measured 2026-12-23 on the keyboard frame from run
           51298022356: the card was taller than the space above the keyboard and its last paragraph was cut
           mid-sentence at the boundary, with the card ending in a hard edge instead of its own rounded corner.
           Moving the note out leaves the card as tall as its fields, so with the keyboard open it fits whole and
           nothing on it is cut - the rule is that nothing is cut, not that the focused field is visible. */
        r.body(col, root.t("أول دخول محتاج نت عشان الحساب بيتعمل على السيرفر. بعد كده الدروس والمحرر بيفتحوا من غير نت.","The first sign-in needs a connection, because the account is made on the server. After that the lessons and the editor open without one."));

        /* THE MODE SWITCH IS A SWITCH AND THE ACTION IS THE ACTION, AND THEY SIT IN DIFFERENT PLACES.
           Measured 2026-12-23: "Sign in" and "New account" read as the thing to press - the drive pressed one,
           I read the run as a silent failure, and a student will read it the same way - while the button that
           actually does the work, "Enter the room", was the one the keyboard covered.
           So: the two modes are one segmented control (a track with the selected half filled), the action is a
           single accent button, and both live in a footer OUTSIDE the ScrollView. NativeRoot counts the IME as
           an inset, so the footer sits above the keyboard and the action stays whole and pressable while a
           field is being typed into - on every screen that uses this shape, not only this one. */
        LinearLayout seg = new LinearLayout(r.act);
        seg.setOrientation(LinearLayout.HORIZONTAL);
        seg.setBackground(p.rounded(p.ground, 14, r.act));
        int sp = Palette.dp(r.act, 4);
        seg.setPadding(sp, sp, sp, sp);
        final Button signIn = pill(r, root.t("دخول","Sign in"), true);
        final Button newAcc = pill(r, root.t("حساب جديد","New account"), false);
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, Palette.dp(r.act, 44), 1f);
        seg.addView(signIn, half);
        LinearLayout.LayoutParams half2 = new LinearLayout.LayoutParams(0, Palette.dp(r.act, 44), 1f);
        half2.setMarginStart(Palette.dp(r.act, 4));
        seg.addView(newAcc, half2);

        final Button go = pill(r, root.t("ادخل الغرفة","Enter the room"), true);
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Palette.dp(r.act, 52));
        glp.topMargin = Palette.dp(r.act, 10);

        final Runnable paint = new Runnable() {
            @Override public void run() {
                // The selected half is filled and the other is the track: a selector you can read at a glance,
                // rather than two buttons that both look pressable.
                signIn.setBackground(p.rounded(create ? p.ground : p.accent, 12, r.act));
                signIn.setTextColor(create ? p.textDim : p.accentInk);
                newAcc.setBackground(p.rounded(create ? p.accent : p.ground, 12, r.act));
                newAcc.setTextColor(create ? p.accentInk : p.textDim);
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
                if (nm.length() < 2) { show(err, root.t("اكتب اسمك كامل (حرفين على الأقل).","Write your full name (two letters at least).")); return; }
                if (!pin.matches("^[0-9]{4,8}$")) { show(err, root.t("الـ PIN لازم يكون من 4 لـ 8 أرقام.","The PIN must be 4 to 8 digits.")); return; }
                go.setEnabled(false);
                go.setText(root.t("بيحفظ…","Saving…"));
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
                            if ("bad_input".equals(e)) msg = root.t("الاسم لازم يكون حرفين على الأقل، والـ PIN من 4 لـ 8 أرقام.","The name must be two letters at least, and the PIN 4 to 8 digits.");
                            else if ("taken".equals(e)) msg = root.t("الاسم ده مستخدم بالفعل. اختار اسم تاني أو ادخل بالـ PIN بتاعك.","That name is already taken. Choose another, or sign in with your PIN.");
                            else if ("wrong_pin".equals(e)) msg = root.t("الـ PIN غلط. جرّب تاني.","Wrong PIN. Try again.");
                            else if ("no_account".equals(e)) msg = root.t("مفيش حساب بالاسم ده. اعمل حساب جديد.","No account with that name. Make a new one.");
                            else msg = root.t("مش قادر أعمل الحساب دلوقتي. جرّب تاني لما النت يرجع.","Cannot make the account right now. Try again when the connection is back.");
                        } catch (Exception ex) {
                            msg = root.t("مفيش نت دلوقتي، فمش قادر أعمل الحساب. جرّب تاني لما النت يرجع.","No connection, so the account cannot be made. Try again when it is back.");
                        }
                        final String m = msg;
                        r.act.runOnUiThread(new Runnable() {
                            @Override public void run() {
                                go.setEnabled(true);
                                go.setText(root.t("ادخل الغرفة","Enter the room"));
                                show(err, m);
                            }
                        });
                    }
                }).start();
            }
        });
        LinearLayout foot = new LinearLayout(r.act);
        foot.setOrientation(LinearLayout.VERTICAL);
        int fp = Palette.dp(r.act, 8);
        foot.setPadding(pad, fp, pad, fp);
        // (the refusal is inside the card, under the fields - see below)
        foot.addView(seg, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        foot.addView(go, glp);

        /* THE CARD AND ITS ACTION ARE ONE BLOCK, NOT A CARD, A VOID AND A FOOTER. Measured on the same frame:
           the screen was a card at the top, a large empty band, then the footer - evenly spread spacing that
           groups nothing, and a hole that reads as unfinished. The scrolling column now hugs its bottom, so the
           card sits directly above the switch and the action, and any spare height falls below the footer rather
           than between the form and its button. With the keyboard open the column shrinks and the block stays
           together above it. */
        sc.setFillViewport(true);
        col.setGravity(Gravity.BOTTOM);
        LinearLayout outer = new LinearLayout(r.act);
        outer.setOrientation(LinearLayout.VERTICAL);
        outer.addView(sc, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        outer.addView(foot, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        return outer;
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
