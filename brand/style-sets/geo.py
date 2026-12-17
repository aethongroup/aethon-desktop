import math
from PIL import Image, ImageDraw, ImageFont

SS = 4          # supersample
U = 96.0        # design grid, same as the site marks

def bez(p0, p1, p2, p3, n=24):
    out = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1 - t
        x = mt**3*p0[0] + 3*mt*mt*t*p1[0] + 3*mt*t*t*p2[0] + t**3*p3[0]
        y = mt**3*p0[1] + 3*mt*mt*t*p1[1] + 3*mt*t*t*p2[1] + t**3*p3[1]
        out.append((x, y))
    return out

def arc(cx, cy, r, a0, a1, n=24, ry=None):
    ry = r if ry is None else ry
    out = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        out.append((cx + r*math.cos(a), cy + ry*math.sin(a)))
    return out

def rounded(points, radius, closed=True):
    """Insert arc points at every vertex so a polygon reads as a drawn shape."""
    n = len(points)
    out = []
    idx = range(n) if closed else range(1, n - 1)
    if not closed:
        out.append(points[0])
    for i in idx:
        p = points[i]
        q = points[(i - 1) % n]
        s = points[(i + 1) % n]
        v1 = (q[0]-p[0], q[1]-p[1]); v2 = (s[0]-p[0], s[1]-p[1])
        l1 = math.hypot(*v1) or 1; l2 = math.hypot(*v2) or 1
        r = min(radius, l1/2, l2/2)
        a = (p[0]+v1[0]/l1*r, p[1]+v1[1]/l1*r)
        b = (p[0]+v2[0]/l2*r, p[1]+v2[1]/l2*r)
        # quadratic-ish corner: sample the two edge points through the corner
        for k in range(9):
            t = k/8
            x = (1-t)**2*a[0] + 2*(1-t)*t*p[0] + t*t*b[0]
            y = (1-t)**2*a[1] + 2*(1-t)*t*p[1] + t*t*b[1]
            out.append((x, y))
    if not closed:
        out.append(points[-1])
    return out

def reg(n, r, rot=-90, cx=48, cy=48):
    return [(cx + r*math.cos(math.radians(rot + 360*i/n)),
             cy + r*math.sin(math.radians(rot + 360*i/n))) for i in range(n)]

def rrect(x0, y0, x1, y1, r):
    return rounded([(x0,y0),(x1,y0),(x1,y1),(x0,y1)], r)

def circle(cx, cy, r, n=72):
    return reg(n, r, 0, cx, cy)

def scale(pts, s, cx=48, cy=48):
    return [(cx + (x-cx)*s, cy + (y-cy)*s) for x, y in pts]

def arrow_right(x0, x1, y, half=6.5, head=13, head_half=15, r=2.5):
    pts = [(x0, y-half), (x1-head, y-half), (x1-head, y-head_half),
           (x1, y), (x1-head, y+head_half), (x1-head, y+half), (x0, y+half)]
    return rounded(pts, r)

def arrow_up(x, y0, y1, half=6.5, head=13, head_half=15, r=2.5):
    pts = [(x-half, y0), (x-half, y1+head), (x-head_half, y1+head),
           (x, y1), (x+head_half, y1+head), (x+half, y1+head), (x+half, y0)]
    return rounded(pts, r)

def slot(x0, y0, x1, y1, r=3.0):
    return rrect(x0, y0, x1, y1, r)

def vessel(lip_l=30, lip_r=66, lip_y=10, dip=44, body_x0=8, body_x1=88,
           waist=44, bottom=88, shoulder=44, mouth=48):
    """STASH's own geometry, parameterised. One closed contour, scooped mouth between two lips."""
    pts = [(body_x0, lip_y), (lip_l, lip_y)]
    pts += bez((lip_l, lip_y), (lip_l, lip_y+22), (mouth-10, dip), (mouth, dip))
    pts += bez((mouth, dip), (mouth+10, dip), (lip_r, lip_y+22), (lip_r, lip_y))
    pts.append((body_x1, lip_y))
    pts.append((body_x1, shoulder))
    pts += bez((body_x1, shoulder), (body_x1, bottom-14), (mouth+22, bottom), (mouth, bottom))
    pts += bez((mouth, bottom), (mouth-22, bottom), (body_x0, bottom-14), (body_x0, shoulder))
    return pts

