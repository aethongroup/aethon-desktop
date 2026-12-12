package com.aethon.lucid.control;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.view.WindowInsets;
import android.widget.TextView;

/**
 * The screen that turns phone control on and runs the first task.
 *
 * It is a plain Android screen rather than a page in the app because the thing it explains is an
 * Android permission: the user has to leave the app to grant it, and he has to be able to come back to
 * a screen that still says where he was. Every instruction is a tap he can follow alone, including the
 * one Android 13 added - a sideloaded app cannot be given accessibility until "Allow restricted
 * settings" is switched on in its own App info screen.
 *
 * Layout is built in code on purpose: no resource ids to keep in step with a web build, and it wraps
 * at 360 wide because every block is a single column of full-width items.
 */
public class ControlPanelActivity extends Activity implements ControlEngine.Listener {

    private static final String TAG = "LucidControl";
    private static final int VIOLET = 0xFF7C4DFF;
    private static final int INK = 0xFFEDEBFF;
    private static final int MUTED = 0xFF9A97B8;
    private static final int CARD = 0xFF141227;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView status, stepText, outcome, diag;
    private Button startBtn, stopBtn, settingsBtn, restrictedBtn, notifyBtn, offBtn;
    private static final int REQ_NOTIFY = 7401;
    /** Set when the notification permission was asked for by Start, so the answer starts the task. */
    private boolean startAfterNotify;
    private final TextView[] stepRows = new TextView[ControlEngine.TOTAL_STEPS];
    /** The permission instructions: needed while control is off, in the way while a task runs. */
    private LinearLayout setup;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(build());
        ControlEngine.get(this).setListener(this);
        render(ControlEngine.get(this).state());
        refreshPermissionUi();
        handleRequest(savedInstanceState);
    }

    /* A request from the page, which is the chat's recognised sentence. Read only on a fresh create: a
       rotation is not a new request. An unknown task starts nothing and says so on the screen, because
       the page must not be able to name an action this build does not have. */
    private void handleRequest(Bundle savedInstanceState) {
        if (savedInstanceState != null) return;
        Intent in = getIntent();
        if (in == null) return;
        String task = in.getStringExtra("control_task");
        if (task == null) return;
        boolean auto = in.getBooleanExtra("control_autostart", false);
        if (task.length() == 0) {
            Log.i(TAG, "control panel opened from the door, nothing armed");
            return;
        }
        if (!"wifi-on".equals(task)) {
            status.setText("LUCID has no task for that request, so nothing was started.");
            Log.i(TAG, "control request refused task=" + task);
            return;
        }
        boolean on = LucidControlService.isOn() || LucidControlService.enabledInSystem(this);
        Log.i(TAG, "control request task=" + task + " autostart=" + auto + " service_on=" + on);
        if (!auto) {
            status.setText("The Wi-Fi task is ready. Press Start.");
            return;
        }
        if (!on) {
            /* The setup block is already on the screen with the one line and the exact Settings page,
               so nothing is hidden: the task waits for him to turn phone control on. */
            status.setText("The Wi-Fi task is ready, but phone control is off. Turn it on below, then press Start.");
            return;
        }
        if (ControlEngine.get(this).isRunning()) {
            status.setText("A task is already running. Stop it before starting another.");
            return;
        }
        /* Posted, not called here: finish() from inside onCreate leaves the window half-built. */
        ui.post(new Runnable() { @Override public void run() { startTaskAndLeave(); } });
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshPermissionUi();
    }

    @Override
    protected void onDestroy() {
        ControlEngine.get(this).setListener(null);
        super.onDestroy();
    }

    /* --------------------------------------------------------------- layout */

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private View build() {
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(0xFF06060D);
        scroll.setFillViewport(true);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(16), dp(24), dp(16), dp(28));
        /* The last paragraph was drawing under the navigation area on the API 33 frame: the scroll
           view filled the display and nothing accounted for the bar. The bottom padding now carries
           the system's own inset on top of the 28dp, so the text ends above the bar on every device
           instead of only on the one it was looked at on. */
        scroll.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                col.setPadding(dp(16), dp(24), dp(16), dp(28) + insets.getSystemWindowInsetBottom());
                return insets;
            }
        });
        scroll.addView(col, new ScrollView.LayoutParams(
                ScrollView.LayoutParams.MATCH_PARENT, ScrollView.LayoutParams.WRAP_CONTENT));

        TextView title = new TextView(this);
        title.setText("Phone control");
        title.setTextColor(INK);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        col.addView(title);

        TextView sub = new TextView(this);
        sub.setText("LUCID opens another app's screen, reads it, and presses what the task needs. One task at a time, every step shown before it runs, and a stop that works from anywhere.");
        sub.setTextColor(MUTED);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        sub.setPadding(0, dp(6), 0, dp(14));
        col.addView(sub);

        status = new TextView(this);
        status.setTextColor(INK);
        status.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        status.setPadding(dp(12), dp(10), dp(12), dp(10));
        status.setBackgroundColor(CARD);
        col.addView(status, full());

        /* Stop sits directly under the status line, not at the bottom of the screen. While a task is
           running this panel is the nearest thing to the person, and a stop that needs a scroll is not
           a stop that works from wherever he is: in run 48208744677 the gate's dump never reached the
           button that sat below the step list, so a panel that had the control read as a panel that
           had lost it. One control, one place, offered exactly while there is something to stop. */
        stopBtn = button("Stop", false);
        stopBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                ControlEngine.get(ControlPanelActivity.this).stop("the user pressed Stop");
            }
        });
        stopBtn.setVisibility(View.GONE);
        LinearLayout.LayoutParams stl = full();
        stl.topMargin = dp(10);
        col.addView(stopBtn, stl);

        /* How the last task ended, on its own line. The status line above follows the permission, and the
           system can re-bind the service mid-task and flip that line to "off" - which must not be the
           last thing a person reads about a task they just started. */
        /* The diagnostics, on the screen: the same line the log carries. A phone in someone's hand
           cannot give us a logcat, so the panel has to be able to show what the task could see. */
        diag = new TextView(this);
        diag.setTextColor(MUTED);
        diag.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        diag.setPadding(dp(12), dp(4), dp(12), dp(4));
        diag.setVisibility(View.GONE);
        col.addView(diag, full());

        outcome = new TextView(this);
        outcome.setTextColor(INK);
        outcome.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        outcome.setPadding(dp(12), dp(10), dp(12), dp(10));
        LinearLayout.LayoutParams olp = full();
        olp.topMargin = dp(8);
        col.addView(outcome, olp);

        /* --- the permission block, shown while it is off --- */
        setup = new LinearLayout(this);
        setup.setOrientation(LinearLayout.VERTICAL);
        setup.setBackgroundColor(CARD);
        setup.setPadding(dp(12), dp(12), dp(12), dp(12));
        LinearLayout.LayoutParams lp = full();
        lp.topMargin = dp(12);
        col.addView(setup, lp);

        TextView setupTitle = new TextView(this);
        setupTitle.setText("Turn it on - two screens");
        setupTitle.setTextColor(INK);
        setupTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        setupTitle.setTypeface(setupTitle.getTypeface(), android.graphics.Typeface.BOLD);
        setup.addView(setupTitle);

        TextView s1 = new TextView(this);
        s1.setText("1. Settings > Apps > LUCID > the three dots (top right) > Allow restricted settings.\n"
                + "   الإعدادات > التطبيقات > LUCID > النقط الثلاثة > السماح بالإعدادات المقيّدة.\n"
                + "   Android 13 and newer hides the next step until this is on, because the app was installed from a file rather than from Play.");
        s1.setTextColor(MUTED);
        s1.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        s1.setPadding(0, dp(8), 0, dp(8));
        setup.addView(s1);

        TextView s2 = new TextView(this);
        s2.setText("2. Settings > Accessibility > Downloaded apps > LUCID > On, then Allow.\n"
                + "   الإعدادات > إمكانية الوصول > التطبيقات التي تم تنزيلها > LUCID > تشغيل > السماح.");
        s2.setTextColor(MUTED);
        s2.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        s2.setPadding(0, 0, 0, dp(8));
        setup.addView(s2);

        restrictedBtn = button("Open LUCID's App info", false);
        restrictedBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    i.setData(Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (ActivityNotFoundException e) {
                    openAccessibility();
                }
            }
        });
        setup.addView(restrictedBtn, full());

        settingsBtn = button("Open Accessibility settings", false);
        settingsBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { openAccessibility(); }
        });
        LinearLayout.LayoutParams lp2 = full();
        lp2.topMargin = dp(8);
        setup.addView(settingsBtn, lp2);

        /* The stop control lives in the notification, so the notification permission is not a nicety:
           without it, a task that is running has no stop reachable from another app. The ask is here,
           where that sentence is on screen, and never over the opening screen at launch. */
        notifyBtn = button("Allow notifications - so Stop works from other apps", false);
        notifyBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (Build.VERSION.SDK_INT >= 33) {
                    requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFY);
                }
            }
        });
        LinearLayout.LayoutParams lp3 = full();
        lp3.topMargin = dp(8);
        setup.addView(notifyBtn, lp3);

        /* --- the steps of the task --- */
        TextView stepsTitle = new TextView(this);
        stepsTitle.setText("The task: turn the Wi-Fi on");
        stepsTitle.setTextColor(INK);
        stepsTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        stepsTitle.setTypeface(stepsTitle.getTypeface(), android.graphics.Typeface.BOLD);
        stepsTitle.setPadding(0, dp(18), 0, dp(8));
        col.addView(stepsTitle);

        String[] steps = {"Open Settings", "Look for the Wi-Fi switch", "Turn Wi-Fi on", "Check it stayed on"};
        for (int i = 0; i < stepRows.length; i++) {
            TextView row = new TextView(this);
            row.setText((i + 1) + ".  " + steps[i]);
            row.setTextColor(MUTED);
            row.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            row.setPadding(dp(12), dp(10), dp(12), dp(10));
            LinearLayout.LayoutParams rl = full();
            rl.topMargin = dp(6);
            col.addView(row, rl);
            stepRows[i] = row;
        }

        stepText = new TextView(this);
        stepText.setTextColor(INK);
        stepText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        stepText.setPadding(0, dp(12), 0, dp(4));
        col.addView(stepText);

        startBtn = button("Start the task", true);
        startBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                /* The moment of use, which is where Android's own dialog belongs: the task is about to
                   run, the stop control is about to exist only in a notification, so the system asks
                   for that permission now, in its own words, and the task starts either way. */
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                            != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    /* Asked at the moment of use, and the task starts as soon as the system answers:
                       finishing this screen first would take the dialog down with it. */
                    startAfterNotify = true;
                    requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFY);
                    return;
                }
                startTaskAndLeave();

            }
        });
        LinearLayout.LayoutParams sl = full();
        sl.topMargin = dp(14);
        col.addView(startBtn, sl);

        /* The off switch, one tap, in the same screen that asked for the permission. It is the whole
           answer to "how do I take this away again": no Settings, no hunting for the app in a list. */
        offBtn = button("Turn phone control off", false);
        offBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                boolean done = LucidControlService.disableSelfNow();
                if (done) {
                    status.setText("Phone control is off. The service is disabled until you turn it on again in Settings.");
                } else {
                    /* Already off, or an Android older than 7 where an app cannot disable itself: the
                       system's own switch is the only way, so open it rather than pretend. */
                    status.setText("Phone control is off. Nothing is reading the screen.");
                    openAccessibility();
                }
                refreshPermissionUi();
            }
        });
        LinearLayout.LayoutParams offl = full();
        offl.topMargin = dp(8);
        col.addView(offBtn, offl);

        TextView foot = new TextView(this);
        foot.setText("Nothing else on the phone is read, kept or sent. The task touches Settings and the Wi-Fi switch and nothing else, and Stop ends it wherever you are - the notification carries the same button. \"Turn phone control off\" disables the service from here, so nothing is read again until you turn it back on in Settings.");
        foot.setTextColor(MUTED);
        foot.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        foot.setPadding(0, dp(18), 0, 0);
        col.addView(foot);

        return scroll;
    }

    private LinearLayout.LayoutParams full() {
        return new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private Button button(String label, boolean primary) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        b.setTextColor(primary ? Color.WHITE : INK);
        b.setGravity(Gravity.CENTER);
        b.setBackgroundColor(primary ? VIOLET : CARD);
        b.setMinHeight(dp(48));
        b.setPadding(dp(12), dp(12), dp(12), dp(12));
        return b;
    }

    /* -------------------------------------------------------------- state */

    private void openAccessibility() {
        try {
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        } catch (ActivityNotFoundException ignored) { }
    }

    private void refreshPermissionUi() {
        boolean on = LucidControlService.isOn() || LucidControlService.enabledInSystem(this);
        status.setText(on
                ? "Phone control is on."
                : "Phone control is off. Turn it on below and come back.");
        settingsBtn.setEnabled(true);
        restrictedBtn.setEnabled(Build.VERSION.SDK_INT >= 33);
        restrictedBtn.setVisibility(Build.VERSION.SDK_INT >= 33 ? View.VISIBLE : View.GONE);
        startBtn.setEnabled(on && !ControlEngine.get(this).isRunning());
        offBtn.setVisibility(on ? View.VISIBLE : View.GONE);
        boolean canNotify = Build.VERSION.SDK_INT < 33
                || checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                    == android.content.pm.PackageManager.PERMISSION_GRANTED;
        notifyBtn.setVisibility(canNotify ? View.GONE : View.VISIBLE);
    }

    /* The task does not live in this screen any more: it runs in a foreground service, which is what
       gives it the standing to put Settings in front of the user on Android 14, and which owns the
       notification and the Stop button. So the panel finishes instead of hiding behind the app it is
       driving - a step list over the target was ruled out at 360, and an accessibility service cannot
       read its own package's windows, so a panel left in front makes the service blind. */
    private void startTaskAndLeave() {
        /* true: this task was started from the panel, so the service brings the panel back when it ends.
           A task started from anywhere else passes false and leaves the screen alone. */
        ControlTaskService.run(this, true);
        finish();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_NOTIFY) return;
        if (startAfterNotify) {
            startAfterNotify = false;
            startTaskAndLeave();
            return;
        }
        boolean granted = grantResults != null && grantResults.length > 0
                && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED;
        status.setText(granted
                ? "Notifications on: the task can be stopped from the notification, from any app."
                : "Notifications are off, so a running task can only be stopped from this screen.");
        refreshPermissionUi();
    }

    @Override
    public void onState(final ControlEngine.State s) {
        ui.post(new Runnable() {
            @Override public void run() {
                render(s);
                refreshPermissionUi();
            }
        });
    }

    /** The last state actually drawn, so the same state arriving again costs no layout pass. */
    private String renderedKey;

    private void render(ControlEngine.State s) {
        if (s == null) return;
        String key = s.running + "|" + s.step + "|" + s.text + "|" + s.outcome;
        if (key.equals(renderedKey)) return;
        renderedKey = key;
        for (int i = 0; i < stepRows.length; i++) {
            boolean current = s.running && s.step == i + 1;
            boolean past = s.step > i + 1 || (s.finished() && "done".equals(s.outcome));
            stepRows[i].setTextColor(current ? Color.WHITE : past ? VIOLET : MUTED);
            stepRows[i].setBackgroundColor(current ? 0xFF241F45 : 0x00000000);
        }
        stepText.setText(TextUtils.isEmpty(s.text) ? "" : s.text);
        /* One task at a time is enforced in the engine, but a disabled button that looks identical to
           a live one reads as broken: the person taps it, nothing happens, and they conclude the app
           failed. While a task runs this is the running state and Stop is the only live control. */
        if (s.running) {
            startBtn.setText("Running");
            startBtn.setBackgroundColor(0xFF2A2440);
            startBtn.setTextColor(MUTED);
        } else {
            startBtn.setText("Start the task");
            startBtn.setBackgroundColor(VIOLET);
            startBtn.setTextColor(Color.WHITE);
        }
        /* Offered only while a task is running, and enabled only then: a Stop that is there when there
           is nothing to stop teaches a person the button does nothing. */
        stopBtn.setEnabled(s.running);
        stopBtn.setVisibility(s.running ? View.VISIBLE : View.GONE);
        /* Those two screens are for the state where control is off. While a task runs they are the one
           thing on the panel nobody needs, and they were what pushed the live step below the fold: a
           person watching a task needs the step list, not the instructions for turning control on.
           They come back the moment the task ends. */
        setup.setVisibility(s.running ? View.GONE : View.VISIBLE);
        ControlEngine.State last = ControlEngine.get(this).lastFinished();
        outcome.setText(last == null ? "" : last.text);
        outcome.setVisibility(last == null ? View.GONE : View.VISIBLE);
        /* Every ending shows what the last look at the screen found - not only the failures. A task that
           reports done is also a claim about the screen ("I opened Settings, I found the Wi-Fi switch, I
           pressed it"), and the person is entitled to the same evidence we log: which window was read,
           what was in it, what was pressed. Showing it only on failure meant the app told us things it
           never told him, and a task that quietly did the wrong thing looked like one that worked.
           Not while a task is running: then `last` is the previous task's finding and the live step list
           is what the panel is for. */
        boolean showDiag = last != null && !s.running;
        /* One line after a good task, the whole finding after a bad one. The panel's job when it worked is
           "here is what I saw, and here is what I did"; the multi-line walk of the window is what a failure
           needs, because that is where the reason lives. A transcript after a success buries the one
           sentence that matters. */
        String look = ControlEngine.get(this).lastSearch();
        if (showDiag && "done".equals(last.outcome)) {
            int nl = look.indexOf('\n');
            if (nl > 0) look = look.substring(0, nl);
        }
        diag.setText(showDiag ? look : "");
        diag.setVisibility(showDiag ? View.VISIBLE : View.GONE);
    }
}
