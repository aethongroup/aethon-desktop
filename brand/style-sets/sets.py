import math, sys
sys.path.insert(0, '/tmp/styles')
from geo import *
from geo import channel
from designs import rot, arrow, both_heads, notch_top, build_rect_with_notch

def vmouth(lip_l, lip_r, lip_y, dip, body_x0, body_x1, shoulder, bottom, mouth=48):
    return rounded([(body_x0, lip_y), (lip_l, lip_y)]
        + bez((lip_l, lip_y), (lip_l, lip_y+22), (mouth-10, dip), (mouth, dip))
        + bez((mouth, dip), (mouth+10, dip), (lip_r, lip_y+22), (lip_r, lip_y))
        + [(body_x1, lip_y), (body_x1, shoulder)]
        + bez((body_x1, shoulder), (body_x1, bottom-14), (mouth+22, bottom), (mouth, bottom))
        + bez((mouth, bottom), (mouth-22, bottom), (body_x0, bottom-14), (body_x0, shoulder)), 4, closed=True)

FERRY = [
 ("flat-top hexagon, arrow through it", [rounded(reg(6, 44, 0), 3), arrow(0, -24, 32, half=7, head=14, head_half=16)]),
 ("rounded square, arrow through it", [rrect(8, 8, 88, 88, 18), arrow(0, -24, 34, half=8, head=15, head_half=18)]),
 ("disc, arrow through it", [circle(48, 48, 42), arrow(0, -22, 30, half=7, head=14, head_half=17)]),
 ("arch, arrow up and out", [rounded([(10,88),(10,44)] + arc(48,44,38,180,360,36)[:-1] + [(86,88)], 6, closed=True), arrow(-90, -22, 30, half=7, head=14, head_half=17)]),
 ("upright block, arrow up", [rrect(20, 6, 76, 90, 20), arrow(-90, -22, 32, half=7, head=14, head_half=17)]),
 ("shield, arrow through it", [rounded([(48,6),(88,22),(88,54),(48,90),(8,54),(8,22)], 10), arrow(0, -24, 30, half=7, head=14, head_half=17)]),
 ("bucket, arrow through it", [rounded([(14,12),(82,12),(72,86),(24,86)], 8), arrow(0, -22, 26, half=7, head=13, head_half=16)]),
 ("diamond, arrow up-right", [rounded(reg(4, 46, -90), 8), arrow(-45, -18, 20, half=6, head=12, head_half=14)]),
 ("squircle, chevron void", [rrect(8, 8, 88, 88, 24), rounded([(28,22),(56,48),(28,74),(28,58),(40,48),(28,38)], 4)]),
 ("tall hexagon, arrow up", [rounded([(48,4),(86,26),(86,70),(48,92),(10,70),(10,26)], 6), arrow(-90, -22, 32, half=7, head=14, head_half=17)]),
 ("thick chevron, one band", [rounded([(12,0),(74,48),(12,96),(12,56),(48,48),(12,40)], 6)]),
 ("disc, route through it", [circle(48,48,42), channel([(26,64),(44,64),(52,50),(60,36),(62,30)], 11, (14,17))]),
 ("square, L route through it", [rrect(8, 8, 88, 88, 18), channel([(24,70),(44,70),(44,40)], 11, (14,17))]),
 ("hexagon, diagonal channel", [rounded(reg(6, 44, 0), 4), rot(rounded([(22,40),(64,40),(64,29),(84,48),(64,67),(64,56),(22,56)], 4), -38)]),
 ("disc, arrow pointing in", [circle(48,48,42), arrow(180, -24, 28, half=7, head=14, head_half=17)]),
 ("rounded triangle, arrow through it", [rounded([(48,2),(94,90),(2,90)], 10), arrow(0, -18, 22, half=6, head=12, head_half=15)]),
 ("bridge arch, slot under the span", [rounded([(6,88),(6,40)] + arc(48,40,42,180,360,40)[:-1] + [(90,88)], 5, closed=True), slot(20, 58, 76, 78, 8)]),
 ("upright block, two-way arrow", [rrect(20, 6, 76, 90, 18), rot(both_heads(-28, 28, 0, half=7, head=13, head_half=16), -90)]),
 ("wide hexagon, two-way arrow", [rounded([(6,48),(24,16),(72,16),(90,48),(72,80),(24,80)], 6), both_heads(-28, 28, 0, half=7, head=13, head_half=16)]),
 ("square, arrow out of the corner", [rrect(8, 8, 88, 88, 20), arrow(-45, -24, 30, half=7, head=14, head_half=17)]),
]

