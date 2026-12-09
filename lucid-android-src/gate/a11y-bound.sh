#!/usr/bin/env bash
# Is LUCID's accessibility service bound right now, read out of `dumpsys accessibility`?
#
# One file because two gates need the same fact and the two copies disagreed. On 9 December
# panel-midtask-gate.sh accepted only the package name, the image printed the service by its label
# ("Service[label=LUCID phone control, feedbackType[FEEDBACK_GENERIC], ...]"), and the gate printed its
# own success as a failure:
#
#   the system did not bind the service (bound services: Service[label=LUCID phone control, ...])
#
# The pair run then had to exit 3 with the panel never measured. A check that cannot recognise the thing
# it is looking for reads zero, and a zero is indistinguishable from a fault. So the reader is shared and
# it is tested against both spellings, and against a dump where the service is enabled but NOT bound.
#
# A line in enabled_accessibility_services is not a bound service: the system unbinds on force-stop, on a
# crash and on the user's own toggle, and leaves the setting naming the service while it does it. So this
# reads the "Bound services:{...}" section only. Nothing else in the dump counts, including the
# "Enabled services:" line, which names the service whether or not the system has connected to it.
#
# Usage:
#   . lucid-android-src/gate/a11y-bound.sh
#   dump=$(adb shell dumpsys accessibility)
#   a11y_bound_ok "$dump" && echo bound
#   echo "segment: $(a11y_bound_segment "$dump")"

# The contents of Bound services:{...} from a whole dump, brace-matched, so a nested ComponentInfo{...}
# does not cut the segment short. Empty when the section is absent or empty.
a11y_bound_segment() {
  printf '%s' "${1:-}" | tr '\n' ' ' | awk '
    {
      i = index($0, "Bound services:{")
      if (!i) next
      rest = substr($0, i + length("Bound services:{"))
      depth = 1; out = ""
      for (k = 1; k <= length(rest); k++) {
        c = substr(rest, k, 1)
        if (c == "{") { depth++ }
        else if (c == "}") { depth--; if (depth == 0) break }
        out = out c
      }
      print out
      exit
    }'
}

# Both spellings this image has used: the service label, and the package name.
a11y_bound_ok() {
  case "$(a11y_bound_segment "${1:-}")" in
    *"LUCID phone control"*|*"com.aethon.lucid"*) return 0 ;;
  esac
  return 1
}
