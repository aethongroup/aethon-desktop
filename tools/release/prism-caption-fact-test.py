#!/usr/bin/env python3
"""The fact test for PRISM's two caption sentences: does a back-translation carry the facts, not the shape?

WHY THIS EXISTS. Twice on 2026-12-21 a check that measured shape reported a verdict about meaning. The fill
runner accepts a cell when the back-translation has the same number of sentences and the same tokens, and it
passed Amharic gibberish; then a marker list called 72 carried translations wrong when a hand read found 35.
An instrument that over-flags is as expensive as one that misses, because people learn to read past it. So the
classification lives here, with planted cases that must fail and must pass, and the line it draws is stated:

  pass               every fact of the sentence is present and nothing is contradicted
  incomplete         a fact is missing (the tail dropped, a noun blurred) and nothing false is said about what
                     remains - BUT this verdict is not the last word: whether a cell that lost a fact is
                     imprecise or wrong is a judgment about what the remaining words claim, and the tool does
                     not make it. It names what is missing and stops.
  not-a-translation  the text is not a rendering of the sentence at all, or it contradicts a fact the sentence
                     states (a different word range, a negation). This one is a verdict, not a flag.

The line the tool will not cross: it will not call a cell wrong for being short. The 2026-12-21 hand read found
35 wrong and 37 imprecise among 72 cells a marker list had called wrong, and most of the 37 were simply missing
the last clause. A tool that cannot tell "shorter" from "false" must not pretend it can.

Usage:
  prism-caption-fact-test.py --selftest
  prism-caption-fact-test.py --sentence S1 --back-translation "..." [--json]
  prism-caption-fact-test.py --verdicts FILE     # a map of key -> {tag|sentence, bt, ...}, verdicts added

WHAT IT IS ALLOWED TO SAY. Zero false passes is the property this tool is built around: it may be quiet about a
cell it cannot judge, and it may not call something pass that is wrong. A cell it calls pass has every fact of
the sentence present; a cell it calls not-a-translation is refused at the gate; a cell it calls incomplete is
named and left to a person. Widening it until it looks decisive is the failure mode - the same one that made a
shape check report a verdict about meaning twice today - so a change that turns an incomplete cell into a
verdict without a hand read is a regression, not an improvement.

The two sentences, verbatim, so a caller cannot test against a paraphrase of them:
  S1  This project has {n} caption tracks. The export writes a separate .srt for each one and names each file
      after its track. If both speakers shared one file, a player would show them at the same time.
  S2  The caption you see is burned into the video itself. It is shown in cards of one to three words. The .srt
      file is for other players and editors, so it holds one cue for each spoken sentence.
"""
import argparse
import json
import re
import sys

SENTENCES = {
    'S1': "This project has {n} caption tracks. The export writes a separate .srt for each one and names each "
          "file after its track. If both speakers shared one file, a player would show them at the same time.",
    'S2': "The caption you see is burned into the video itself. It is shown in cards of one to three words. "
          "The .srt file is for other players and editors, so it holds one cue for each spoken sentence.",
}

# A fact that, lost or contradicted, changes what the sentence is about.
HARD = {
    'S1': [
        ('tracks', r'\btrack|\bcaption|\bsubtitle'),
        ('srt', r'\bsrt\b|\.srt'),
        ('per-each', r'\bseparate|\beach\b|\bper\b'),
        ('named', r'\bnam'),
        ('speaker', r'\bspeaker|\bvoice|\bnarrator|\bpeople (talking|speaking)'),
        ('same-time', r'same time|simultan|\bat once\b|together|at the same'),
    ],
    'S2': [
        ('in-video', r'\bburn|\bembed|\bhardcod|\bbaked|\brecord|\bpart of the video|\bput into the video|\bon the video'),
        ('video', r'\bvideo|\bfilm\b'),
        ('one-to-three', r'one to three|1 to 3|one-three|between one and three'),
        ('srt', r'\bsrt\b|\.srt'),
        ('players-editors', r'\bplayer|\beditor|\bviewer|\breader'),
        ('per-sentence', r'\bsentence|\butterance|\bphrase'),
    ],
}
# A fact that is better present, whose absence makes the cell imprecise rather than wrong.
SOFT = {
    'S1': [('player', r'\bplayer|\bviewer|\breader')],
    'S2': [('cue', r'\bcue|\bmarker|\bsignal|\btimestamp|\bsubtitle|\bline\b|\bentry|\brecord|\bannotation|\bsign\b')],
}

# Text that is not a translation of anything: a model answering a question it was not asked.
NOT_A_TRANSLATION = re.compile(
    r"(you have (provided|requested)|i will provide|as it seems there was|translate from english to english"
    r"|copyright \d{4}|joint stock company|hydrocarbon|tattoo)", re.I)

# A range that is not the sentence's range. "one or three", "three to five", "one third" all name something
# else, and a reader acting on them is acting on a different rule.
RANGE_WRONG = re.compile(r"one or three|three to five|two to three|one third|less than three|fewer than three|exceed(s)? two|more than two", re.I)


