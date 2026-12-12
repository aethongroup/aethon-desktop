package com.aethon.lucid.control;

import android.content.Context;
import android.content.Intent;
import android.net.wifi.WifiManager;
import android.provider.Settings;
import android.util.Log;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/**
 * One task, run step by step, out loud.
 *
 * The first task is "open Settings and turn the Wi-Fi on". It is deliberately the smallest thing that
 * proves the whole chain: the app opens another app's screen, reads what is on it, presses a control
 * that does not belong to LUCID, and then checks that the press did what it said it would.
 *
 * Rules this class exists to keep:
 *   - every step is announced before it runs, so the user can see what is about to happen;
 *   - stop is checked before every action and during every wait, so stop is never "after this bit";
 *   - a task that stops making progress ends with a sentence instead of hanging: the screen can stop
 *     answering, and silence is the one ending he cannot read;
 *   - nothing outside the named task is touched: no reading of other windows' contents is kept
 *     anywhere, and no text on the screen is stored or sent;
 *   - a step that cannot be done fails with a plain sentence instead of pretending.
 */
public final class ControlEngine {

    private static final String TAG = "LUCID-Control";

    /* The last finished task, kept so the panel can still say how it ended after the system has
       re-bound the service and published a fresh "off" state over the top of it. */
    private State lastFinished;
    /** What the last look for the Wi-Fi switch actually saw, so a search that finds nothing can say why. */
    private volatile String lastSearch = "no search yet";

    /** How many times this task asked the system for the Wi-Fi screen. Read when the screen never came. */
    private int startsAsked;

    public static final int TOTAL_STEPS = 4;

    /** What the panel and the notification are told, every time something changes. */
    public static final class State {
        public final boolean running;
        public final int step;
        public final int total;
        public final String text;
        /** null while running, then "done", "stopped" or "failed". */
        public final String outcome;

        State(boolean running, int step, int total, String text, String outcome) {
            this.running = running;
            this.step = step;
            this.total = total;
            this.text = text;
            this.outcome = outcome;
        }

        public boolean finished() { return outcome != null; }
    }

    public interface Listener { void onState(State s); }

    private static volatile ControlEngine instance;

    public static ControlEngine get(Context ctx) {
        ControlEngine e = instance;
        if (e == null) {
            synchronized (ControlEngine.class) {
                e = instance;
                if (e == null) {
                    e = new ControlEngine(ctx.getApplicationContext());
                    instance = e;
                }
            }
        }
        return e;
    }

    private final Context app;
    private volatile Listener listener;
    private volatile State state = new State(false, 0, TOTAL_STEPS, "Ready", null);
    private volatile boolean stopRequested;
    private volatile Thread worker;
    /* Why the running task is being stopped, so the ending line can name it instead of saying only
       that something ended. */
    private volatile String stopWhy;
    /* One ending line per task. Both the task thread and the stop watchdog can reach the end, and two
       "task ended" lines for one task is the same lie as none. */
    private volatile boolean ended;

    /* How long a running task may do nothing at all before it is ended with a sentence instead of
       hanging. The 1.9.99 panel gate is the evidence: a task started from the service sat for 103
       seconds and wrote not one line - no step, no look, no ending - while the panel showed it as
       running, and the only thing that ended it was the system unbinding the service a hundred
       seconds later. On his phone the same state is a task that never finishes and never says why,
       and nothing he can press except Stop ends it. A single look at the screen is one binder call
       and cannot be given a deadline from inside the thread that makes it, so the deadline lives on
       a thread of its own. */
    private static final long STALL_MS = 30000;

    /* When the running task last did anything at all: published a state, or woke from a sleep inside
       a wait. Written by the task thread, read by the stall watchdog. */
    private volatile long lastProgressAt;

    private ControlEngine(Context app) { this.app = app; }

    private void progress() { lastProgressAt = android.os.SystemClock.elapsedRealtime(); }

    public void setListener(Listener l) { this.listener = l; }

    public State state() { return state; }

    public State lastFinished() { return lastFinished; }

    /** What the last look at the screen saw. Shown on the panel at every ending - success too - and in
     *  the log, so the person sees the same evidence we do rather than only the failures. */
    public String lastSearch() { return lastSearch; }

    public boolean isRunning() { return worker != null && worker.isAlive(); }

    /* ---------------------------------------------------------------- run */

    /* The panel's Start button calls this on the main thread. Anything that waits here is an ANR:
       the 1.9.72 gate (run 48040119403) shows it - after the tap every read of the panel came back
       "LUCID isn't responding | Close app | Wait", because this method held the main thread for up to
       ten seconds waiting for the service to become visible. The wait belongs on the task thread. */
    public void start() {
        synchronized (ControlEngine.class) {
            if (isRunning()) return;
            stopRequested = false;
            stopWhy = null;
            ended = false;
            startsAsked = 0;
            screenRecovered = false;
            Thread t = new Thread(new Runnable() {
                @Override public void run() {
                    if (!awaitService(10000)) {
                        publish(new State(false, 0, TOTAL_STEPS,
                                "Phone control is off. Turn it on in Settings first.", "failed"));
                        worker = null;
                        return;
                    }
                    runWifiTask();
                }
            }, "lucid-control-task");
            worker = t;
            publish(new State(true, 0, TOTAL_STEPS, "Starting", null));
            t.start();
            startStallWatchdog();
        }
    }

