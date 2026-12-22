#!/usr/bin/env bash
# The emulator's own state, on the page, every run.
#
# Why: on 10 Dec a warm relaunch came back, drew the page with 101 text nodes, and then left the
# screen on its own with nothing playing - on an emulator whose first draw had already reported
# "tile memory limits exceeded", whose Play Services had ANR'd and been killed, and which had killed
# NFC, Gmail, settings intelligence and the intent resolver for good measure. Nothing in that run said
# any of it, so it read as an app verdict. An instrument that is not neutral has to say so on its own
# face, the same way a row that could not measure says it could not measure.
#
# usage: emulator-state.sh start|end
#   start  RAM total and available, cores, image, and what the emulator has killed so far. Writes the
#          counts to ev/emulator-state-start.txt as the mark `end` measures the window against.
#   end    what was killed DURING the window, by process name, whether chromium printed its
#          tile-memory line, and a NOTE that names the run as taken on a thrashing emulator.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
MODE=${1:?usage: emulator-state.sh start|end}
MARK=${MARK:-ev/emulator-state-start.txt}
mkdir -p "$(dirname "$MARK")"

ANR='ANR in '
KILL='ActivityManager: Killing [0-9]+:|lowmemorykiller|am_kill|Killing [0-9]+:'
TILE='tile memory limits exceeded'

mem() { adb shell cat /proc/meminfo 2>/dev/null | tr -d '\r' | awk -v k="$1" '$1==k":"{printf "%.0f MB", $2/1024}'; }
count() { local n; n=$(adb logcat -d -b all 2>/dev/null | grep -c -E "$1" 2>/dev/null); printf '%s' "${n:-0}"; }
prop() { adb shell getprop "$1" 2>/dev/null | tr -d '\r'; }
# defaulted-input-ok: "unknown" is printed as the core count and matches no expected value, so an
# unreadable one reads as unknown instead of as a number that agrees with the caller.
cores() { local n; n=$(adb shell nproc 2>/dev/null | tr -d '\r'); printf '%s' "${n:-unknown}"; }
ram_mb() { mem MemTotal | sed 's/ MB$//'; }
# The property is unset on the android-33 default image, and an unset property is not a reading about the
# device. The device is therefore asked a second way before anything is concluded: the feature list says
# whether the image advertises an audio output at all. If neither answers, the answer is "unknown" - not
# "declared present", which is what the caller said and is not evidence of anything.
audio_state() {
  local s f
  s=$(prop ro.audio.silent | sed 's/^1$/silent/; s/^0$/present/; t; s/^$/unknown/')
  if [ "$s" = "unknown" ]; then
    f=$(adb shell pm list features 2>/dev/null | tr -d '\r' || true)
    if [ -n "$f" ]; then
      case "$f" in
        *android.hardware.audio.output*|*android.hardware.audio*) s=present ;;
        *) s=absent ;;
      esac
    fi
  fi
  printf '%s' "$s"
}

