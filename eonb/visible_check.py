import re, os, sys

VISIBLE_SKIP = re.compile(r'^AETHON(?:[-_][A-Za-z0-9_.\-]+|[A-Za-z0-9])')

def strip_comments(t):
    t = re.sub(r'/\*.*?\*/', ' ', t, flags=re.S)
    t = re.sub(r'<!--.*?-->', ' ', t, flags=re.S)
    out = []
    for line in t.split('\n'):
        # drop // comments that are not inside a url scheme
        idx = line.find('//')
        while idx != -1:
            if idx > 0 and line[idx-1] == ':':
                idx = line.find('//', idx+2)
                continue
            line = line[:idx]
            break
        out.append(line)
    return '\n'.join(out)

def scan(root):
    hits = []
    for r, d, fs in os.walk(root):
        for f in fs:
            p = os.path.join(r, f)
            try:
                t = open(p, encoding='utf-8', errors='ignore').read()
            except Exception:
                continue
            c = strip_comments(t)
            for m in re.finditer('AETHON', c):
                token = c[m.start():m.start()+40]
                if VISIBLE_SKIP.match(token):
                    continue
                hits.append((os.path.relpath(p, root), token[:60].replace('\n', ' ')))
    return hits

root = sys.argv[1]
hits = scan(root)
print('visible uppercase AETHON occurrences:', len(hits))
for h in hits[:20]:
    print('  ', h)
sys.exit(0 if not hits else 1)
