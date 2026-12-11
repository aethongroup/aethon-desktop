#!/usr/bin/env node
/* A release can publish without one of its platforms. Until now nothing in the feed said so.
 *
 * Measured 2026-12-11: EON 1.12.16 was published with allow_missing=mac, the release body said "The macOS
 * build for 1.12.16 did not publish, so macOS stays on 1.12.14", and the feed row for macOS was
 * indistinguishable from a product that simply had not shipped anything newer - version 1.12.14, the
 * 1.12.14 note, no marker of any kind. A download page and an in-app updater both read the feed, not the
 * release body, so the one place that said why was a place neither of them consults.
 *
 * This is the field that fixes it, and it is deliberately not about macOS or about EON:
 *
 *   held: { version: "1.12.16", reason: "the sentence the release note already generates" }
 *
 * meaning "this platform is not in <version>, and here is why". The version is the release that skipped
 * the platform; the reason varies per release and per product. The platform names are the feed's own row
 * names, so a consumer needs no second vocabulary.
 *
 * The publisher writes it into the release body as one machine-readable line, beside the sentence a
 * person reads:
 *
 *   <!-- aethon-held {"mac":{"version":"1.12.16","reason":"..."},"mac-intel":{...}} -->
 *
 * The feed generator reads it back from the release list it already fetches, so there is one source and
 * no second copy to drift.
 */

/* The router's row names, per platform group a release can waive. One spelling, used by the writer and
   the reader both, because two spellings of "which rows does macOS mean" is how the row for mac-intel
   ends up saying nothing while mac says why. */
export const ROWS_FOR_GROUP = {
    mac: ['mac', 'mac-intel'],
    linux: ['linux', 'linux-deb'],
    windows: ['windows'],
};

import { fileURLToPath } from 'node:url';

const LINE = /<!--\s*aethon-held\s+(\{[\s\S]*?\})\s*-->/;

// The command-line half runs only when this file is the program, never when the generator imports it: an
// imported module that exits on someone else's --self-test would have silenced the generator's own cases.
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

export function markerLine(group, version, reason) {
    const rows = ROWS_FOR_GROUP[group] || [group];
    const held = {};
    for (const os of rows) held[os] = { version: String(version), reason: String(reason) };
    return `<!-- aethon-held ${JSON.stringify(held)} -->`;
}

/* Read it back. A body with no marker is the normal case and answers empty. A body whose marker cannot be
   parsed is reported as malformed rather than silently ignored: the one thing this must never do is make
   a gap look like a platform that simply has no newer build. */
export function readHeld(body) {
    const m = LINE.exec(String(body || ''));
    if (!m) return { held: {}, malformed: false };
    let parsed;
    try {
        parsed = JSON.parse(m[1]);
    } catch (e) {
        return { held: {}, malformed: true, why: 'the marker is not JSON: ' + String(e.message).split('\n')[0] };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { held: {}, malformed: true, why: 'the marker is not an object' };
    const held = {};
    for (const [os, v] of Object.entries(parsed)) {
        if (!v || typeof v.version !== 'string' || typeof v.reason !== 'string' || !v.reason.trim()) {
            return { held: {}, malformed: true, why: `the entry for ${os} carries no version and reason` };
        }
        held[os] = { version: v.version, reason: v.reason };
    }
    return { held, malformed: false };
}

if (isMain && process.argv.includes('--self-test')) {
    const failures = [];
    const check = (what, ok) => { if (!ok) failures.push(what); };

    const line = markerLine('mac', '1.12.16', 'The macOS build for 1.12.16 did not publish, so macOS stays on 1.12.14.');
    const back = readHeld(`EON desktop 1.12.16, built from the shell 0.89. ${line}`);
    check('a mac waiver writes both mac rows', Object.keys(back.held).sort().join(',') === 'mac,mac-intel');
    check('the reason survives the round trip', back.held.mac && back.held.mac.reason.startsWith('The macOS build for 1.12.16 did not publish'));
    check('the version survives the round trip', back.held.mac && back.held.mac.version === '1.12.16');
    check('a linux waiver names the deb row too', Object.keys(readHeld(markerLine('linux', '1.0.1', 'no linux build')).held).sort().join(',') === 'linux,linux-deb');

    const none = readHeld('EON desktop 1.12.14, built from the shell 0.87. Unsigned builds.');
    check('a body with no marker holds nothing', Object.keys(none.held).length === 0 && none.malformed === false);
    check('an empty body holds nothing', Object.keys(readHeld('').held).length === 0 && Object.keys(readHeld(null).held).length === 0);

    const broken = readHeld('<!-- aethon-held {"mac":{"version":"1.12.16"}} -->');
    check('an entry with no reason is malformed, not silently accepted', broken.malformed === true && Object.keys(broken.held).length === 0);
    check('a marker that is not JSON is malformed', readHeld('<!-- aethon-held {nope} -->').malformed === true);

    if (failures.length) {
        for (const f of failures) console.error('self-test FAIL: ' + f);
        process.exit(1);
    }
    console.log(`held marker: ${failures.length === 0 ? 'all cases hold' : 'FAILED'} - round trip, both rows of a group, absent, empty, and two malformed shapes`);
    process.exit(0);
}

const i = isMain ? process.argv.indexOf('--line') : -1;
if (i > -1) {
    const [, group, version, reason] = process.argv.slice(i);
    if (!group || !version || !reason) {
        console.error('usage: held-marker.mjs --line <group> <version> <reason>');
        process.exit(2);
    }
    console.log(markerLine(group, version, reason));
}
