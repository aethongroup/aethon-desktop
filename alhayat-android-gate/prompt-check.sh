#!/usr/bin/env bash
# The notification prompt, both ways round.
#
# The prompt used to appear while a teacher created their first room. The fix moved it to when
# someone joins. That means the absence at creation is now the thing that can silently regress: a
# build that starts asking again would look exactly like this one if the gate only ever asserted
# "a room was reached". So the gate asserts both - absent while a room is created, present when a
# participant joins - and each direction is proved by planting the opposite state in the self-test.
#
# The state is read from two independent places: the activity in front, and the window list. A
# dialog that is in the window list but not yet in front still counts as present, because a person
# looking at that phone sees it.
prompt_state() { # $1 activity in front, $2 window dump
  case "${1-}" in *permissioncontroller*|*GrantPermissions*) echo present; return 0 ;; esac
  case "${2-}" in *permissioncontroller*|*GrantPermissions*) echo present; return 0 ;; esac
  if [ -z "${1-}" ] && [ -z "${2-}" ]; then echo unknown; return 0; fi
  echo absent
}

verdict_creation() { # $1 activity in front, $2 window dump
  case "$(prompt_state "${1-}" "${2-}")" in
    absent)  echo "PASS: no permission dialog is present while a teacher creates and enters a room" ;;
    present) echo "FAIL: the app asks for a permission while a teacher creates a room - that prompt belongs at the join, not at the creation" ;;
    *)       echo "COULD-NOT-RUN: neither the activity in front nor the window list could be read, so whether a dialog is present is not established" ;;
  esac
}

verdict_join() { # $1 activity in front, $2 window dump
  case "$(prompt_state "${1-}" "${2-}")" in
    present) echo "PASS: the permission dialog appears when a participant joins, which is where it belongs" ;;
    absent)  echo "FAIL: no permission dialog when a participant joins, so the prompt that was moved to the join is not there" ;;
    *)       echo "COULD-NOT-RUN: neither the activity in front nor the window list could be read, so whether a dialog is present is not established" ;;
  esac
}
