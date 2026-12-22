#!/bin/bash
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of adb without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v adb >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no adb on this machine, so nothing was proved here"; exit 3; }
adb(){ printf '%s\n' "$FAKE_LOGCAT"; }
run(){
  PSIZE="390x844"; PORTRAIT_BAD=""; PORTRAIT_WHY=""
  if [ -n "$PT" ]; then
    TOPWANT=$ST; if [ "$CT" -gt "$TOPWANT" ]; then TOPWANT=$CT; fi
    BOTWANT=$NB; if [ "$GS" -gt "$BOTWANT" ]; then BOTWANT=$GS; fi
    if [ "$TOPWANT" -le 0 ]; then
      # NOT APPLICABLE, not could-not-run: the requirement is that nothing is drawn under the bars, and
      # an app that hides both bars itself has nothing to draw under. The evidence is printed so a reader
      # can see the row was considered rather than dropped. What the requirement keeps is the reachability
      # row below, which still runs.
      echo "  NOT APPLICABLE: at $PSIZE there is no status bar to reserve (statusTop=$ST cutoutTop=$CT) because the app hides it itself - its own line reads status=false nav=false and MainActivity.goFullScreen() hides both with BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE, the owner's decision of 12 December that ORION runs immersive. Nothing can be drawn under a bar that is not shown; the reachability row below still runs"
    elif [ "$PT" -ge "$TOPWANT" ]; then
      echo "  PASS: the status bar area is reserved at $PSIZE: the platform reported ${TOPWANT} px at the top and the wrapper padded ${PT} px"
    else
      echo "  FAIL: at $PSIZE the platform reported ${TOPWANT} px of status bar or cutout at the top and the wrapper padded only ${PT} px, so the page is drawn under it"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE reserved ${PT} px at the top against ${TOPWANT} px reported"
    fi
    if [ "$BOTWANT" -le 0 ]; then
      echo "  NOT APPLICABLE: at $PSIZE there is no navigation or gesture bar to reserve (navBottom=$NB gesture=$GS) because the app hides both itself, the same immersive decision as the top. Nothing is clipped by a bar that is not shown; the swipe row below still proves the bars stay reachable"
    elif [ "$PB" -ge "$BOTWANT" ]; then
      echo "  PASS: the navigation bar area is reserved at $PSIZE: the platform reported ${BOTWANT} px at the bottom and the wrapper padded ${PB} px"
    else
      echo "  FAIL: at $PSIZE the platform reported ${BOTWANT} px of navigation or gesture bar at the bottom and the wrapper padded only ${PB} px, so the page is clipped by it"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE reserved ${PB} px at the bottom against ${BOTWANT} px reported"
    fi
  fi
  # The other half of the pair: the platform reported bars, so the PAGE must have reserved them. The
  # wrapper's padding is measured above; this reads the page's own [insets] line, which is the only
  # evidence that the CSS reservation happened rather than the wrapper hiding the problem. On the
  # browser and the desktop app there is no wrapper, so this is the row that carries the requirement
  # there - and here it has teeth the moment the app stops being immersive.
  if [ -n "$PT" ] && { [ "$TOPWANT" -gt 0 ] || [ "$BOTWANT" -gt 0 ]; }; then
    PLINE=$(adb logcat -d 2>/dev/null | grep '\[insets\]' | tail -1 || true)
    PPT=$(printf '%s' "$PLINE" | grep -oE 'padTop=[0-9]+' | cut -d= -f2 || true)
    PPB=$(printf '%s' "$PLINE" | grep -oE 'padBottom=[0-9]+' | cut -d= -f2 || true)
    if [ -z "$PLINE" ]; then
      echo "  FAIL: at $PSIZE the platform reported bars (top $TOPWANT, bottom $BOTWANT) and the page printed no [insets] line at all, so nothing proves the page reserved them and it may be drawing under them"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE the page reported no insets while the platform reported bars"
    elif [ -z "$PPT" ] || [ -z "$PPB" ]; then
      echo "  FAIL: at $PSIZE the page's [insets] line does not carry padTop and padBottom, so what the page reserved was not read: $PLINE"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE the page's insets line was unreadable"
    elif [ "$PPT" -lt "$TOPWANT" ] || [ "$PPB" -lt "$BOTWANT" ]; then
      echo "  FAIL: at $PSIZE the page reserved padTop=${PPT} padBottom=${PPB} against the ${TOPWANT} and ${BOTWANT} px the platform reported, so the page is drawing under the bars even though the wrapper is not"
      PORTRAIT_BAD=yes
      PORTRAIT_WHY="$PORTRAIT_WHY; $PSIZE the page reserved ${PPT}/${PPB} against ${TOPWANT}/${BOTWANT} reported"
    else
      echo "  PASS: at $PSIZE the page reserved the bars itself: padTop=${PPT} padBottom=${PPB} against ${TOPWANT} and ${BOTWANT} px reported"
    fi
  fi
  echo "   -> BAD=${PORTRAIT_BAD:-no}"
}
echo "== case 1: immersive (all bars 0)"
PT=0; PB=0; ST=0; CT=0; GS=0; NB=0; TOPWANT=0; BOTWANT=0; FAKE_LOGCAT=""; run
echo "== case 2: bars reported, wrapper and page both reserved"
PT=48; PB=34; ST=47; CT=0; GS=0; NB=34; TOPWANT=47; BOTWANT=34; FAKE_LOGCAT="[insets] padTop=47 padBottom=34 padLeft=0 padRight=0 vh=844 vw=390 dpr=3 host=ok at=boot"; run
echo "== case 3: bars reported, wrapper reserved, page did not"
PT=48; PB=34; ST=47; CT=0; GS=0; NB=34; TOPWANT=47; BOTWANT=34; FAKE_LOGCAT="[insets] padTop=0 padBottom=0 padLeft=0 padRight=0 vh=844 vw=390 dpr=3 host=ok at=boot"; run
echo "== case 4: bars reported, page printed nothing"
PT=48; PB=34; ST=47; CT=0; GS=0; NB=34; TOPWANT=47; BOTWANT=34; FAKE_LOGCAT=""; run
