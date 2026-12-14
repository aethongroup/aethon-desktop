Style sets for FERRY and STASH, 2026-12-14.

geo.py      drawing: polygons, beziers, arcs, rounded corners, the route void (channel),
            render() at 4x supersample, weight() as mean alpha on the 96 tile, sheet().
designs.py  the helpers the sets use (rot, arrow, both_heads, notch, build_rect_with_notch).
sets.py     FERRY and STASH, 20 numbered designs each, in order. Index i in the list is number i+1.

Rebuild the four sheets:
    python3 -c "import sys; sys.path.insert(0,'.'); from geo import *; import sets as S; \
      ic=[(i+1,render(s)) for i,(l,s) in enumerate(S.FERRY)]; \
      sheet(ic[:10],'/downloads/ferry-a.png','FERRY - style set A  (1-10)'); \
      sheet(ic[10:],'/downloads/ferry-b.png','FERRY - style set B  (11-20)')"

When a number is picked, the mark is built from that shape through the existing generators:
tools/brand/make-icons.py for brand/icons/<app>/, stash-android-src/tools/make-icon.py for the
launcher densities, the fg vector and the monochrome set.
