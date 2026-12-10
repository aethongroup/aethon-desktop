# Nur device gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../gate-common/gate-rules.md).** This file keeps only what is specific to the Nur device gate.

This gate drives the Nur build on a real device and photographs what it proves. `discover.sh` finds
the app and its screens, `shoot-all.sh` walks them and writes the shots, and the store manifest
names what the listing needs. `MODE` selects the pass and is read, never defaulted: a comparison
that ran on a defaulted mode is a comparison nobody chose.
