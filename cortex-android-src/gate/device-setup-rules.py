#!/usr/bin/env python3
"""Contracts 1, 2 and 3: the device is made ready before anything is measured on it.

Why this exists. Each of the three was bought with dead runs. Without the udev rule the emulator action finds
/dev/kvm root-only, starts the emulator with -accel off, and exits with "Software CPU emulation (-accel off) is
not supported" - four dispatches died there with no gate output at all, and the evidence uploader then had
nothing to find, which reads as a gate that produced no evidence. A screen that sleeps mid-run photographs
black. Android's own "Viewing full screen" confirmation lands over the first launch, holds focus and owns the
accessibility tree, and PRISM's run 48054457157 lost the file picker, the More menu and a new-window link to it
in one run.

WHAT THIS PROVES, AND WHAT IT DOES NOT. This reads three files and says whether the line each rule depends on is
still there, with its arguments intact. It does not boot anything: whether the emulator actually starts with
acceleration, whether the screen actually stays awake, and whether the cling actually stays away are recorded by
the run's own boot and setup lines, and a green here is not evidence about any of them. That limit is printed on
every line this check writes, so a reader cannot mistake it for a device run.

Three answers: 0 every line is present, 1 a line is missing or its arguments have drifted (named), 3 a file
could not be read - which is not "the line is gone".
"""
import re
import sys

LIMIT = ('(proves the line is present in %s, not that the emulator boots or the screen stays awake - '
         'the run\'s own boot and setup lines record that)')

# contract 1: the udev rule, and the four arguments that make it work
KVM_LINE = re.compile(r'KERNEL=="kvm".*GROUP="kvm".*MODE="0666".*static_node=kvm')
KVM_PARTS = ['KERNEL=="kvm"', 'GROUP="kvm"', 'MODE="0666"', 'static_node=kvm']
# contract 2: the three settings that keep the screen on
AWAKE = [('svc power stayon true', 'the screen is told to stay on'),
         ('settings put system screen_off_timeout', 'the screen timeout is pushed out'),
         ('settings put global stay_on_while_plugged_in', 'the screen is kept on while charging')]
# contract 3: Android's own immersive-mode confirmation, set and read back
IMMERSIVE = 'immersive_mode_confirmations'


def read(path):
    try:
        with open(path, encoding='utf-8', errors='replace') as fh:
            return fh.read()
    except OSError as exc:
        print('COULD-NOT-RUN: %s could not be read (%s), so its rule was not looked at' % (path, exc))
        return None


def check(workflow, gate, setup):
    texts = {}
    for path in (workflow, gate, setup):
        text = read(path)
        if text is None:
            return 3
        texts[path] = text
    bad = 0
    # 1: KVM
    kvm = [line for line in texts[workflow].splitlines() if 'kvm' in line and 'udev' in line.lower()]
    if not kvm:
        print('FAIL: contract 1 - no udev rule for /dev/kvm in %s, so the emulator starts with -accel off and '
              'exits before the gate runs' % workflow)
        bad += 1
    elif not KVM_LINE.search(kvm[0]):
        missing = [p for p in KVM_PARTS if p not in kvm[0]]
        print('FAIL: contract 1 - the udev rule in %s has lost %s, so /dev/kvm is not group-readable'
              % (workflow, ', '.join(missing)))
        bad += 1
    else:
        print('contract 1: the udev rule is present with GROUP="kvm" MODE="0666" static_node=kvm ' + LIMIT % workflow)
    # 2: stay awake
    absent = [why for cmd, why in AWAKE if cmd not in texts[gate]]
    if absent:
        print('FAIL: contract 2 - %s does not carry %s, so the screen can sleep mid-run and photograph black'
              % (gate, '; '.join(absent)))
        bad += 1
    else:
        print('contract 2: all three stay-awake settings are present ' + LIMIT % gate)
    # 3: immersive confirmations, set AND read back
    set_it = re.search(r'put secure %s confirmed' % IMMERSIVE, texts[setup])
    read_it = re.search(r'get secure %s' % IMMERSIVE, texts[setup])
    if not set_it or not read_it:
        print('FAIL: contract 3 - %s %s, so Android\'s "Viewing full screen" confirmation can land over the '
              'first launch and own the accessibility tree'
              % (setup, 'does not set it' if not set_it else 'sets it but never reads it back'))
        bad += 1
    else:
        print('contract 3: the confirmation is set and read back, and the setup fails if it did not take '
              + LIMIT % setup)
    if bad:
        print('FAIL: %d of the device-setup rules are not in place' % bad)
        return 1
    print('all three device-setup rules are in place in the files that carry them - and none of that is a '
          'device run')
    return 0


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print('COULD-NOT-RUN: usage: device-setup-rules.py <workflow.yml> <gate script> <device-setup.sh>')
        sys.exit(3)
    sys.exit(check(*sys.argv[1:4]))
