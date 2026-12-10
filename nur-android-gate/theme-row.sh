#!/usr/bin/env bash
# The theme row, in one place, so the row and its self-test cannot drift apart.
#
# Called with the page's own probe line, the phone's own answer about its night mode, and the
# secure ui_night_mode setting. It reads mqDark, the media query the WebView answers, and holds
# that to the phone.
#
# Why not theme: the page decides its theme from two inputs, the stored choice and
# matchMedia('(prefers-color-scheme: dark)'). theme is a consequence of those two, so comparing
# theme to the page's own system= field, or to mqDark, proves nothing. The page agreeing with the
# page is not the phone agreeing with the page. mqDark is the one field the shell owns: it is what
# the WebView tells the page, and the page cannot see past it.
#
# A stored override is the person's own choice: recorded, never failed. What is failed is a stored
# choice that gets overruled by a live system change.
theme_row() {
  local PAINTED="$1" DEVNIGHT="$2" UISET="${3:-}"
  local DEVTHEME="" MQTHEME="" PTHEME PSYS PMQ PSRC PSTORE EXPECT
  case "$DEVNIGHT" in
    *yes*) DEVTHEME=dark ;;
    *no*) DEVTHEME=light ;;
  esac
  if [ -z "$PAINTED" ]; then
    unmeasured "the page printed no home-painted line, so the media query it sees was not read and the theme row did not run"
    return
  fi
  PTHEME=$(printf '%s' "$PAINTED" | grep -oE ' theme=[a-z]+' | cut -d= -f2)
  PSYS=$(printf '%s' "$PAINTED" | grep -oE ' system=[a-z]+' | cut -d= -f2)
  PMQ=$(printf '%s' "$PAINTED" | grep -oE ' mqDark=[a-z]+' | cut -d= -f2)
  PSRC=$(printf '%s' "$PAINTED" | grep -oE ' source=[a-z]+' | cut -d= -f2)
  PSTORE=$(printf '%s' "$PAINTED" | grep -oE ' stored=[a-z]+' | cut -d= -f2)
  if [ -z "$PMQ" ]; then
    # defaulted-input-ok: PTHEME and PSYS are printed inside the unmeasured reason, which is the message
    # that says the row was not measured - neither is compared
    unmeasured "the page's probe carries no mqDark field (theme=${PTHEME:-nothing} system=${PSYS:-nothing}), so the media query the WebView answers was not read; only a build from nur-web-v165 or later carries it"
    return
  fi
  case "$PMQ" in
    true) MQTHEME=dark ;;
    false) MQTHEME=light ;;
    *)
      unmeasured "the probe reported mqDark=$PMQ, which is neither true nor false, so nothing was compared"
      return
      ;;
  esac
  if [ -z "$DEVTHEME" ]; then
    # defaulted-input-ok: printed inside the unmeasured reason for a night mode that was not read
    unmeasured "the phone said '${DEVNIGHT:-nothing}' about its night mode, so the page's mqDark=$PMQ was not held to it"
    return
  fi
  if [ "$MQTHEME" = "$DEVTHEME" ]; then
    note "PASS: the media query the WebView answers (mqDark=$PMQ) is the theme the phone reports ($DEVNIGHT, ui_night_mode=${UISET:-unset})"
  else
    fail "the WebView tells the page mqDark=$PMQ ($MQTHEME) while the phone reports $DEVNIGHT (ui_night_mode=${UISET:-unset}), so the shell and the phone disagree about the theme, and the page is obeying the query it was given"
  fi
  if [ "$PSRC" = "stored" ] && [ -n "$PSTORE" ] && [ "$PSTORE" != "auto" ]; then
    EXPECT="$PSTORE"
    if [ "$PTHEME" = "$EXPECT" ]; then
      note "RECORDED: stored override in force - the person chose $PSTORE, the phone reports $DEVNIGHT, the page painted ${PTHEME:-nothing}. That is the person's choice and it is not a failure"
    else
      fail "the page reports source=stored with stored=$PSTORE but painted ${PTHEME:-nothing}, so the person's stored choice was overruled by a live system change"
    fi
  elif [ -n "$PTHEME" ] && [ "$PTHEME" != "$MQTHEME" ]; then
    fail "the page painted ${PTHEME} while the query it was given says $MQTHEME (source=${PSRC:-nothing} stored=${PSTORE:-nothing}), so the page does not follow its own inputs"
  fi
  if [ -n "$PSYS" ] && [ -n "$DEVTHEME" ] && [ "$PSYS" != "$DEVTHEME" ]; then
    note "NOTE: the page reads the system as $PSYS while the phone reports $DEVNIGHT; the page's view of the system is not the phone's"
  fi
}
