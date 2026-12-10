#!/usr/bin/env python3
"""The interval between the opening mark's last frame and the card's first frame.

The rule this module holds is the one a person sees: the mark must not leave before the card paints,
so nothing may be on screen in between. A frame in that interval whose card box is drawn 0.0% and
which does not carry the mark is an empty screen, and it is what run 48529591502's warm launch
photographed twice (f05 and f06, 146 colours each, the page's own card box 0.0% drawn) before the
store arrived 1.4 s later.

The arithmetic lives here, apart from frames.py's pixel reading, so that it can be proved in both
directions without a device: a strip that leaves a gap must come back red, and a strip where the mark
is held until the card's own frame must come back clean. A rule that can only pass is not a rule.

  python3 cardgap.py     runs that proof and exits non-zero if either direction is wrong.
"""


def first_card_and_gap(mark_keys, frames, card_min):
    """Where the card first paints, and what was on screen before it.

    mark_keys: frame numbers classified as carrying the opening mark.
    frames:    [(frame_no, ink)] in strip order, ink being the fraction of the page's own card box
               that is drawn, or None when that frame could not be read.
    card_min:  the fraction at which the card counts as drawn.

    Returns (card_first, between, naked, held). card_first is the frame number or None when no frame
    after the mark has the card drawn. naked is every frame between that has neither the card nor the
    mark - the defect. held is the frames between where the mark is still up, which is the fix.
    """
    card_first = None
    between = []
    for k, ink in frames:
        if ink is not None and ink >= card_min:
            card_first = k
            break
        between.append((k, ink))
    naked = [(k, ink) for k, ink in between
             if k not in mark_keys and ink is not None and ink < card_min]
    held = [k for k, ink in between if k in mark_keys]
    return card_first, between, naked, held


def _self_test():
    MIN = 0.02
    # `frames` is what the strip caught AFTER the mark's last frame, in order: the same list frames.py
    # hands in.
    marks = {1, 2}
    # Today: the mark on f01-f02, then two frames of the browser's own canvas, then the store.
    today = [(3, 0.0), (4, 0.0), (5, 0.61)]
    # After: the mark leaves on the card's own frame, so there is nothing in between.
    after = [(3, 0.55)]
    # Also after, on a device whose display lags the signal: two frames of the app's own mark.
    held_on = [(3, 0.0), (4, 0.0), (5, 0.42)]
    # A frame the probe could not read is not a defect: it is not a number and cannot be judged.
    unread = [(3, None), (4, 0.40)]
    bad = 0

    cf, between, naked, held = first_card_and_gap(marks, today, MIN)
    if cf != 5 or [k for k, _ in naked] != [3, 4]:
        print('FAIL: today\'s strip (a mark, then two empty frames, then the card) did not come back '
              'with the two empty frames named: card_first=%r naked=%r' % (cf, naked))
        bad = 1
    else:
        print('ok: today\'s strip is red on f03 and f04 - the two frames a person saw as an empty screen')

    cf, between, naked, held = first_card_and_gap(marks, after, MIN)
    if cf != 3 or naked or between:
        print('FAIL: a strip whose card arrives on the frame after the mark was not clean: '
              'card_first=%r between=%r naked=%r' % (cf, between, naked))
        bad = 1
    else:
        print('ok: the card on the mark\'s next frame is clean - there is no frame in between')

    cf, between, naked, held = first_card_and_gap(marks | {3, 4}, held_on, MIN)
    if cf != 5 or naked or held != [3, 4]:
        print('FAIL: a strip with the app\'s own mark held over the hand-over was judged as a gap: '
              'card_first=%r naked=%r held=%r' % (cf, naked, held))
        bad = 1
    else:
        print('ok: the mark held over the hand-over is clean, and the frames it held are named')

    cf, between, naked, held = first_card_and_gap(marks, unread, MIN)
    if cf != 4 or naked:
        print('FAIL: a frame the probe could not read was judged as a gap: card_first=%r naked=%r'
              % (cf, naked))
        bad = 1
    else:
        print('ok: a frame that could not be read is not a frame with nothing on it')

    cf, between, naked, held = first_card_and_gap(marks, [(3, 0.0), (4, 0.0)], MIN)
    if cf is not None:
        print('FAIL: a strip whose card never paints reported a card frame: %r' % (cf,))
        bad = 1
    else:
        print('ok: a card that never paints is no card frame at all, which is the caller\'s other rule')

    if bad:
        print('FAIL: the card-paint rule does not separate these strips')
        return 1
    print('PASS: a gap between the mark and the card is red, the mark held over it is clean, and an '
          'unreadable frame is neither')
    return 0


if __name__ == '__main__':
    raise SystemExit(_self_test())
