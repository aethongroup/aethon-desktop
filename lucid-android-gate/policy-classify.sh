# classify_policy <windows-dump-file> <package>
# Prints exactly one of: yes | no | unreadable
#   yes        the package's APPLICATION_OVERLAY window carries mPolicyVisibility=false
#   no         it carries mPolicyVisibility=true
#   unreadable the dump is missing or empty, has no overlay window of the package, or the window has neither
#              token. This is NOT a policy-hidden pass and NOT a failure of the app: the probe could not look.
classify_policy() {
  local f="$1" pkg="$2" blk
  if [ ! -s "$f" ]; then echo unreadable; return; fi
  blk=$(awk -v pkg="$pkg" 'BEGIN{RS="Window #"} $0 ~ pkg && /APPLICATION_OVERLAY/ {print "Window #" $0; exit}' "$f")
  if [ -z "$blk" ]; then echo unreadable; return; fi
  if printf '%s' "$blk" | grep -aq 'mPolicyVisibility=false'; then echo yes
  elif printf '%s' "$blk" | grep -aq 'mPolicyVisibility=true'; then echo no
  else echo unreadable; fi
}
