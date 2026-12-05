import re, sys, subprocess
out = subprocess.run(['adb','exec-out','uiautomator','dump','/dev/tty'], capture_output=True, text=True).stdout
for m in re.finditer(r'text="([^"]+)"|content-desc="([^"]+)"', out):
    v = (m.group(1) or m.group(2) or '').strip()
    if v:
        print('  ', v[:60])