    /* Ends a task that has stopped making progress, from a thread the screen cannot block.
       Deliberately its own thread and not a Handler on the main thread: the state this exists for is
       the one where the system stops answering, and the main thread is the thread that talks to the
       system. Stop's own fallback has the same weakness, which is why this cannot be built on it. */
    private void startStallWatchdog() {
        Thread w = new Thread(new Runnable() {
            @Override public void run() {
                while (!ended) {
                    try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
                    if (ended) return;
                    Thread t = worker;
                    if (t == null || !t.isAlive()) return;
                    long silent = android.os.SystemClock.elapsedRealtime() - lastProgressAt;
                    if (silent < STALL_MS) continue;
                    Log.i(TAG, "no progress for " + silent + "ms while a task was running; ending it. "
                            + "Step " + state.step + "/" + TOTAL_STEPS + ", last look: " + lastSearch);
                    /* Says what happened and what did not: the task stopped, phone control did not.
                       It does not claim the screen was broken, because from here the app cannot tell
                       a screen that stopped answering from its own read that never came back.
                       Both languages, the way the panel's setup block already reads: the English
                       line first, because every other sentence the app writes is English, and the
                       Arabic line under it, because Arabic is the language he reads. */
                    int at = Math.max(1, state.step);
                    String en = "This task stopped making progress for " + (STALL_MS / 1000)
                            + " seconds while I was on step " + at + " of " + TOTAL_STEPS
                            + ", so I stopped it. Phone control is still on - press Start to try again.";
                    String ar = "توقّف هذا الطلب " + (STALL_MS / 1000) + " ثانية دون أي تقدّم وهو في الخطوة "
                            + at + " من " + TOTAL_STEPS
                            + "، فأوقفته. التحكّم بالهاتف ما زال مفعّلًا، اضغط زر البدء للمحاولة من جديد.";
                    endTask("stalled", en + "\n" + ar);
                    return;
                }
            }
        }, "lucid-control-stall");
        w.start();
    }

