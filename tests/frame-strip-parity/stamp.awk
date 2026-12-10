# Fields: frame, boot time before and after capture, optional actual focus line.
NF >= 3 && $1 ~ /^[0-9]+$/ && $2 ~ /^[0-9]+([.][0-9]+)?$/ && $3 ~ /^[0-9]+([.][0-9]+)?$/ && $3 >= $2 {
    rest = $0
    sub(/^[[:space:]]*[^[:space:]]+[[:space:]]+[^[:space:]]+[[:space:]]+[^[:space:]]+[[:space:]]*/, "", rest)
    printf "%d %d %d%s%s\n", $1, ($2-u0)*1000, ($3-u0)*1000, (rest == "" ? "" : " "), rest
    rows++
    next
}
{ invalid++ }
END { if (!rows || invalid) exit 3 }