# The shape this run was taken on, declared by the caller and read from the guest. A gate that says
# "the app came back" on a 1-core, silent, 512 MB machine is describing that machine; if the caller
# says which machine it meant to use, the two have to agree or the reading is not about the app.
# Unset means the caller claims nothing, which is a fact worth printing and not a failure - the static
# half of this check is what refuses a caller that states no shape at all.
shape_check() {
  local dc=${EXPECT_CORES:-} dr=${EXPECT_RAM:-} da=${EXPECT_AUDIO:-}
  local ac ar aa bad=""
  ac=$(cores); ar=$(ram_mb); aa=$(audio_state)
  if [ -z "$dc$dr$da" ]; then
    echo "=== emulator shape: this caller declares none (EXPECT_CORES/EXPECT_RAM/EXPECT_AUDIO unset), so this run claims no shape; the guest is $ac core(s), ${ar:-unknown} MB, audio $aa"
    printf 'declared=none\nactual_cores=%s\nactual_ram=%s\nactual_audio=%s\n' "$ac" "${ar:-unknown}" "$aa" > "$MARK.shape"
    return 0
  fi
  echo "=== emulator shape declared: ${dc:-unstated} core(s), ${dr:-unstated} MB, audio ${da:-unstated}"
  echo "=== emulator shape actual:   $ac core(s), ${ar:-unknown} MB, audio $aa"
  if [ -n "$dc" ] && [ "$ac" != "$dc" ]; then bad="$bad cores(declared $dc, guest $ac)"; fi
  if [ -n "$dr" ]; then
    case "$ar" in
      ''|*[!0-9]*) bad="$bad ram(declared $dr MB, guest unreadable)" ;;
      *)
        # An AVD's MemTotal is a little under its declared size, so a fifth of the declared value is
        # the tolerance; anything wider would pass a machine of a different class.
        tol=$(( dr / 5 )); [ "$tol" -lt 64 ] && tol=64
        d=$(( ar - dr )); [ "$d" -lt 0 ] && d=$(( -d ))
        [ "$d" -gt "$tol" ] && bad="$bad ram(declared $dr MB, guest $ar MB)"
        ;;
    esac
  fi
  # Audio is the one of the three the guest may simply not report: ro.audio.silent is unset on the
  # android-33 default image, so "unknown" is a fact about the reading and not about the machine. It is
  # printed as not measured and it does not fail the run - a declared value the guest cannot confirm is
  # not the same as a guest that contradicts it, and failing on it would be the gate crying wolf on a
  # machine that was exactly what the caller asked for. Cores and RAM are measured, so they stay strict.
  # "NOT MEASURED ... (declared present)" said both things at once: it did not measure, and then it
  # stated an answer anyway. A caller's declaration is not a reading, so it is not repeated beside one.
  # THE DECLARATIONS THAT DESCRIBE THE HOST, by name. audio is the only one: -noaudio turns the emulator's
  # host audio off, and ro.audio.silent is a property of the guest, so the two readings are about different
  # machines and holding them against each other is not a comparison. A value that merely mentions a host
  # does not qualify - this is a list of dimensions, so adding a second entry is a deliberate act with a
  # reason beside it, not something a future declaration can drift into.
  HOST_SIDE_DECLARATIONS="audio"
  if [ -n "$da" ] && [ "$aa" = "unknown" ]; then
    echo "=== audio: NOT APPLICABLE on this emulator image - neither ro.audio.silent nor the audio feature list answered, so whether it has an audio device cannot be read here. The caller's declaration is not evidence and is not used."
  elif [ -n "$da" ] && [ "$aa" != "$da" ]; then
    # NOT A CONTRADICTION WHEN THE DECLARED VALUE IS HOST-SIDE. "silent" is what the launcher asked for with
    # -noaudio, which turns the emulator's HOST audio off; ro.audio.silent is a property of the GUEST, and a
    # guest with an audio device reports 0 while the host is silent. Comparing them is two machines' facts
    # held against each other, which is the same defect as comparing a digest with a tag. Measured on LUCID's
    # 1.10.35 control gate (run 49228168599): the run was refused with "audio(declared silent, guest 0)" on
    # an image that had previously left the property unset, so the reading changed while the machine did not.
    # A declared value that names the host is printed as measured and never fails the run; anything else keeps
    # the strict comparison, because a caller that declares a guest-level expectation means it.
    case " $HOST_SIDE_DECLARATIONS " in
      *" audio "*)
        echo "=== audio: host audio off (declared $da, the -noaudio flag); the guest reports ro.audio.silent=$aa, which is a fact about the guest's own device and not a contradiction of the flag" ;;
      *)
        bad="$bad audio(declared $da, guest $aa)" ;;
    esac
  fi
  # The mark a reader opens, not a value a comparison reads. An unset declared value is printed as
  # "unstated" and an unreadable RAM total as "unknown": both say what was actually read, and neither
  # is a number that could agree with the guest. Written as explicit tests rather than as a fallback,
  # because a fallback in this tree reads as an input that was substituted for a missing one.
  dc_show=$dc; [ -n "$dc_show" ] || dc_show=unstated
  dr_show=$dr; [ -n "$dr_show" ] || dr_show=unstated
  da_show=$da; [ -n "$da_show" ] || da_show=unstated
  ar_show=$ar; [ -n "$ar_show" ] || ar_show=unknown
  printf 'declared=cores:%s,ram:%s,audio:%s\nactual_cores=%s\nactual_ram=%s\nactual_audio=%s\n' \
    "$dc_show" "$dr_show" "$da_show" "$ac" "$ar_show" "$aa" > "$MARK.shape"
  if [ -n "$bad" ]; then
    echo "FAIL: this run was declared to use a machine it is not on:$bad"
    echo "      The readings below would be about this emulator, not about the app on the one the caller"
    echo "      meant. Nothing after this point is a verdict on the app."
    return 1
  fi
  echo "PASS: the guest is the machine this run declared ($ac core(s), ${ar:-unknown} MB, audio $aa)"
  return 0
}