STASH = [
 ("vessel, as it is now", [vessel()]),
 ("wide shallow bowl, rim slot", [rounded([(4,24),(92,24),(92,48)] + bez((92,48),(92,78),(70,90),(48,90)) + bez((48,90),(26,90),(4,78),(4,48)), 4, closed=True), slot(22, 34, 74, 50, 7)]),
 ("jar, neck notch in the top edge", [build_rect_with_notch(10, 8, 86, 90, 18, (48, 36, 22))]),
 ("vessel with a straight rim and a slot", [rounded([(8,14),(88,14),(88,44)] + bez((88,44),(88,74),(70,88),(48,88)) + bez((48,88),(26,88),(8,74),(8,44)), 14, closed=True), slot(26, 26, 70, 42, 7)]),
 ("hopper, narrowing down", [rounded([(10,10),(86,10),(66,88),(30,88)], 6), slot(32, 20, 64, 36, 7)]),
 ("cup, hollow inside", [vessel(), rrect(24, 30, 72, 64, 16)]),
 ("pocket, slot across the top", [rrect(12, 14, 84, 88, 14), slot(24, 26, 72, 42, 7)]),
 ("silo, slot at the foot", [rrect(20, 6, 76, 90, 20), slot(32, 68, 64, 82, 6)]),
 ("silo with a round top", [rrect(14, 10, 82, 90, 38), slot(30, 26, 66, 42, 7)]),
 ("squircle, scooped top edge", [rounded([(10,88),(10,34)] + bez((10,34),(10,8),(30,4),(48,24)) + bez((48,24),(66,4),(86,8),(86,34)) + [(86,88)], 10, closed=True)]),
 ("vessel, chevron notch at the rim", [vessel(), rounded([(32,12),(48,30),(64,12),(64,24),(48,42),(32,24)], 3)]),
 ("tall jar with a shoulder", [rounded([(30,6),(66,6),(66,22),(88,36),(88,62)] + bez((88,62),(88,82),(70,92),(48,92)) + bez((48,92),(26,92),(8,82),(8,62)) + [(8,36),(30,22)], 5, closed=True), slot(34, 30, 62, 44, 6)]),
 ("flask, narrow neck", [rounded([(16,10),(32,10),(32,24),(64,24),(64,10),(80,10),(80,40)] + bez((80,40),(80,72),(66,88),(48,88)) + bez((48,88),(30,88),(16,72),(16,40)), 4, closed=True), slot(38, 36, 58, 56, 6)]),
 ("bin, wedge notch in the top edge", [rounded([(12,10),(88,10),(80,88),(16,88)], 8), rounded([(28,10),(48,36),(68,10)], 3, closed=False)]),
 ("drawer, slot across the front", [rrect(4, 16, 92, 84, 16), slot(20, 40, 76, 60, 8)]),
 ("wide dish, slot across it", [rounded([(2,34),(94,34),(94,52)] + bez((94,52),(94,80),(74,92),(48,92)) + bez((48,92),(22,92),(2,80),(2,52)), 4, closed=True), slot(24, 46, 72, 60, 6)]),
 ("vessel, off-centre mouth", [vessel(lip_l=20, lip_r=58, dip=44, mouth=40)]),
 ("keyhole vessel", [vessel(lip_l=34, lip_r=62, dip=34), circle(48, 54, 9)]),
 ("amphora, narrow neck over a wide body", [rounded([(34,8),(62,8),(62,22),(82,34),(82,58)] + bez((82,58),(82,80),(68,90),(48,90)) + bez((48,90),(28,90),(14,80),(14,58)) + [(14,34),(34,22)], 5, closed=True), slot(36, 30, 60, 46, 6)]),
 ("vessel with an angular mouth", [rounded([(8,12),(30,12),(48,40),(66,12),(88,12),(88,44)] + bez((88,44),(88,74),(70,88),(48,88)) + bez((48,88),(26,88),(8,74),(8,44)), 4, closed=True)]),
]
