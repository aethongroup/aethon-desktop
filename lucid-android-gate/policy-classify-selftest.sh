#!/bin/bash
# Proof that an unreadable probe reports unreadable, never a policy-hidden pass. Planted faults included.
. "$(dirname "$0")/policy-classify.sh"
T=$(mktemp -d); bad=0
chk() { got=$(classify_policy "$1" dev.lucid.island); [ "$got" = "$2" ] && echo "ok   $3: $got" || { echo "BAD  $3: got $got want $2"; bad=1; }; }
w() { printf 'Window #1 Window{a u0 dev.lucid.island}:\n  mAttrs={ty=APPLICATION_OVERLAY}\n  %s\n' "$1"; }
w 'mPolicyVisibility=false mForceHideNonSystemOverlayWindow=true' > $T/yes
w 'mPolicyVisibility=true isOnScreen=true' > $T/no
w 'mViewVisibility=0x0' > $T/notoken
printf 'Window #1 Window{a u0 dev.lucid.island}:\n  mAttrs={ty=BASE_APPLICATION}\n  mPolicyVisibility=false\n' > $T/activity-only
: > $T/empty
printf 'Window #1 Window{a u0 devXlucidXisland}:\n  mAttrs={ty=APPLICATION_OVERLAY}\n  mPolicyVisibility=false\n' > $T/lookalike
printf 'Window #1 Window{a u0 dev.lucid.island.other}:\n  mAttrs={ty=APPLICATION_OVERLAY}\n  mPolicyVisibility=false\n' > $T/prefix
printf 'Window #1 Window{a u0 other.dev.lucid.island}:\n  mAttrs={ty=APPLICATION_OVERLAY}\n  mPolicyVisibility=false\n' > $T/suffix
chk $T/lookalike unreadable "planted foreign overlay devXlucidXisland (regex dots matched it)"
chk $T/prefix unreadable "foreign package that extends ours (dev.lucid.island.other)"
chk $T/suffix unreadable "foreign package that ends with ours (other.dev.lucid.island)"
chk $T/yes yes "overlay hidden by policy"
chk $T/no no "overlay not hidden"
chk $T/notoken unreadable "overlay window with no policy token"
chk $T/activity-only unreadable "policy=false on a non-overlay window (planted: old code could read this as yes)"
chk $T/empty unreadable "empty dump (adb returned nothing)"
chk $T/missing unreadable "no dump file"
exit $bad
