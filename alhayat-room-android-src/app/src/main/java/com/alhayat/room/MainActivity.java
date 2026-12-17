package com.alhayat.room;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/** الحياة - the room, the lessons and the account, as an app of its own.
 *
 *  This is not a shell around the page. Every screen here is built from Android views and talks to the
 *  room's own API (the same routes the page calls: events, send, ping, account, progress), so the phone
 *  and the browser share one account, one progress record and one room. The page stays as it is for
 *  desktop and for a browser; this is the Android product.
 *
 *  One activity and a router: the app has four places to be - the room, the lessons, the progress and the
 *  settings - and a lesson and a subject are two screens inside the lessons. A single activity means the
 *  room's live connection survives moving between them, which is what makes presence honest. */
public class MainActivity extends Activity {

    /** The room the page talks to: one origin, one room id, the same routes. */
    static final String LIVE_BASE = "https://alhayat-room.aethongroup.workers.dev/room/hayat";

    Store store;
    Theme th;
    Content content;
    String base;

    LinearLayout root;
    FrameLayout body;
    LinearLayout navBar;

    String route = "room";
    String routeArg = null;

    RoomClient room;
    boolean connected = false;
    JSONArray people = new JSONArray();
    JSONArray messages = new JSONArray();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String given = getIntent() == null ? null : getIntent().getStringExtra("base");
        base = (given == null || given.isEmpty()) ? LIVE_BASE : given;
        store = new Store(this);
        content = Content.load(this);
        applyLocale();
        th = Theme.of(isDark(), store.hue());
        getWindow().setBackgroundDrawable(new ColorDrawable(th.bg));
        paintSystemBars();
        buildShell();
        if (store.name().isEmpty() || !store.onboarded()) go("welcome");
        else go("room");
    }

    @Override
    protected void onResume() {
        super.onResume();
        String announced = UpdateAnnouncer.announce(this, store.lang());
        if (!announced.isEmpty()) render();
        if (store.onboarded() && !store.name().isEmpty()) connectRoom();
        if (!store.token().isEmpty()) pullProgress(null);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (room != null) room.stop();
        room = null;
        connected = false;
    }

    /* ---------- the shell ---------- */

    private void buildShell() {
        root = Ui.column(this);
        root.setBackgroundColor(th.bg);
        root.setLayoutDirection("ar".equals(store.lang()) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);

        body = new FrameLayout(this);
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        root.addView(body, bp);

        navBar = Ui.row(this);
        navBar.setBackgroundColor(th.nav);
        navBar.setPadding(Ui.dp(this, 6), Ui.dp(this, 4), Ui.dp(this, 6), Ui.dp(this, 6));
        root.addView(navBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        setContentView(root);
    }

    void render() {
        if (body == null) return;
        body.removeAllViews();
        View v;
        if ("welcome".equals(route)) v = Screens.welcome(this);
        else if ("subjects".equals(route)) v = Screens.subjects(this);
        else if ("subject".equals(route)) v = Screens.subject(this, routeArg);
        else if ("lesson".equals(route)) v = Screens.lesson(this, routeArg);
        else if ("progress".equals(route)) v = Screens.progress(this);
        else if ("settings".equals(route)) v = Screens.settings(this);
        else v = Screens.room(this);
        body.addView(v, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        renderNav();
    }

    private void renderNav() {
        navBar.removeAllViews();
        if ("welcome".equals(route)) return;
        String[][] items = {
                {"room", content.s("nav_room", store.lang())},
                {"subjects", content.s("nav_subjects", store.lang())},
                {"progress", content.s("nav_progress", store.lang())},
                {"settings", content.s("nav_settings", store.lang())}
        };
        String active = route.startsWith("lesson") || route.startsWith("subject") ? "subjects" : route;
        for (final String[] it : items) {
            TextView t = Ui.text(this, it[1], 12.5f,
                    it[0].equals(active) ? th.accent : th.fgDim, it[0].equals(active));
            t.setGravity(Gravity.CENTER);
            t.setPadding(0, Ui.dp(this, 10), 0, Ui.dp(this, 10));
            t.setOnClickListener(x -> go(it[0]));
            navBar.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
    }

    void go(String r) {
        go(r, null);
    }

    void go(String r, String arg) {
        route = r;
        routeArg = arg;
        render();
    }

    /* ---------- his choices ---------- */

    private void applyLocale() {
        Locale l = new Locale("en".equals(store.lang()) ? "en" : "ar");
        Locale.setDefault(l);
        Configuration cfg = getResources().getConfiguration();
        cfg.setLocale(l);
        getResources().updateConfiguration(cfg, getResources().getDisplayMetrics());
    }

    boolean isDark() {
        String mode = store.theme();
        if ("dark".equals(mode)) return true;
        if ("light".equals(mode)) return false;
        int night = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return night == Configuration.UI_MODE_NIGHT_YES;
    }

    private void paintSystemBars() {
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(th.bg);
            getWindow().setNavigationBarColor(th.nav);
        }
        if (Build.VERSION.SDK_INT >= 23) {
            int flags = getWindow().getDecorView().getSystemUiVisibility();
            if (!isDark()) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            else flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }

    void setLang(String lang) {
        store.lang(lang);
        applyLocale();
        recreate();
    }

    void setTheme(String mode) {
        store.theme(mode);
        recreate();
    }

    void setHue(float hue) {
        store.hue(hue);
        recreate();
    }

    void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    /* ---------- the account ---------- */

    void signedIn(String token, String name) {
        store.token(token);
        store.name(name);
        store.onboarded(true);
        connectRoom();
        pullProgress(() -> go("room"));
    }

    void signOut() {
        if (room != null) room.stop();
        room = null;
        store.token("");
        store.onboarded(false);
        go("welcome");
    }

    void pullProgress(Runnable after) {
        final String token = store.token();
        if (token.isEmpty()) {
            if (after != null) runOnUiThread(after);
            return;
        }
        new Thread(() -> {
            try {
                JSONObject r = Api.get(base + "/progress?token=" + token);
                if (r.optBoolean("ok", false)) {
                    JSONObject server = r.optJSONObject("progress");
                    if (server != null) mergeIntoLocal(server);
                }
            } catch (Exception ignored) {
                /* the phone's copy is the one that opens the app; the server is merged when it answers */
            }
            if (after != null) runOnUiThread(after);
        }, "progress-pull").start();
    }

    void pushProgress() {
        final String token = store.token();
        if (token.isEmpty()) return;
        final JSONObject p = progress();
        new Thread(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("token", token);
                body.put("progress", p);
                Api.post(base + "/progress", body);
            } catch (Exception ignored) {
                /* nothing is lost: the copy on the phone is what the next push sends */
            }
        }, "progress-push").start();
    }

    /** The server's merge is a union per exercise and "newer wins" per section; the phone merges the same
     *  way, so a lesson finished on the browser is finished here and the other way round. */
    private void mergeIntoLocal(JSONObject server) {
        try {
            JSONObject local = progress();
            JSONArray names = server.names();
            if (names == null) return;
            for (int i = 0; i < names.length(); i++) {
                String lessonId = names.getString(i);
                JSONObject sp = server.optJSONObject(lessonId);
                if (sp == null) continue;
                JSONObject lp = local.optJSONObject(lessonId);
                if (lp == null) {
                    local.put(lessonId, sp);
                    continue;
                }
                JSONObject ex = lp.optJSONObject("ex");
                if (ex == null) {
                    ex = new JSONObject();
                    lp.put("ex", ex);
                }
                JSONObject sex = sp.optJSONObject("ex");
                if (sex != null) {
                    JSONArray exNames = sex.names();
                    if (exNames != null) {
                        for (int k = 0; k < exNames.length(); k++) {
                            String idx = exNames.getString(k);
                            if (sex.optBoolean(idx, false)) ex.put(idx, true);
                        }
                    }
                }
                if (sp.optBoolean("done", false)) lp.put("done", true);
            }
            store.progress(local.toString());
        } catch (Exception ignored) {
            /* a merge that cannot run leaves the local copy alone, which is the safe direction */
        }
    }

    JSONObject progress() {
        try {
            return new JSONObject(store.progress());
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** Mark one exercise. A task exercise is never marked from here - see Screens.lesson. */
    void markExercise(String lessonId, int index) {
        try {
            JSONObject p = progress();
            JSONObject lp = p.optJSONObject(lessonId);
            if (lp == null) {
                lp = new JSONObject();
                p.put(lessonId, lp);
            }
            JSONObject ex = lp.optJSONObject("ex");
            if (ex == null) {
                ex = new JSONObject();
                lp.put("ex", ex);
            }
            ex.put(String.valueOf(index), true);
            JSONObject lesson = content.lesson(lessonId);
            JSONArray all = lesson == null ? null : lesson.optJSONArray("ex");
            int total = all == null ? 0 : all.length();
            if (total > 0 && ex.length() >= total) lp.put("done", true);
            store.progress(p.toString());
        } catch (Exception ignored) {
            return;
        }
        pushProgress();
        render();
    }

    /* ---------- the room ---------- */

    void connectRoom() {
        if (room != null) return;
        room = new RoomClient(base, store.device(), store.name(), store.token(), new RoomClient.Listener() {
            @Override public void onState(boolean up, String why) {
                connected = up;
                runOnUiThread(() -> { if ("room".equals(route)) render(); });
            }

            @Override public void onHello(JSONArray p, JSONArray history) {
                people = p == null ? new JSONArray() : p;
                messages = history == null ? new JSONArray() : history;
                runOnUiThread(() -> { if ("room".equals(route)) render(); });
            }

            @Override public void onPresence(JSONArray p) {
                people = p == null ? new JSONArray() : p;
                runOnUiThread(() -> { if ("room".equals(route)) render(); });
            }

            @Override public void onMessage(JSONObject m) {
                messages.put(m);
                while (messages.length() > 60) messages.remove(0);
                runOnUiThread(() -> { if ("room".equals(route)) render(); });
            }
        });
        room.start();
    }

    void sendMessage(final String text) {
        final String device = store.device();
        final String name = store.name();
        final String token = store.token();
        new Thread(() -> {
            try {
                RoomClient.send(base, device, name, token, text);
                RoomClient.ping(base, device);
            } catch (Exception e) {
                runOnUiThread(() -> toast(content.s("room_offline", store.lang())));
            }
        }, "room-send").start();
    }
}
