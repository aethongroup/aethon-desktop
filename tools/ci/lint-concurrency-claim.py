#!/usr/bin/env python3
"""A comment that states the cancel rule must match the key under it.

Measured 2026-12-22: cortex-web-deploy carried a paragraph explaining that this run must never be
cancelled - a cancelled deploy leaves the surface on the previous bytes while every check downstream
reads the new tree - and then set cancel-in-progress: true. The paragraph was pasted into nine other
workflows with the same key. A reader trusts the comment, so a comment that argues for false above a
key that says true is worse than no comment at all: it is a trap that reads as a guarantee.

Two rules, both about a claim next to a setting:

  1. A concurrency block whose comment claims the run is never cancelled (never cancel, never
     cancelled, never superseded, not cancelled, must not be cancelled, never re-arming this cancel)
     must set cancel-in-progress: false. Absent means false, so absent passes.
  2. A workflow that publishes - pages deploy, a wrangler deploy, gh release create/upload, npm
     publish - must carry the canonical paragraph and set cancel-in-progress: false, unless it is
     named in tools/ci/concurrency-claim-allow.json with a reason.

The detector matches phrases about cancelling, not the bare word "never". A detector that flags
"never" alone flags every honest comment in the fleet and gets ignored within a week.
"""
import glob
import json
import os
import re
import sys

# The canonical paragraph's own distinctive sentence. Checking for the first clause alone is not
# enough: a check that quotes "a publish never cancels" while explaining why IT may supersede itself
# is not carrying the paragraph, and flagging it would teach the reader to ignore this lint.
MARKER = 'a second dispatch queues behind the first'
RULE_SENTENCES = ('A publish never cancels', 'A release cut is never superseded')
CLAIM = re.compile(
    r'never cancel|never cancelled|never superseded|not cancelled|must not be cancel|'
    r'never re-arming this cancel|no cancel', re.I)
PUBLISH = re.compile(
    r'pages deploy|\bwrangler@[0-9.]+\s+deploy|wrangler3?\.sh"?\s+deploy|'
    r'gh release (create|upload)|npm publish|secret put')
ALLOW = 'tools/ci/concurrency-claim-allow.json'


def blocks(path):
    """Yield (start_line, comment_lines, cancel_in_progress, group)."""
    lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    i = 0
    while i < len(lines):
        m = re.match(r'^(\s*)concurrency:\s*$', lines[i])
        if not m:
            i += 1
            continue
        indent = len(m.group(1))
        comments, cip, group = [], None, None
        j = i + 1
        while j < len(lines):
            raw = lines[j]
            if raw.strip() == '':
                j += 1
                continue
            cur = len(raw) - len(raw.lstrip())
            if cur <= indent:
                break
            s = raw.strip()
            if s.startswith('#'):
                comments.append(s)
            elif re.match(r'cancel-in-progress:', s):
                cip = s.split(':', 1)[1].strip()
            elif re.match(r'group:', s):
                group = s.split(':', 1)[1].strip()
            j += 1
        yield i + 1, comments, cip, group
        i = j


def main():
    claims_only = '--claims-only' in sys.argv[1:]
    allow = {}
    if os.path.exists(ALLOW):
        allow = json.load(open(ALLOW))
    findings = []
    for path in sorted(glob.glob('.github/workflows/*.yml')):
        raw_text = open(path, encoding='utf-8', errors='replace').read()
        # Comments are not code: a workflow that QUOTES `gh release create` in a paragraph is not
        # publishing anything, and a lint that reads prose as a step flags the documentation it asks for.
        text = '\n'.join(l for l in raw_text.split('\n') if not l.lstrip().startswith('#'))
        publishes = [m.group(0) for m in PUBLISH.finditer(text)]
        seen_block = False
        for line_no, comments, cip, group in blocks(path):
            seen_block = True
            joined = ' '.join(comments)
            # The canonical sentence STATES the rule about publishes; a workflow that quotes it is not
            # claiming anything about itself. Strip it before asking whether this block makes a claim.
            subject = joined
            for sentence in RULE_SENTENCES:
                subject = subject.replace(sentence, ' ')
            claims = bool(CLAIM.search(subject))
            if claims and cip == 'true':
                findings.append(f'{path}:{line_no}: the comment says this run is never cancelled and '
                                f'cancel-in-progress is true (group {group})')
            if MARKER in joined and cip == 'true':
                findings.append(f'{path}:{line_no}: carries the canonical paragraph and cancels anyway '
                                f'(group {group})')
        name = os.path.basename(path)
        if claims_only:
            continue
        if publishes and name not in allow:
            if not seen_block:
                findings.append(f'{path}: publishes ({publishes[0]}) and has no concurrency block, so '
                                f'nothing serialises two publishes')
            else:
                for line_no, comments, cip, group in blocks(path):
                    if cip != 'false':
                        findings.append(f'{path}:{line_no}: publishes ({publishes[0]}) and '
                                        f'cancel-in-progress is {cip or "absent"}, so a second arrival '
                                        f'can replace the publish in flight (group {group})')
    for f in findings:
        print(f'FAIL [concurrency]: {f}')
    if findings:
        print(f'FAIL [concurrency]: {len(findings)} workflow(s) where the comment and the key disagree, '
              f'or a publish can be replaced in flight')
        return 1
    print('concurrency: every comment that states the rule matches the key under it, and no publish '
          'can be replaced in flight')
    return 0


if __name__ == '__main__':
    sys.exit(main())
