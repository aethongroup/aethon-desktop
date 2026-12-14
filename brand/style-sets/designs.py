import math, sys
sys.path.insert(0, '/tmp/styles')
from geo import *

def rot(pts, deg, cx=48, cy=48):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return [(cx + (x-cx)*c - (y-cy)*s, cy + (x-cx)*s + (y-cy)*c) for x, y in pts]

def arrow(angle, x0=-30, x1=30, y=0, **kw):
    """Arrow centred on the mark's centre (48,48), pointing along +x before rotation."""
    pts = arrow_right(48 + x0, 48 + x1, 48 + y, **kw)
    return rot(pts, angle)

def both_heads(x0, x1, y, half=6.0, head=12, head_half=14, r=2.5):
    X0, X1, Y = 48 + x0, 48 + x1, 48 + y
    pts = [(X0, Y), (X0+head, Y-head_half), (X0+head, Y-half), (X1-head, Y-half),
           (X1-head, Y-head_half), (X1, Y), (X1-head, Y+head_half), (X1-head, Y+half),
           (X0+head, Y+half), (X0+head, Y+head_half)]
    return rounded(pts, r)

def notch_top(cx, w, y_top, depth, r=4):
    a, b = cx - w/2, cx + w/2
    return rounded([(a, y_top), (a, y_top+depth), (b, y_top+depth), (b, y_top)], r, closed=False)

def build_rect_with_notch(x0, y0, x1, y1, r, notch):
    cx, w, depth = notch
    a, b = cx - w/2, cx + w/2
    mid = notch_top(cx, w, y0, depth)[1:-1]
    pts = [(x0+r, y0), (a, y0)] + mid + [(b, y0), (x1-r, y0),
           (x1, y0+r), (x1, y1-r), (x1-r, y1), (x0+r, y1), (x0, y1-r), (x0, y0+r)]
    return rounded(pts, r)

FERRY = [
 ("flat-top hexagon, arrow through it", [rounded(reg(6, 44, 0), 3), arrow(0, -22, 30)]),
 ("rounded square, arrow through it", [rrect(8, 8, 88, 88, 18), arrow(0, -20, 30)]),
 ("solid disc, arrow through it", [circle(48, 48, 42), arrow(0, -20, 28)]),
 ("arch, arrow up and out", [rounded([(10,88),(10,44)] + arc(48,44,38,180,360,36)[:-1] + [(86,88)], 6, closed=True), arrow(-90, -20, 26)]),
 ("upright capsule, arrow up", [rrect(26, 8, 70, 88, 22), arrow(-90, -18, 30)]),
 ("shield, arrow through it", [rounded([(48,6),(88,22),(88,54),(48,90),(8,54),(8,22)], 10), arrow(0, -20, 26)]),
 ("bucket, arrow through it", [rounded([(14,12),(82,12),(72,86),(24,86)], 8), arrow(0, -18, 24)]),
 ("diamond, arrow up-right", [rounded(reg(4, 44, -90), 8), arrow(-45, -18, 26)]),
 ("squircle, chevron notch", [rrect(8, 8, 88, 88, 24), rounded([(30,28),(50,48),(30,68),(30,56),(38,48),(30,40)], 3)]),
 ("tall hexagon, arrow up", [rounded([(48,4),(86,26),(86,70),(48,92),(10,70),(10,26)], 6), arrow(-90, -18, 28)]),
 ("wide capsule, arrow through it", [rrect(6, 28, 90, 68, 20), arrow(0, -20, 30)]),
 ("thick ring, arrow across it", [circle(48,48,42), circle(48,48,26), arrow(0, -18, 22, half=5.5, head=10, head_half=11)]),
 ("square with a channel that ends in a head", [rrect(8, 8, 88, 88, 18), rounded([(14,42),(58,42),(58,32),(74,48),(58,64),(58,54),(14,54)], 3)]),
 ("hexagon, diagonal channel", [rounded(reg(6, 44, 0), 4), rot(rounded([(24,42),(66,42),(66,32),(82,48),(66,64),(66,54),(24,54)], 3), -38)]),
 ("disc, arrow pointing in", [circle(48,48,42), arrow(180, -22, 26)]),
 ("rounded triangle, arrow through it", [rounded([(48,8),(88,80),(8,80)], 12), arrow(0, -18, 26)]),
 ("bridge arch with a slot under it", [rounded([(8,86),(8,40)] + arc(48,40,40,180,360,36)[:-1] + [(88,86),(88,66),(70,66)] + arc(48,66,22,0,180,24)[:-1] + [(26,66),(8,66)], 5, closed=True)]),
 ("upright rounded block, two-way arrow", [rrect(24, 8, 72, 88, 16), rot(both_heads(-26, 26, 0), -90)]),
 ("wide hexagon, two-way arrow", [rounded([(6,48),(24,16),(72,16),(90,48),(72,80),(24,80)], 6), both_heads(-26, 26, 0)]),
 ("square, arrow out of the corner", [rrect(8, 8, 88, 88, 20), arrow(-45, -22, 26)]),
]