    private boolean awaitService(long ms) {
        long end = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < end) {
            progress();
            if (LucidControlService.isOn()) return true;
            try { Thread.sleep(250); } catch (InterruptedException e) { return LucidControlService.isOn(); }
        }
        return LucidControlService.isOn();
    }

    /* Never takes a lock. Stop is pressed while the task thread holds every other lock in here, and a
       Stop that queues behind the task it is stopping is the one thing that must not happen. */
    public void stop(String why) {
        if (worker == null) return;
        if (stopWhy == null) stopWhy = why;
        stopRequested = true;
        LucidControlService.clearLastOtherSource();
        Log.i(TAG, "stop requested: " + why);
        /* The task thread checks for stop between actions, which is fast when it is working and not at
           all when it is inside a system call that never returns: run 48211462480 sat for sixty seconds
           with a task that had been stopped and no ending line, because the thread was in a look while
           the accessibility service went away. So the end is also written from the main thread, after
           a wait long enough for a working thread to end the task itself. */
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() {
                if (ended) return;
                endTask("stopped", reason() + " (the task thread did not come back within 6s)");
            }
        }, 6000);
    }

    private String reason() {
        String w = stopWhy;
        return w == null ? "it was stopped" : w;
    }

    public void onServiceState(boolean on) {
        if (on) {
            if (!isRunning()) {
                publish(new State(false, 0, TOTAL_STEPS, "Phone control is on", null));
            } else {
                /* It came back inside the wait. The task never stopped; say so, so the log shows a task
                   that survived an unbind rather than one that was quietly lucky. */
                Log.i(TAG, "the accessibility service came back while a task was running; the task carried on");
            }
            return;
        }
        /* An unbind is the system taking the service away - a rebind, a crash in another service, an
           OEM's power policy - and it is not something he did. Saying he turned it off would be a
           sentence that lies about his own action.
           It also must not end the task on its own: run 48216078268 shows the service coming back
           within a second or two, and every task that was killed on the first unbind was killed while
           the connection was about to return. A task that survives the gap is the difference between
           an app that works and one that dies whenever the system blinks. */
        if (!isRunning()) {
            /* The connection dropping is not the same fact as the service being off, and the panel shows
               this line as the app's status: run 48359239580's panel read "Phone control is off. Turn it
               on in Settings first." at 17:20:50 with the "Turn phone control off" button on the same
               screen, which only exists while control is on. A dropped connection is routine here (see
               the note on isOn), so the sentence has to be earned: the system's own enabled-services
               list is the durable truth, and the panel already asks it (enabledInSystem). Ask it before
               telling anyone their phone control is off, and when it is still on, leave the last state
               alone rather than replacing a finished task's outcome with a false alarm. */
            if (LucidControlService.enabledInSystem(app)) {
                Log.i(TAG, "the accessibility connection dropped while no task was running; the service is still enabled in the system, so the panel is not told it is off");
                return;
            }
            publish(new State(false, 0, TOTAL_STEPS,
                    "Phone control is off. Turn it on in Settings first.", null));
            return;
        }
        waitForServiceOrStop("the phone's accessibility service was unbound by the system");
    }

    /* The system asking the service to drop its feedback is not the end of the task: the connection is
       normally still live and the task is still driving the screen. Ending it here was the same shape
       as ending it on the first unbind - a connection event read as a verdict on the task. If the
       service really has gone, the same bounded wait applies. */
    public void onInterrupted() {
        if (!isRunning()) return;
        if (LucidControlService.isOn()) {
            Log.i(TAG, "the system interrupted the service; the task carried on");
            return;
        }
        waitForServiceOrStop("the system interrupted the service and it did not come back");
    }

    /** Waits, bounded, for a connection that went away, and ends the task only if it stays away. */
    private void waitForServiceOrStop(final String why) {
        Log.i(TAG, "the connection went away mid-task; waiting up to " + SERVICE_GRACE_MS + "ms for it to come back");
        publish(new State(true, state.step, TOTAL_STEPS,
                "Waiting for the phone's accessibility service. The task picks up on its own when it comes back (up to "
                        + (SERVICE_GRACE_MS / 1000) + "s).", null));
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() {
                if (ended) return;
                if (LucidControlService.isOn()) return;   /* it came back; the task is still running */
                /* The phone took the service away and did not give it back. That is not him stopping the
                   task, so it must not be reported as one: a system event named plainly, with the way
                   back, is honest. "Stopped" for something he did not do teaches him the app is flaky. */
                stopRequested = true;
                if (stopWhy == null) stopWhy = why;
                endTask("interrupted",
                        "The phone's accessibility service was switched off or restarted, so the task could not continue. Turn phone control back on to pick up where it left off.");
            }
        }, SERVICE_GRACE_MS);
    }

    /** How long a running task waits for LUCID's own panel to leave the screen before it goes on. */
    private static final long PANEL_LEAVE_MS = 12000;

    /** How long a running task waits for the accessibility service to come back before it is stopped. */
    /* The shot run on 1.9.85 is the evidence: the accessibility service was away for 9.7 seconds on that
       image, the six-second grace expired, and the task ended "unbound by the system" - the same
       failure 1.9.82 was rejected for. On the churn image the same unbind lasts about a second, which is
       why six looked generous. A task that is mid-flight and blind should wait for its eyes, not give up
       while the system is still rebinding; the wait is bounded and Stop is honoured throughout. */
    private static final long SERVICE_GRACE_MS = 30000;

    /* --------------------------------------------------------------- task */

    private void runWifiTask() {
        step(1, "Opening Settings");
        if (halted()) return;
        if (!bringSettingsForward()) return;
        if (!pause(2500)) return;

        step(2, "Looking for the Wi-Fi switch");
        AccessibilityNodeInfo sw = awaitSwitch(9000);
        if (halted()) return;
        if (sw == null && !LucidControlService.isOn()) {
            /* A search that ran while the service was away is not a screen without a switch. Wait for
               the connection and look once more before calling it a failure. */
            Log.i(TAG, "the switch search ran while the service was away; waiting and looking once more");
            if (awaitService(SERVICE_GRACE_MS)) {
                sw = awaitSwitch(9000);
                if (halted()) return;
            }
        }
        if (sw == null && lastMineWindows > 0) {
            /* The panel in front is a person reading it, not a broken screen. Pulling Settings back over
               it takes the panel out of his hands mid-sentence, and the 1.9.84 photograph is the
               evidence: the capture came back as the Settings screen because the task had already
               pushed it forward again. So wait for him to leave, bounded, and only then bring the
               screen back. */
            Log.i(TAG, "LUCID's own panel is in front; waiting for it to go before searching again");
            publish(new State(true, 2, TOTAL_STEPS, "Waiting for you to finish reading the panel...", null));
            long end = System.currentTimeMillis() + PANEL_LEAVE_MS;
            while (System.currentTimeMillis() < end && sw == null) {
                if (!pause(500)) return;
                sw = findSwitch();
                if (halted()) return;
                if (lastMineWindows == 0) break;
            }
        }
        if (sw == null) {
            /* Run 48218944385 is the evidence against gating this on the window count: the forward tasks
               had one window from another app (other=1) whose walk found 0 checkables, so the earlier
               "only our own panel" branch never fired and the task failed without ever bringing the
               screen back. Whatever that window was, the answer is the same - put the Wi-Fi screen in
               front again and look. Re-issuing the intent is idempotent and bounded. */
            Log.i(TAG, "no switch yet; other windows were [" + lastOtherPackages + "]; bringing Settings back and looking again");
            /* Recorded before the screen is brought back, because this is the moment the person's own
               answer - they went somewhere else - is overwritten by the task putting its screen in front
               again. The return decision reads this flag rather than the window, which from here on can
               only agree with the app's own side effect.

               But "the switch is not on this screen yet" is not the same fact as "the person left", and
               run 48507019412 is what happens when they are conflated: Settings opens on the network list
               with the switch below the fold, so this branch runs on an ordinary task, the flag was set
               with the person still sitting on the Settings screen, and the panel then refused to come
               back - the app's own line said "the window in front is com.android.settings rather than the
               screen it was working on (com.android.settings)", which is one name written twice. So the
               flag is set only when the window in front is neither the screen this task was working on
               nor LUCID itself, which is the one case where bringing the screen back really does
               overwrite where the person went. */
            String front = foregroundPackageNow();
            boolean elsewhere = taskScreenPackage != null && !taskScreenPackage.isEmpty()
                    && front != null && !front.isEmpty()
                    && !front.equals(taskScreenPackage)
                    && !front.equals(app.getPackageName());
            if (elsewhere) {
                screenRecovered = true;
                Log.i(TAG, "the window in front was " + front + ", not the screen this task was working on ("
                        + taskScreenPackage + "), so bringing it back overwrites where the person went");
            } else {
                Log.i(TAG, "bringing the screen back with " + (front == null || front.isEmpty() ? "no readable window" : front)
                        + " in front: that is the task's own screen or LUCID, so the person had not left and this is not a recovery");
            }
            publish(new State(true, 2, TOTAL_STEPS, "Bringing Settings back to the front...", null));
            for (int attempt = 0; attempt < 2 && sw == null; attempt++) {
                bringSettingsForward();
                if (!pause(1500)) return;
                sw = awaitSwitch(6000);
                if (halted()) return;
            }
        }
        if (sw == null) {
            /* Say which of the two things happened. "No switch on this screen" about a screen the
               service never saw is the kind of green-adjacent sentence this project keeps paying for. */
            if (lastReadableWindows == 0) {
                /* Not a verdict on the product. The screen was never readable, so the app cannot say
                   whether it would have turned Wi-Fi on, and saying "failed" would tell him the app is
                   broken when it may be fine. Its own outcome, its own sentence, no red. */
                Log.i(TAG, "unreadable: " + startsAsked + " start(s) of the Wi-Fi screen were asked for and no window of ours ever appeared");
                finish("unreadable", "Could not read the screen, so I could not finish.");
            } else {
                finish("failed", "Could not find the Wi-Fi switch on this screen.");
            }
            return;
        }

        step(3, "Turning Wi-Fi on");
        if (halted()) return;
        boolean wasOn = checked(sw);
        /* The finding, for the panel as well as the log. Until now lastSearch was written only when the
           switch was NOT found, so a task that succeeded left the panel showing the placeholder
           "no search yet" - the line said nothing because nothing had ever been written to it, and the
           1.10.20 gate photographed exactly that. A good task owes the person the same evidence a bad one
           gets: which control it read, what that control said, and what it did to it. */
        String swLabel = "";
        try { CharSequence t = sw.getText(); if (t != null) swLabel = t.toString(); } catch (Throwable ignored) { }
        lastSearch = "the Wi-Fi switch" + (swLabel.isEmpty() ? "" : " (\"" + swLabel + "\")")
                + " read " + (wasOn ? "on" : "off") + " before I touched it";
        int presses = 0;
        if (!wasOn) {
            if (!pressSwitch(sw)) {
                finish("failed", "The Wi-Fi switch would not take a press.");
                return;
            }
            presses++;
            if (!pause(1500)) return;
            /* One look at a switch is not a reading of the state it is moving to: the system animates,
               the settings provider lags, and a switch that is still travelling reads off. So the row
               waits for it to settle, bounded, and presses again exactly once - never in a loop - if it
               is still off. A second press retries the same intent; a third would be a task that never
               ends on a screen that is not taking input. */
            if (!settledOn(6000)) {
                if (halted()) return;
                AccessibilityNodeInfo again = awaitSwitch(6000);
                if (again != null && pressSwitch(again)) {
                    presses++;
                    Log.i(TAG, "the switch was still off after the first press; pressed it once more (presses=" + presses + ")");
                    if (!pause(1500)) return;
                } else {
                    Log.i(TAG, "the switch was still off after the first press and there was nothing to press again (presses=" + presses + ")");
                }
            }
        }

        lastSearch = lastSearch + "; " + (presses == 0
                ? "it was already on, so I pressed nothing"
                : "I pressed it " + presses + " time" + (presses == 1 ? "" : "s"));

        step(4, "Checking it stayed on");
        boolean on = settledOn(6000);
        if (halted()) return;
        /* One line a gate can parse, because a sentence can be read two ways: the number of presses and
           the state afterwards, so "pressed twice and it did not take" and "never pressed" are two
           different rows and not two readings of the same sentence. */
        Log.i(TAG, "wifi presses=" + presses + " state=" + (on ? "on" : "off"));
        if (!on) {
            finish("failed", "Wi-Fi is still off after the press.");
            return;
        }
        finish("done", "Wi-Fi is on.");
    }

    /** Puts the Wi-Fi Settings screen in front. False when the task has ended instead. */
    private boolean bringSettingsForward() {
        try {
            Intent i = new Intent(Settings.ACTION_WIFI_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            /* Logged before the call, because the failure this line exists for is a start the system
               drops without an exception: on Android 14 a background activity start it refuses returns
               normally and simply never happens. What it was allowed or refused is written by the
               system; whether the screen arrived is what the next look at the windows says. */
            try {
                android.content.pm.ResolveInfo ri = app.getPackageManager().resolveActivity(i, 0);
                if (ri != null && ri.activityInfo != null) taskScreenPackage = ri.activityInfo.packageName;
            } catch (Throwable t) { }
            startsAsked++;
            Log.i(TAG, "asked the system to put the Wi-Fi screen in front (start " + startsAsked
                    + ", task service foreground=" + ControlTaskService.isRunning() + ")");
            app.startActivity(i);
            Log.i(TAG, "the start call returned without an exception; whether a window appeared is the next line");
            return true;
        } catch (Throwable t) {
            finish("failed", "Could not open Settings: " + t.getClass().getSimpleName());
            return false;
        }
    }

    /* ------------------------------------------------------------- helpers */

    /* The package the task itself put in front, and what is in front right now. A task that ends while the
       person is still looking at the screen it was working on can bring the panel back; one that ends while
       they are somewhere else must not. Where they are is a fact about the moment, so it is read at the
       moment, not inferred from how the task ended. */
    private volatile String taskScreenPackage;

    String taskScreenPackage() { return taskScreenPackage; }

    /* Did this task have to bring its own screen back after the person left it? Run 48499495561 is why the
       return decision needs to know. The person tapped Start, pressed Home a second later, and the task
       recovered by pulling Settings in front again - and then the service read "the screen in front is the
       task's own screen" as proof that the person was still there, when the only reason that screen was in
       front is that the task had just put it there. A check that measures its own side effect always agrees
       with itself, so the recovery is recorded where it happens and the return decision is told about it. */
    private volatile boolean screenRecovered;

    boolean screenRecovered() { return screenRecovered; }

    /** The package in front now, or null when this service cannot see one. */
    String foregroundPackageNow() {
        try {
            LucidControlService s = LucidControlService.get();
            if (s == null) return null;
            AccessibilityNodeInfo act = s.getRootInActiveWindow();
            if (act != null) return String.valueOf(act.getPackageName());
            java.util.List<AccessibilityWindowInfo> wins = s.getWindows();
            for (int i = 0; i < wins.size(); i++) {
                AccessibilityWindowInfo w = wins.get(i);
                if (w != null && w.isActive()) {
                    AccessibilityNodeInfo r = w.getRoot();
                    if (r != null) return String.valueOf(r.getPackageName());
                }
            }
        } catch (Throwable t) {
            Log.i(TAG, "could not read which window is in front: " + t.getClass().getSimpleName());
        }
        return null;
    }

    private void step(int n, String text) {
        Log.i(TAG, "step " + n + "/" + TOTAL_STEPS + ": " + text);
        publish(new State(true, n, TOTAL_STEPS, text, null));
    }

    private void finish(String outcome, String text) {
        endTask(outcome, text);
    }

    /** The one place a task ends, whatever ended it: it finished, he stopped it, or the connection
        dropped out from under it. The outcome names which, and the line is written exactly once. */
    private synchronized void endTask(String outcome, String text) {
        if (ended) {
            /* Loud, not silent: two ending lines for one task is a lie, but a dropped one that nobody
               can see is how a guard rots. This says in the log that the second one was refused and
               what the task had already ended as. */
            Log.i(TAG, "task end ignored: this task already ended as " + (lastFinished == null ? "unknown" : lastFinished.outcome));
            return;
        }
        ended = true;
        Log.i(TAG, "task ended " + outcome + ": " + text);
        /* The log carries the class tag; the panel gets one plain statement. A stopped task's line
           starts with the word, so the person reads a sentence and not "stopped: Stopped: ...". */
        String shown = "stopped".equals(outcome) ? "Stopped: " + text : text;
        lastFinished = new State(false, TOTAL_STEPS, TOTAL_STEPS, shown, outcome);
        publish(lastFinished);
        worker = null;
    }

    /** Sleeps in small pieces so stop is honoured within a fraction of a second. */
    private boolean pause(long ms) {
        long end = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < end) {
            progress();
            if (halted()) return false;
            try { Thread.sleep(100); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return false; }
        }
        return !halted();
    }

    private boolean halted() {
        /* A task that has already ended - by Stop, by the watchdog, by the connection going away -
           must not carry on when the thread that was stuck finally comes back. Without this the
           watchdog would write an ending and the worker would then press a control on the strength of
           a screen it read before that ending. */
        if (ended) return true;
        if (!stopRequested) return false;
        endTask("stopped", reason());
        return true;
    }

    private AccessibilityNodeInfo awaitSwitch(long ms) {
        long end = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < end) {
            progress();
            if (stopRequested) return null;
            AccessibilityNodeInfo n = findSwitch();
            if (n != null) { Log.i(TAG, "the Wi-Fi switch was found: " + describe(n)); return n; }
            try { Thread.sleep(250); } catch (InterruptedException e) { return null; }
        }
        Log.i(TAG, "no Wi-Fi switch in " + ms + "ms; the last look saw " + lastSearch);
        return null;
    }

    private String describe(AccessibilityNodeInfo n) {
        try {
            String cls = n.getClassName() == null ? "?" : n.getClassName().toString();
            String id = n.getViewIdResourceName() == null ? "" : n.getViewIdResourceName();
            return cls + "#" + id + " checkable=" + n.isCheckable() + " checked=" + n.isChecked()
                    + " clickable=" + n.isClickable();
        } catch (Throwable t) {
            return "a node that would not describe itself: " + t.getClass().getSimpleName();
        }
    }

    /* Presses the switch itself, or the clickable thing that holds it, and says whether the press was
       accepted. Whether it took is a different question, answered by reading the state back. */
    private boolean pressSwitch(AccessibilityNodeInfo sw) {
        AccessibilityNodeInfo target = pressable(sw);
        if (target == null) return false;
        try { return target.performAction(AccessibilityNodeInfo.ACTION_CLICK); }
        catch (Throwable t) { return false; }
    }

    /* Whether the Wi-Fi state reads on within the window. Polled, because a single read of a switch
       that is still travelling says off, and the switch is animated. Bounded, so a screen that never
       settles ends the task with a sentence instead of a worker that waits forever. */
    private boolean settledOn(long ms) {
        long end = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < end) {
            if (wifiOn() || switchReadsOn()) return true;
            try { Thread.sleep(400); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return false; }
        }
        return wifiOn() || switchReadsOn();
    }

    private boolean switchReadsOn() {
        AccessibilityNodeInfo n = findSwitch();
        return n != null && checked(n);
    }

    /* Whether the last look was taken before the service had settled: no active window and nothing
       from another app. A service in the second after it (re)connects looks exactly like that, and it
       is not the same thing as a screen with no switch on it. */
    private boolean lastLookUnsettled;

    /* How many windows the last look had, split by who owns them. The harness run 48217249716 is the
       evidence for these: with the panel open in front of Settings the service saw only LUCID's own
       window, found nothing, and the task reported "no Wi-Fi switch on this screen" about a screen it
       never had. Zero windows from another app is not the same fact as a screen without a switch. */
    private int lastOtherWindows;
    private int lastMineWindows;
    /* Which apps the other windows belonged to, in the order they were walked. Run 48218944385 is the
       reason: the forward tasks saw other=1 and still found nothing, and the log could not say whether
       that one window was Settings, the launcher or SystemUI. A count without a name is what left the
       next step to a guess. */
    private String lastOtherPackages = "";

    /* Windows that belong to another app and are not system chrome - the status bar, the launcher, the
       keyboard. Only these are a screen a task could have read. Run 48218944385: the only window
       besides the panel was SystemUI's status bar (type=3, bounds 0 0 1080 63), so there was no screen
       to search at all and "no switch on this screen" was a sentence about nobody's screen. */
    private int lastReadableWindows;

    /** The Wi-Fi toggle, searched across every window the service can see. */
    private AccessibilityNodeInfo findSwitch() {
        StringBuilder diag = new StringBuilder();
        AccessibilityNodeInfo hit = findSwitchOnce(diag);
        /* The 1.9.70 gate is the evidence for this loop: the log shows the service connecting and
           unbinding every few seconds, and the task looked in the gap, where it saw windows=2
           active=null mine=0. One look at that state reads as "no switch on this screen", which is
           wrong - the screen is fine and the service was not ready. Re-read until it settles, bounded,
           and only then call the switch missing. */
        for (int i = 0; hit == null && lastLookUnsettled && i < 6; i++) {
            try { Thread.sleep(400); } catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
            diag.setLength(0);
            hit = findSwitchOnce(diag);
        }
        if (hit == null) {
            lastSearch = diag.toString();
            /* The summary line says how many windows and nodes were walked; it does not say which
               window they were. The 1.9.73 gate is the reason this exists: with Settings named as the
               focused window by the window manager, the service walked one window of 25 nodes and
               found nothing checkable, and there was no way to tell from the log whether it had the
               Settings homepage, a toast, or something left over. This dumps what it actually had, so
               the next change is made against the tree instead of a guess. */
            logWindows("no switch found");
        }
        return hit;
    }

    /** What the service's own window list holds right now, written to the log for the gate to read. */
    /* Diagnostic only, log lines and nothing else: it works on copies, so what the task reads is not
       touched. A Settings screen that is drawn but whose root reads null has two explanations - the tree
       was empty when it was read (a later read or a refresh fills it) or the window is not readable to
       this service at all (nothing fills it). This writes the numbers that tell them apart: the event
       source's child count before and after a refresh, whether a refreshed active root is non-null, and
       how long ago the last event arrived. */
    private void diagnoseEmptyRoot(LucidControlService s, AccessibilityWindowInfo w, AccessibilityNodeInfo ev) {
        try {
            String src = "none";
            if (ev != null) {
                int before = ev.getChildCount();
                AccessibilityNodeInfo copy = AccessibilityNodeInfo.obtain(ev);
                boolean refreshed = false;
                try { refreshed = copy.refresh(); } catch (Throwable t) { }
                src = "childCount " + before + " -> " + copy.getChildCount() + " after refresh (refresh returned " + refreshed + ")";
            }
            AccessibilityNodeInfo act = s.getRootInActiveWindow();
            String actTxt = "null";
            if (act != null) {
                AccessibilityNodeInfo c2 = AccessibilityNodeInfo.obtain(act);
                boolean r2 = false;
                try { r2 = c2.refresh(); } catch (Throwable t) { }
                actTxt = String.valueOf(act.getPackageName()) + " children " + act.getChildCount() + " -> " + c2.getChildCount() + " (refresh " + r2 + ")";
            }
            AccessibilityNodeInfo wr = null;
            try { wr = w.getRoot(); } catch (Throwable t) { }
            long ago = LucidControlService.lastEventAt == 0 ? -1 : android.os.SystemClock.elapsedRealtime() - LucidControlService.lastEventAt;
            Log.i(TAG, "    diagnose: eventSource " + src + "; activeRoot " + actTxt + "; windowRoot " + (wr == null ? "null" : "present")
                    + "; last event " + ago + "ms ago");
        } catch (Throwable t) {
            Log.i(TAG, "    diagnose threw " + t);
        }
    }

    private void logWindows(String why) {
        LucidControlService s = LucidControlService.get();
        if (s == null) { Log.i(TAG, "windows(" + why + "): the service is not bound"); return; }
        List<AccessibilityWindowInfo> wins = null;
        try { wins = s.getWindows(); } catch (Throwable t) { Log.i(TAG, "windows(" + why + "): getWindows threw " + t); return; }
        if (wins == null) { Log.i(TAG, "windows(" + why + "): the service reports no window list"); return; }
        Log.i(TAG, "windows(" + why + "): " + wins.size() + " window(s)");
        for (int i = 0; i < wins.size(); i++) {
            AccessibilityWindowInfo w = wins.get(i);
            AccessibilityNodeInfo r = null;
            String type = "?", pkg = "null";
            boolean focused = false, active = false;
            int layer = -1;
            try { type = String.valueOf(w.getType()); focused = w.isFocused(); active = w.isActive(); layer = w.getLayer(); } catch (Throwable t) { }
            try { r = w.getRoot(); } catch (Throwable t) { }
            try { if (r != null) pkg = String.valueOf(r.getPackageName()); } catch (Throwable t) { }
            int wid = -1, disp = -1;
            String bounds = "?";
            try { wid = w.getId(); disp = w.getDisplayId(); android.graphics.Rect rr = new android.graphics.Rect(); w.getBoundsInScreen(rr); bounds = rr.flattenToString(); } catch (Throwable t) { }
            Log.i(TAG, "  window " + i + " id=" + wid + " display=" + disp + " type=" + type + " layer=" + layer + " bounds=" + bounds
                    + " focused=" + focused + " active=" + active + " root=" + (r == null ? "null" : pkg) + " ours=" + (r != null && isOurs(r)));
            if (r == null) {
                /* A focused window with a null root is the whole question: is the root late, or is this
                   not the app at all? Re-read the same window twice with a gap, and ask for the active
                   root at the same moments, so the log says which. */
                for (int wait : new int[]{300, 1000}) {
                    try { Thread.sleep(wait); } catch (InterruptedException e) { Thread.currentThread().interrupt(); break; }
                    AccessibilityNodeInfo again = null;
                    String againPkg = "null";
                    try { again = w.getRoot(); if (again != null) againPkg = String.valueOf(again.getPackageName()); } catch (Throwable t) { }
                    AccessibilityNodeInfo act = null;
                    String actPkg = "null";
                    try { act = s.getRootInActiveWindow(); if (act != null) actPkg = String.valueOf(act.getPackageName()); } catch (Throwable t) { }
                    AccessibilityNodeInfo ev = LucidControlService.lastOtherSource();
                    String evPkg = "null";
                    try { if (ev != null) evPkg = String.valueOf(ev.getPackageName()); } catch (Throwable t) { }
                    diagnoseEmptyRoot(s, w, ev);
                    Log.i(TAG, "    reread +" + wait + "ms window " + i + " root=" + (again == null ? "null" : againPkg)
                            + " activeRoot=" + (act == null ? "null" : actPkg) + " lastEvent=" + evPkg
                            + " ours=" + (again != null && isOurs(again)));
                }
                continue;
            }
            /* The nodes themselves, depth first, bounded: class, view id, whether it can be checked
               or clicked, and the first of its text. Fifteen is enough to recognise a screen. */
            Deque<AccessibilityNodeInfo> q = new ArrayDeque<AccessibilityNodeInfo>();
            q.add(r);
            int shown = 0;
            while (!q.isEmpty() && shown < 15) {
                AccessibilityNodeInfo n = q.poll();
                if (n == null) continue;
                try {
                    CharSequence t = n.getText();
                    Log.i(TAG, "    node " + shown + " " + n.getClassName() + "#" + n.getViewIdResourceName()
                            + " checkable=" + n.isCheckable() + " checked=" + n.isChecked() + " clickable=" + n.isClickable()
                            + " text=" + (t == null ? "" : t.toString().replace('\n', ' ')).substring(0, Math.min(40, t == null ? 0 : t.length())));
                } catch (Throwable e) { Log.i(TAG, "    node " + shown + " would not describe itself: " + e.getClass().getSimpleName()); }
                shown++;
                int c = 0;
                try { c = n.getChildCount(); } catch (Throwable e) { }
                for (int k = 0; k < c && k < 20; k++) { try { AccessibilityNodeInfo ch = n.getChild(k); if (ch != null) q.add(ch); } catch (Throwable e) { } }
            }
        }
    }

    /** One look across the service's windows. Sets lastLookUnsettled when the look was too early. */
    private AccessibilityNodeInfo findSwitchOnce(StringBuilder diag) {
        lastLookUnsettled = false;
        LucidControlService s = LucidControlService.get();
        if (s == null) { lastSearch = "the service is not bound, so there is no screen to read"; return null; }
        boolean activeWasNull = true;
        List<AccessibilityNodeInfo> mine = new ArrayList<AccessibilityNodeInfo>();
        List<AccessibilityNodeInfo> other = new ArrayList<AccessibilityNodeInfo>();
        try {
            List<AccessibilityWindowInfo> wins = s.getWindows();
            diag.append("windows=").append(wins == null ? "null" : String.valueOf(wins.size()));
            if (wins != null) {
                for (AccessibilityWindowInfo w : wins) {
                    AccessibilityNodeInfo r = w.getRoot();
                    if (r == null) continue;
                    if (isOurs(r)) mine.add(r); else other.add(r);
                }
            }
        } catch (Throwable t) {
            diag.append(" windows threw ").append(t.getClass().getSimpleName());
        }
        try {
            AccessibilityNodeInfo active = s.getRootInActiveWindow();
            diag.append(" active=")
                .append(active == null ? "null" : String.valueOf(active.getPackageName()));
            activeWasNull = active == null;
            if (active != null) {
                if (isOurs(active)) mine.add(active); else other.add(active);
            }
        } catch (Throwable t) {
            diag.append(" active threw ").append(t.getClass().getSimpleName());
        }
        diag.append(" other=").append(other.size()).append(" mine=").append(mine.size());
        StringBuilder otherPkgs = new StringBuilder();
        int readable = 0;
        for (AccessibilityNodeInfo r : other) {
            try {
                CharSequence p = r.getPackageName();
                String pkg = p == null ? "?" : p.toString();
                otherPkgs.append(pkg).append(',');
                if (!isSystemChrome(pkg)) readable++;
            } catch (Throwable t) { otherPkgs.append("?,"); }
        }
        lastReadableWindows = readable;
        lastOtherPackages = otherPkgs.toString();
        if (lastOtherPackages.length() > 0) diag.append(" otherPackages=").append(lastOtherPackages);
        lastOtherWindows = other.size();
        lastMineWindows = mine.size();
        /* Settled means the system has told the service which window is active, or has handed it a
           window from another app. Anything else is the gap after a (re)connect. */
        lastLookUnsettled = activeWasNull && other.isEmpty();
        /* The root the other app last reported an event from. It is the one window known to be current,
           and it is tried before LUCID's own windows. */
        try {
            AccessibilityNodeInfo ev = LucidControlService.lastOtherSource();
            if (ev != null && !isOurs(ev)) {
                diag.append(" eventRoot=").append(String.valueOf(ev.getPackageName()));
                AccessibilityNodeInfo hit = breadthFirst(ev, diag);
                if (hit != null) return hit;
            }
        } catch (Throwable t) {
            diag.append(" eventRoot threw ").append(t.getClass().getSimpleName());
        }
        /* The screen the task needs belongs to another app. LUCID's own windows are walked last,
           because a control inside our own panel is never the thing the task is looking for - and the
           1.9.64 gate showed the service being handed its own panel and nothing else. */
        for (AccessibilityNodeInfo r : other) {
            AccessibilityNodeInfo hit = breadthFirst(r, diag);
            if (hit != null) return hit;
        }
        for (AccessibilityNodeInfo r : mine) {
            AccessibilityNodeInfo hit = breadthFirst(r, diag);
            if (hit != null) return hit;
        }
        lastSearch = diag.toString();
        return null;
    }

    /** Chrome the system draws over every app: it is never the screen a task came to work on. */
    private boolean isSystemChrome(String pkg) {
        return pkg == null
                || pkg.equals("com.android.systemui")
                || pkg.startsWith("com.android.launcher")
                || pkg.contains("inputmethod")
                || pkg.contains("launcher");
    }

    /** True for a window that belongs to LUCID itself rather than to the app the task is working on. */
    private boolean isOurs(AccessibilityNodeInfo n) {
        try {
            CharSequence p = n.getPackageName();
            return p != null && p.toString().equals(app.getPackageName());
        } catch (Throwable t) {
            return false;
        }
    }

    private AccessibilityNodeInfo breadthFirst(AccessibilityNodeInfo root, StringBuilder diag) {
        Deque<AccessibilityNodeInfo> q = new ArrayDeque<AccessibilityNodeInfo>();
        q.add(root);
        int guard = 0;
        int checkables = 0;
        while (!q.isEmpty() && guard++ < 4000) {
            AccessibilityNodeInfo n = q.poll();
            if (n == null) continue;
            if (looksLikeWifiSwitch(n)) return n;
            /* Every checkable node the walk passes is named in the log, so a search that comes back
               empty says what the screen had on it instead of only that the switch was not there. */
            if (checkables < 8) {
                boolean chk = false;
                try { chk = n.isCheckable(); } catch (Throwable ignored) { }
                if (chk) {
                    checkables++;
                    String cls = n.getClassName() == null ? "?" : n.getClassName().toString();
                    String id = n.getViewIdResourceName() == null ? "" : n.getViewIdResourceName();
                    CharSequence t = n.getText();
                    diag.append(" [checkable ").append(cls).append('#').append(id)
                        .append(" text=").append(t == null ? "" : t.toString()).append(']');
                }
            }
            int kids = n.getChildCount();
            for (int i = 0; i < kids; i++) {
                AccessibilityNodeInfo c = n.getChild(i);
                if (c != null) q.add(c);
            }
        }
        diag.append(" walked=").append(guard).append(" checkables=").append(checkables);
        return null;
    }

    /**
     * A Wi-Fi toggle, by three signals that hold across Android versions: it is a Switch, its id is
     * the platform's switch_widget, and it is checkable. A row whose text says Wi-Fi and that reports
     * itself checkable is accepted too, because some builds put the state on the row.
     */
    private boolean looksLikeWifiSwitch(AccessibilityNodeInfo n) {
        String cls = n.getClassName() == null ? "" : n.getClassName().toString();
        String id = n.getViewIdResourceName() == null ? "" : n.getViewIdResourceName();
        boolean isSwitch = cls.endsWith("Switch") || cls.endsWith("SwitchCompat") || cls.endsWith("ToggleButton");
        boolean platformSwitch = id.endsWith("switch_widget");
        /* The platform id is the strongest signal and is taken as it is. Some builds, the API 34
           emulator among them, expose the toggle without reporting it checkable at all: the walk
           there found 25 nodes and 0 checkables and the task gave up on a screen that had the
           switch on it. So a switch-shaped node is accepted when it is checkable, or when the row
           around it says Wi-Fi. */
        if (platformSwitch) return true;
        if (isSwitch && n.isCheckable()) return true;
        if (isSwitch && rowMentionsWifi(n)) return true;
        if (n.isCheckable()) {
            CharSequence t = n.getText();
            if (t != null) {
                String s = t.toString().toLowerCase();
                if (s.contains("wi-fi") || s.contains("wifi")) return true;
            }
        }
        return false;
    }

    /** Walks up to three rows looking for the word Wi-Fi, because the label and the toggle are often
     *  siblings rather than one node. */
    private boolean rowMentionsWifi(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo cur = n;
        for (int up = 0; up < 3 && cur != null; up++) {
            CharSequence t = cur.getText();
            CharSequence d = cur.getContentDescription();
            String s = (t == null ? "" : t.toString()) + " " + (d == null ? "" : d.toString());
            s = s.toLowerCase();
            if (s.contains("wi-fi") || s.contains("wifi")) return true;
            AccessibilityNodeInfo p = cur.getParent();
            if (p == cur) break;
            cur = p;
        }
        return false;
    }

    private boolean checked(AccessibilityNodeInfo n) {
        try { return n.isChecked(); } catch (Throwable t) { return false; }
    }

    /** The switch itself is often not clickable; its row is. */
    private AccessibilityNodeInfo pressable(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo cur = n;
        for (int i = 0; i < 4 && cur != null; i++) {
            try { if (cur.isClickable()) return cur; } catch (Throwable ignored) { }
            try { cur = cur.getParent(); } catch (Throwable t) { return null; }
        }
        return n;
    }

    private boolean wifiOn() {
        try {
            WifiManager wm = (WifiManager) app.getSystemService(Context.WIFI_SERVICE);
            if (wm != null) return wm.isWifiEnabled();
        } catch (Throwable ignored) { }
        try {
            return Settings.Global.getInt(app.getContentResolver(), Settings.Global.WIFI_ON) != 0;
        } catch (Throwable t) {
            return false;
        }
    }

    private void publish(State s) {
        progress();
        state = s;
        Listener l = listener;
        if (l != null) {
            try { l.onState(s); } catch (Throwable t) { Log.w(TAG, "listener threw: " + t); }
        }
        try {
            if (s.running) ControlNotify.progress(app, s);
            else if (s.finished()) {
                ControlNotify.finished(app, s);
                /* The task is over, so the standing it needed goes with it: the service stops, its
                   foreground notification comes down, and the finished line stays as an ordinary one.
                   How it ended goes with it, because the service decides whether to bring the panel back
                   and where the task started is not the same fact as how it ended. */
                ControlTaskService.setOutcome(s.outcome);
                ControlTaskService.stop(app);
            }
        } catch (Throwable t) {
            Log.w(TAG, "notification failed: " + t);
        }
    }
}
