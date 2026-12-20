/* ONE WRITER PER FACT, checked rather than remembered.
   alhayat-room/app/version.json and app/apk.json are one served document with two owners: the web bump writes
   the payload's number, the Android cut writes the pointer at the published APK. They were one file until
   2026-12-20, and the two lanes pushed at each other until a release went out with no feed behind it. This
   check fails if either file starts carrying the other's fields again, which is the only way the collision
   comes back.
   Run: node check/two-writers.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'app');
let cases = 0, failed = 0;
const check = (n, ok, d) => { console.log(`${ok ? 'PASS' : 'FAIL'} two-writers: ${n}${ok ? '' : ' -> ' + JSON.stringify(d)}`); ok ? cases++ : failed++; };

const read = (f) => JSON.parse(fs.readFileSync(path.join(app, f), 'utf8'));
const web = read('version.json');
const ptr = read('apk.json');

const WEB_FIELDS = ['version', 'webVersion', 'date', 'notes'];
const POINTER_FIELDS = ['versionName', 'versionCode', 'size', 'sha256', 'apk'];

const leakedIntoWeb = POINTER_FIELDS.filter((k) => k in web);
/* the pointer must not carry `version` either: the served document takes that from the web file, and a pointer
   that also names it overwrote 1.5.46 with the last cut's 1.5.44 on 2026-12-20 - the site said one number and its
   own /version.json said another. */
const leakedIntoPointer = WEB_FIELDS.filter((k) => k in ptr);

check('the web file carries no APK pointer field', leakedIntoWeb.length === 0, leakedIntoWeb);
check('the pointer file carries no web-only field', leakedIntoPointer.length === 0, leakedIntoPointer);
check('the web file names the payload twice, and both agree', web.version === web.webVersion, { version: web.version, webVersion: web.webVersion });
check('the pointer names a code and the bytes, and no version of its own', !!(ptr.versionCode && ptr.sha256 && ptr.apk) && !('version' in ptr), Object.keys(ptr));

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
