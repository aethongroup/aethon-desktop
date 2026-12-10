# classify_policy <windows-dump-file> <package>
# Prints exactly one of: yes | no | unreadable
#   yes        the package's APPLICATION_OVERLAY window carries mPolicyVisibility=false
#   no         it carries mPolicyVisibility=true
#   unreadable the dump is missing or empty, has no overlay window of the package, or the window has neither
#              token. This is NOT a policy-hidden pass and NOT a failure of the app: the probe could not look.
classify_policy() {
  local f="$1" pkg="$2" blk
  if [ ! -s "$f" ]; then echo unreadable; return; fi
  # The owner is matched as a literal package token in the window header ("Window{hash u0 PKG}" or
  # "Window{hash u0 PKG/Activity}"), bounded by a space or slash before and a slash, brace or space after.
  # A regex or substring match accepted a foreign overlay named devXlucidXisland as ours.
  blk=$(awk -v pkg="$pkg" 'BEGIN{RS="Window #"}
    { n=split($0, L, "\n"); h=L[1]; i=index(h, pkg); ok=0
      while (i>0) { b=(i==1)?" ":substr(h,i-1,1); a=substr(h,i+length(pkg),1)
        if ((b==" "||b=="/") && (a==""||a=="/"||a=="}"||a==" "||a==":")) {ok=1;break}
        j=index(substr(h,i+1),pkg); i=(j>0)?i+j:0 }
      if (ok && $0 ~ /APPLICATION_OVERLAY/) {print "Window #" $0; exit} }' "$f")
  if [ -z "$blk" ]; then echo unreadable; return; fi
  if printf '%s' "$blk" | grep -aq 'mPolicyVisibility=false'; then echo yes
  elif printf '%s' "$blk" | grep -aq 'mPolicyVisibility=true'; then echo no
  else echo unreadable; fi
}
