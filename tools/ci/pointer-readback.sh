#!/usr/bin/env bash
# Does the host serve the pointer this release wrote - and if not, is one more dispatch enough?
#
# WHY THIS IS A FILE. It was bash inside alhayat-room-pointer.yml, and the retry in it has three behaviours that
# only a run can show: it asks twice, it dispatches exactly once between the two asks, and it never asks a third
# time. A behaviour proved by waiting for a release to go wrong is not a proof plan, so the decision lives here,
# where a fake host and a stub gh can drive all three in a second.
#
# Measured 2026-12-29 on 1.5.337: the six-minute window ran out because the deploy that would have published the
# pointer was replaced while it waited, and the site was not redeployed for nine minutes. One quiet re-dispatch
# and one more read is the answer to that; a second window failing is the answer to the release.
#
# The window is NOT extended as well. Two answers to one question is how a check stops meaning anything.
#
# env: HOST WANT VC [WINDOW=360] [REPO] [GH=gh] [DEPLOY_WORKFLOW=alhayat-room-web-deploy.yml]
# exit: 0 the host names it (first or second read) · 1 it did not · 3 the window or the dispatch could not run
set -uo pipefail
: "${HOST:?}" "${WANT:?}" "${VC:?}"
WINDOW="${WINDOW:-360}"
GH="${GH:-gh}"
REPO="${REPO:-aethongroup/aethon-desktop}"
DEPLOY_WORKFLOW="${DEPLOY_WORKFLOW:-alhayat-room-web-deploy.yml}"

poll() { # reads for WINDOW seconds; 0 when the host names WANT/VC, 1 when it does not
  node -e '
    const [host, want, vc, win] = process.argv.slice(1);
    (async () => {
      const deadline = Date.now() + Number(win) * 1000;
      let last = "nothing was read";
      while (Date.now() < deadline) {
        try {
          const r = await fetch(host + "/apk.json?cb=" + Date.now(), { cache: "no-store" });
          if (r.ok) {
            const j = await r.json();
            last = `versionName ${j.versionName}, versionCode ${j.versionCode}, size ${j.size}, sha256 ${String(j.sha256).slice(0, 12)}`;
            if (j.versionName === want && String(j.versionCode) === vc) {
              console.log(`PASS: ${host}/apk.json names ${want} / ${vc}, the bytes this release published`);
              process.exit(0);
            }
          } else {
            last = `HTTP ${r.status}`;
          }
        } catch (e) {
          last = e.message;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      console.error(`FAIL: the host still names ${last}, not ${want} / ${vc}`);
      process.exit(1);
    })();
  ' "$HOST" "$WANT" "$VC" "$WINDOW"
}

echo "waiting up to ${WINDOW}s for $HOST/apk.json to name $WANT / $VC"
if poll; then echo "the first read answered: no retry was needed"; exit 0; fi
echo "the first readback window ran out with the host naming an older pointer than this release. Dispatching the deploy once more and reading again. This is the one retry, and it is the whole retry: there is no third attempt."
"$GH" api -X POST "repos/$REPO/actions/workflows/$DEPLOY_WORKFLOW/dispatches" \
  -f ref=main -f "inputs[reason]=pointer: retry for $WANT after the first readback window ran out" >/dev/null \
  || { echo "FAIL: the re-dispatch itself was refused, so the host was never asked a second time"; exit 1; }
if poll; then
  echo "PASS on the SECOND read: the host took $WANT / $VC after the re-dispatch. The first window was covered by this retry, not by a longer window."
  exit 0
fi
echo "FAIL: the host did not take the pointer after a re-dispatch and two readback windows. The release is published and the pointer commit is on main; the document a phone downloads still names an older build."
exit 1