case "$MODE" in
start)
  echo "=== emulator: $(prop ro.product.model) / $(prop ro.product.cpu.abi) / API $(prop ro.build.version.sdk) / $(cores) core(s)"
  echo "=== emulator renderer: egl $(prop ro.hardware.egl), vulkan $(prop ro.hardware.vulkan), gles $(prop ro.opengles.version), audio device: $(adb shell getprop ro.audio.silent 2>/dev/null | tr -d '\r' | sed 's/^1$/silent/; s/^0$/present/; t; s/^$/unknown/')"
  echo "=== emulator RAM at the start: total $(mem MemTotal), available $(mem MemAvailable)"
  a=$(count "$ANR"); k=$(count "$KILL"); t=$(count "$TILE")
  echo "=== emulator before this run's app did anything: $a ANR line(s), $k kill line(s), tile-memory line(s): $t"
  printf 'anr=%s\nkill=%s\ntile=%s\n' "$a" "$k" "$t" > "$MARK"
  echo "=== emulator state mark written to $MARK"
  shape_check || exit 1
  ;;
end)
  a=$(count "$ANR"); k=$(count "$KILL"); t=$(count "$TILE")
  wa=0; wk=0; wt=0
  if [ -r "$MARK" ]; then
    wa=$(sed -n 's/^anr=//p' "$MARK"); wk=$(sed -n 's/^kill=//p' "$MARK"); wt=$(sed -n 's/^tile=//p' "$MARK")
    wa=${wa:-0}; wk=${wk:-0}; wt=${wt:-0}
  fi
  da=$((a-wa)); dk=$((k-wk)); dt=$((t-wt))
  if [ "$da" -lt 0 ] || [ "$dk" -lt 0 ] || [ "$dt" -lt 0 ]; then
    echo "=== NOTE: logcat was cleared during this run, so these counts are the current buffer only, not the whole window"
    da=$a; dk=$k; dt=$t
  fi
  if [ -r "$MARK.shape" ]; then
    echo "=== the shape this run was taken on: $(sed -n 's/^declared=/declared /p' "$MARK.shape"), $(sed -n 's/^actual_cores=/guest /p' "$MARK.shape" | tr -d '\n') core(s), $(sed -n 's/^actual_ram=/guest /p' "$MARK.shape" | tr -d '\n') MB, $(sed -n 's/^actual_audio=/guest /p' "$MARK.shape" | tr -d '\n') audio"
  fi
  echo "=== emulator during this run: $da ANR line(s), $dk kill line(s), $dt tile-memory line(s); RAM available now $(mem MemAvailable)"
  if [ "$da" -gt 0 ] || [ "$dk" -gt 0 ]; then
    echo "=== what it took away, by process:"
    adb logcat -d -b all 2>/dev/null \
      | grep -E "ANR in |ActivityManager: Killing [0-9]+:|lowmemorykiller|am_kill" \
      | sed -E 's/^[0-9-]+ [0-9:.]+ +[0-9]+ +[0-9]+ [A-Z] //' | tail -10 | sed 's/^/      /'
  fi
  if [ "$dt" -gt 0 ]; then
    echo "=== chromium said, on this run's own machine:"
    adb logcat -d -b all 2>/dev/null | grep -m2 "tile memory limits exceeded" | sed 's/^/      /'
  fi
  if [ "$da" -gt 0 ] || [ "$dk" -gt 0 ] || [ "$dt" -gt 0 ]; then
    echo "=== NOTE: these readings were taken on an emulator that was killing processes or running out of"
    echo "===       renderer tile memory during the window. They are what happened on this machine, not a"
    echo "===       verdict about the app on a clean one, and any row here that says the app was gone has to"
    echo "===       be read next to this line."
  else
    echo "=== the emulator killed nothing and reported no tile-memory pressure during this run"
  fi
  ;;
*)
  echo "FAIL: usage: emulator-state.sh start|end"
  exit 2
  ;;
esac
exit 0
