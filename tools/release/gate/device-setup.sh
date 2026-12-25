#!/usr/bin/env bash
# Everything a device gate needs settled before the app under test is started.
#
# Android puts up its own "Viewing full screen" confirmation the first time an app hides the system
# bars, and that system window holds focus over the top of the screen. A gate that aims a finger at
# the page then hits the cling instead and records a failure that belongs to Android: PRISM's run
# 48054457157 lost the file picker, the More menu and a new-window link to it in the same run, and
# the run before it aimed its first tap at 0 0 for the same reason.
#
# This runs from the shared emulator action, so every product's gate gets it, not one product's.
set -uo pipefail
# A gate that wraps adb (lucid uses adb_t for retries) passes its own command as $1.
ADB="${1:-${ADB:-adb}}"

# And the tools a gate reads a recording with are asserted, not assumed. The shared action installs them
# (require-binaries.sh ffmpeg); this is the same script run without --install, so a gate that reaches a
# video row through some other path stops here saying which tool is missing instead of counting zero
# frames and calling the app broken.
bash "$(dirname "$0")/../../../tools/ci/require-binaries.sh" --no-install ffmpeg \
  || { echo "COULD-NOT-RUN: ffmpeg and ffprobe are not on this runner, so no row that reads a recording was measured. This is a missing tool, not a finding about the app, and it exits 3 so the caller can say so instead of reporting a product failure."; exit 3; }

# The emulator's own state goes on the page before anything is measured on it: RAM, cores, and what
# it has already killed. One call site here reaches every product's gate, because this script runs
# from the shared emulator action.
# A declared shape that the guest does not match is a failure of this setup, not a line to swallow:
# every reading after it would be about a machine the caller did not mean. Unset expectations are not
# a failure here - the action that calls this declares them, and a caller that declares nothing is
# reported as claiming nothing.
bash "$(dirname "$0")/emulator-state.sh" start || { echo "FAIL: the emulator is not the machine this gate declared, so nothing measured on it is a verdict about the app"; exit 1; }

# THE HOME CHOOSER IS A DIALOG OVER THE APP, AND IT EATS TAPS. Measured 2026-12-25 (CORTEX gate run
# 51813845478): the perms phase's own dump held "Select a Home app" with "CORTEX", "Pixel Launcher", "Just once"
# and "Always" on it, sitting over the glass while the gate aimed taps at the app's permission rows. Android
# raises it when more than one package answers the HOME intent, which happens on these images as soon as a gate
# installs a package that declares one. Setting the home activity makes the answer a property of the device
# instead of a dialog, so nothing is left to dismiss: the proof that it is gone is the dump the caller takes
# next, and the fallback for an image that ignores the setting is in the gate's device_ready.
HOME_ACT=$(("$ADB" shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null || true) | tr -d '\r' | tail -1)
# A RESOLVER IS THE DIALOG, NOT AN ANSWER. Measured 2026-12-25 (CORTEX gate run 51818176998): the first phase
# resolved to android/com.android.internal.app.ResolverActivity - the chooser itself - and set-home-activity
# answered "Error: Failed to set default home", so the dialog stayed on the glass and the phase's taps never
# reached the app. The candidates are listed instead and a real launcher is chosen from them.
case "$HOME_ACT" in
  *ResolverActivity*|"")
    CANDIDATES=$(("$ADB" shell cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null || true) | tr -d '\r' | grep -E '^[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+$' | grep -v ResolverActivity || true)
    HOME_ACT=""
    for c in $CANDIDATES; do
      case "$c" in *nexuslauncher*|*Launcher*) HOME_ACT="$c"; break ;; esac
    done
    [ -n "$HOME_ACT" ] || HOME_ACT=$(printf '%s\n' "$CANDIDATES" | head -1)
    echo "device setup: the resolver answered instead of a launcher; chose ${HOME_ACT:-<none>} from $(printf '%s' "$CANDIDATES" | wc -w | tr -d ' ') candidate(s)"
    ;;
esac
case "$HOME_ACT" in
  */*) if "$ADB" shell cmd package set-home-activity "$HOME_ACT" >/tmp/set-home.txt 2>&1; then
         echo "device setup: the home activity is set to $HOME_ACT, so Android has no home app to ask about"
       else
         echo "device setup: the home activity could not be set ($HOME_ACT): $(tr -d '\r' </tmp/set-home.txt | head -1)"
       fi ;;
  *) echo "device setup: no home activity resolved, so the home chooser is left to the gate to dismiss" ;;
esac

"$ADB" shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1
V=$("$ADB" shell settings get secure immersive_mode_confirmations 2>/dev/null | tr -d '\r')
echo "device setup: immersive_mode_confirmations=${V:-<unset>}"
if [ "$V" != "confirmed" ]; then
  echo "FAIL: the immersive-mode confirmation could not be turned off, so any tap near the top of the screen can land in the system cling"
  exit 1
fi
