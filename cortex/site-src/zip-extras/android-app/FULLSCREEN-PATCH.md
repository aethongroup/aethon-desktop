# Android patch: immersive fullscreen (both bars hidden)

Status: NOT compiled and NOT tested - no Android toolchain here. The wrapper agent compiles and tests
it on a device. Line numbers are java/MainActivity.java as it stands in this repo.

## What is there today

`applyImmersive()` (lines 629-650) is called on launch (891) and on window focus (654). On API 30+ it
hides only `WindowInsets.Type.statusBars()` and sets behaviour 2 (transient bars by swipe). Below 30 it
uses `setSystemUiVisibility(4356)` = IMMERSIVE_STICKY | LAYOUT_STABLE | FULLSCREEN, which also hides
only the status bar. So the navigation bar is still there in every app, which is the complaint.

## 1. Replace applyImmersive()

```java
void applyImmersive() {
    if (this.web == null) return;
    if (Build.VERSION.SDK_INT >= 30) {
        WindowInsetsController c = getWindow().getInsetsController();
        if (c == null) return;
        if (!this.immersive) {
            c.show(WindowInsets.Type.systemBars());     // both bars back, not just the status bar
            return;
        }
        c.hide(WindowInsets.Type.systemBars());         // status + navigation
        c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        return;
    }
    // 5894 = HIDE_NAVIGATION(2) | FULLSCREEN(4) | LAYOUT_STABLE(256) | LAYOUT_HIDE_NAVIGATION(512)
    //        | LAYOUT_FULLSCREEN(1024) | IMMERSIVE_STICKY(4096). The old 4356 left the nav bar up.
    getWindow().getDecorView().setSystemUiVisibility(this.immersive ? 5894 : 0);
}
```

## 2. Let content use the cutout area - in onCreate, before setContentView

```java
if (Build.VERSION.SDK_INT >= 28) {
    WindowManager.LayoutParams lp = getWindow().getAttributes();
    lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    getWindow().setAttributes(lp);
}
```

## 3. Keep the web layer's toggle working

The bridge already exposes setImmersive(boolean) (line 380-386), which sets the field and calls
applyImmersive(). With the change above that toggle now controls both bars, and `immersive = true`
stays the default, so the app opens fullscreen and returns to fullscreen on focus.

## What the web layer already does

Hiding the bars hands the safe-area insets to the page, and the page already consumes all four.
public/app.css defines --sat/--sab/--sal/--sar from the env() insets (lines 1217-1220) and applies
them to #topbar, #screen and .window.sheet (1222-1229, 968-981), plus the dock and the legal footer.
So the cutout, the rounded corners and the gesture area keep their padding without a web change; this
patch only stops the bars from taking a strip.

What cannot be settled here is the keyboard: with both bars hidden, the composer has to lift above the
keyboard at 360 wide. That is a device check for whoever builds - open Messages, type, and confirm the
composer sits above the keyboard and the send button is tappable.

## What must not break, and how it is checked

- Cutout, rounded corners, gesture area: the page keeps padding from the insets; the change above only
  stops the bars from taking a strip, it does not remove the insets.
- Controls that used to sit under the nav bar (send button, bottom dock, save bar): they must stay
  clear of the gesture area. On the device: open Messages, type, open the keyboard, confirm the send
  button is visible and tappable, and confirm the dock is not under the gesture line.
- Bars come back by a swipe from the edge: behaviour 2 is transient-by-swipe, which is what Android
  expects; nothing auto-hides on a tap.