def render(shape, px=512, colour=(255,255,255,255)):
    S = px * SS
    k = S / U
    im = Image.new('RGBA', (S, S), (0,0,0,0))
    d = ImageDraw.Draw(im)
    outer = shape[0]
    d.polygon([(x*k, y*k) for x, y in outer], fill=colour)
    for hole in shape[1:]:
        d.polygon([(x*k, y*k) for x, y in hole], fill=(0,0,0,0))
    return im.resize((px, px), Image.LANCZOS)

def weight(icon, px=96):
    small = icon.resize((px, px), Image.LANCZOS)
    a = small.split()[3]
    hist = a.histogram()
    total = sum(i*c for i, c in enumerate(hist)) / (px*px)
    return total / 255.0 * 100.0

def sheet(items, path, title, bg=(11,18,32,255), fg=(232,238,247,255), cols=5, tile=252):
    rows = (len(items) + cols - 1) // cols
    head = 62
    W = cols*tile + 32
    H = head + rows*tile + 46
    im = Image.new('RGBA', (W, H), bg)
    d = ImageDraw.Draw(im)
    try:
        fb = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26)
        fs = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 17)
        fn = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
    except Exception:
        fb = fs = fn = ImageFont.load_default()
    d.text((16, 18), title, font=fb, fill=fg)
    for i, (num, icon) in enumerate(items):
        r, c = divmod(i, cols)
        x = 16 + c*tile
        y = head + r*tile
        big = icon.resize((150,150), Image.LANCZOS)
        im.alpha_composite(big, (x + (tile-150)//2 - 8, y + 8))
        small = icon.resize((24,24), Image.LANCZOS)
        im.alpha_composite(small, (x + 24, y + 176))
        d.text((x + 56, y + 174), str(num), font=fn, fill=fg)
    d.text((18, H - 34), 'proposals beside the current mark - nothing changes until you pick a number', font=fs, fill=(150,163,183,255))
    im.convert('RGB').save(path)
    return im


def channel(poly, w, head=None):
    """A route of constant width along a polyline, with an arrowhead at the end."""
    dense = []
    for i in range(len(poly) - 1):
        a, b = poly[i], poly[i + 1]
        n = max(2, int(math.hypot(b[0]-a[0], b[1]-a[1])))
        for k in range(n):
            dense.append((a[0] + (b[0]-a[0])*k/n, a[1] + (b[1]-a[1])*k/n))
    dense.append(poly[-1])
    L, R = [], []
    for i, p in enumerate(dense):
        if i == 0: d = (dense[1][0]-p[0], dense[1][1]-p[1])
        elif i == len(dense)-1: d = (p[0]-dense[i-1][0], p[1]-dense[i-1][1])
        else: d = (dense[i+1][0]-dense[i-1][0], dense[i+1][1]-dense[i-1][1])
        l = math.hypot(*d) or 1
        nx, ny = -d[1]/l, d[0]/l
        L.append((p[0] + nx*w/2, p[1] + ny*w/2))
        R.append((p[0] - nx*w/2, p[1] - ny*w/2))
    if not head:
        return L + list(reversed(R))
    tip_len, tip_half = head
    e = dense[-1]
    d = (e[0]-dense[-2][0], e[1]-dense[-2][1])
    l = math.hypot(*d) or 1
    ux, uy = d[0]/l, d[1]/l
    nx, ny = -uy, ux
    tip = (e[0] + ux*tip_len, e[1] + uy*tip_len)
    wl = (e[0] + nx*tip_half, e[1] + ny*tip_half)
    wr = (e[0] - nx*tip_half, e[1] - ny*tip_half)
    return L + [wl, tip, wr] + list(reversed(R))