STASH = [
 ("vessel, as it is now", [vessel()]),
 ("vessel, wider mouth", [vessel(lip_l=26, lip_r=70, dip=38)]),
 ("vessel, deeper scoop", [vessel(lip_l=34, lip_r=62, dip=52)]),
 ("vessel with a straight rim and a slot", [rounded([(8,12),(88,12),(88,44)] + bez((88,44),(88,74),(70,88),(48,88)) + bez((48,88),(26,88),(8,74),(8,44)), 4, closed=True), slot(28, 24, 68, 40, 7)]),
 ("jar, neck notch in the top edge", [build_rect_with_notch(12, 10, 84, 88, 16, (48, 30, 16))]),
 ("hopper, narrowing down", [rounded([(12,10),(84,10),(66,86),(30,86)], 6), slot(34, 20, 62, 34, 6)]),
 ("cup, thick walls", [vessel(), vessel(lip_l=26, lip_r=70, lip_y=20, dip=46, body_x0=20, body_x1=76, bottom=78, shoulder=50)]),
 ("pocket, slot across the top", [rrect(12, 14, 84, 88, 14), slot(26, 26, 70, 40, 6)]),
 ("silo, slot at the foot", [rrect(22, 6, 74, 90, 20), slot(34, 70, 62, 82, 5)]),
 ("upright capsule, slot near the top", [rrect(26, 6, 70, 90, 22), slot(36, 22, 60, 34, 5)]),
 ("squircle, scooped top edge", [rounded([(10,88),(10,34)] + bez((10,34),(10,10),(30,6),(48,22)) + bez((48,22),(66,6),(86,10),(86,34)) + [(86,88)], 10, closed=True)]),
 ("vessel, chevron notch at the rim", [vessel(), rounded([(34,14),(48,30),(62,14),(62,24),(48,40),(34,24)], 3)]),
 ("vessel, half-round mouth", [rounded([(8,10),(30,10)] + arc(48,10,18,180,360,28)[:-1] + [(88,10),(88,44)] + bez((88,44),(88,74),(70,88),(48,88)) + bez((48,88),(26,88),(8,74),(8,44)), 4, closed=True)]),
 ("wide shallow bowl, rim slot", [rounded([(6,26),(90,26),(90,50)] + bez((90,50),(90,78),(70,88),(48,88)) + bez((48,88),(26,88),(6,78),(6,50)), 4, closed=True), slot(24, 36, 72, 50, 6)]),
 ("flask, narrow neck", [rounded([(18,10),(30,10),(30,26),(66,26),(66,10),(78,10),(78,40)] + bez((78,40),(78,72),(66,88),(48,88)) + bez((48,88),(30,88),(18,72),(18,40)), 4, closed=True), slot(38, 38, 58, 56, 6)]),
 ("bin, wedge notch in the top edge", [rounded([(12,12),(88,12),(80,88),(16,88)], 8), rounded([(30,12),(48,34),(66,12)], 3, closed=False)]),
 ("drawer, slot across the front", [rrect(8, 26, 88, 74, 14), slot(24, 42, 72, 58, 6)]),
 ("dome, slot at the base", [rounded(arc(48, 74, 40, 180, 360, 40)[:-1] + [(88,74),(74,74)] + arc(48,74,26,0,180,24)[:-1] + [(22,74),(8,74)], 4, closed=True)]),
 ("vessel, off-centre mouth", [vessel(lip_l=20, lip_r=58, dip=44, mouth=40)]),
 ("keyhole vessel", [vessel(lip_l=32, lip_r=64, dip=40), circle(48, 44, 9)]),
]