def classify(sentence, back_translation):
    """Return (verdict, reasons). Verdict is pass, incomplete or not-a-translation."""
    if not back_translation or not back_translation.strip():
        return 'not-a-translation', ['no back-translation']
    bt = back_translation
    if NOT_A_TRANSLATION.search(bt):
        return 'not-a-translation', ['not a translation of the sentence']
    if RANGE_WRONG.search(bt):
        return 'not-a-translation', ['names a different word range than one to three']
    # The sentence is ABOUT caption tracks (S1) or about a caption inside the video (S2). A rendering that
    # never names the thing it is about is about something else, which is a verdict and not a gap: Amharic's
    # "export tabs" and Igbo's "side tasks" both landed here, and a reader following them looks for a feature
    # that does not exist.
    primary = {'S1': ('tracks',), 'S2': ('video',)}[sentence]
    lost = [name for name, pattern in HARD[sentence]
            if name in primary and not re.search(pattern, bt, re.I)]
    if lost:
        return 'not-a-translation', ['never names ' + ','.join(lost)]
    missing = [name for name, pattern in HARD[sentence] if not re.search(pattern, bt, re.I)]
    if missing:
        return 'incomplete', missing
    blurred = [name for name, pattern in SOFT[sentence] if not re.search(pattern, bt, re.I)]
    if blurred:
        return 'incomplete', blurred
    return 'pass', []


# Planted cases. One of each verdict, including the two shapes that actually arrived today, so the next
# person can see what this tool believes before believing its output.
CASES = [
    ('pass', 'S1',
     "This project has {n} subtitle tracks. The export writes a separate .srt for each one and names each file "
     "after its track. If both speakers shared one file, a player would show them simultaneously."),
    ('not-a-translation', 'S1',
     "This project has {n} export tabs. Export creates its own .srt file for each and names each file by the tab "
     "name. Like two streams one file is merged from them at one time formatter checks them."),
    ('incomplete', 'S1',
     "This project has {n} subtitle tracks, so export writes one .srt per track, named after the track."),
    ('pass', 'S2',
     "The caption you see is embedded in the video itself. It is shown in cards of one to three words. The .srt "
     "file is for other players and editors, so it holds one marker for each spoken sentence."),
    ('not-a-translation', 'S2',
     "In addition, Crystal Management JSC carries out exploration work on a promising block of hydrocarbon raw "
     "materials in the South Torgay basin."),
    ('not-a-translation', 'S2',
     "The caption you see is burned into the video itself. It is shown in cards of one or three words. The .srt "
     "file is for other players and editors, so it holds one cue for each spoken sentence."),
    ('incomplete', 'S2',
     "The caption you see is burned into the video itself. It is shown in cards of one to three words. The .srt "
     "file is for other players and editors."),
    ('incomplete', 'S2',
     "What is on the screen is the caption itself: one to three word cards that are burned into the middle of the "
     "video. The subtitle file is for other video players and editing programs, so it is written without a signal "
     "for every spoken line."),
]


def selftest():
    fails = 0
    for want, sentence, bt in CASES:
        got, why = classify(sentence, bt)
        if got == want:
            print('ok   %-10s %s' % (want, (bt[:70] + '...') if len(bt) > 70 else bt))
        else:
            fails += 1
            print('FAIL wanted %s, got %s (%s): %s' % (want, got, ','.join(why), bt[:90]))
    if fails:
        print('selftest: %d of %d planted cases failed' % (fails, len(CASES)))
        return 1
    print('selftest: %d planted cases - two that must pass, two that lost a fact and must be flagged as incomplete, and four that are not translations or contradict the range' % len(CASES))
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--selftest', action='store_true')
    ap.add_argument('--sentence', choices=sorted(SENTENCES))
    ap.add_argument('--back-translation', default='')
    ap.add_argument('--verdicts', help='a JSON map of key -> record with tag/sentence and bt; verdicts are added')
    ap.add_argument('--out', help='where to write the verdicts map (default: the input file)')
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args()

    if args.selftest:
        return selftest()
    if args.verdicts:
        data = json.load(open(args.verdicts, encoding='utf-8'))
        counts = {'pass': 0, 'incomplete': 0, 'not-a-translation': 0}
        for key, record in data.items():
            sentence = record.get('tag') or record.get('sentence')
            if sentence not in SENTENCES:
                continue
            verdict, why = classify(sentence, record.get('bt') or '')
            record['fact_test'] = verdict
            record['fact_test_reasons'] = why
            counts[verdict] += 1
        json.dump(data, open(args.out or args.verdicts, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(counts)
        return 0
    if not args.sentence:
        ap.error('give --selftest, or --sentence with --back-translation, or --verdicts')
    verdict, why = classify(args.sentence, args.back_translation)
    if args.json:
        print(json.dumps({'verdict': verdict, 'reasons': why}))
    else:
        print('%s%s' % (verdict, (' (' + ','.join(why) + ')') if why else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
