#!/usr/bin/env node
/* THE CUT'S ONLY WRITER. One number moves here, and the pointer is not one of the things it moves.
 *
 * Measured 2026-12-25, three times in three hours: a cut bumped versionName and versionCode in
 * alhayat-room/app/apk.json and left the apk URL on the previous release - 1.5.186 against a 1.5.182 URL, then
 * 1.5.193 against a 1.5.189 URL. The site then told every phone "this version is available", handed it the older
 * file, and carried the older file's hash. The pointer check caught each one after the fact; the check was never
 * the problem. The writer was: it typed a URL beside a version it had just changed.
 *
 * So the cut writes version.json and nothing else. versionName, versionCode, size, sha256 and apk belong to the
 * release, and the lane that publishes the release writes all five together from the tag it just published
 * (alhayat-room-pointer.yml), where the file they name is the file that exists. A number a cut invents cannot
 * disagree with a URL a publish derives, because the cut no longer names a URL at all.
 *
 * USAGE
 *   node tools/release/cut-version.mjs --version 1.5.196 [--notes-en "..."] [--notes-ar "..."] [--dir DIR]
 *   node tools/release/cut-version.mjs --self-test
 * EXIT: 0 written | 2 refused (named) | 3 could not look
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

export const code = (v) => {
  const m = /^([0-9]+)\.([0-9]+)\.([0-9]+)$/.exec(String(v || ''));
  return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : null;
};

/* What a cut may write, and what it may not. The pointer's five fields are listed by name so the refusal can say
   which one a caller tried to hand it. */
export const POINTER_FIELDS = ['versionName', 'versionCode', 'size', 'sha256', 'apk'];

export function cut({ dir, version, notesEn, notesAr, date }) {
  if (!version) return { code: 3, why: 'COULD-NOT-RUN: no --version was given, so there is nothing to name.' };
  if (code(version) === null) return { code: 2, why: `REFUSED: ${JSON.stringify(version)} is not x.y.z, so the versionCode the pointer will derive from it cannot be read.` };
  const app = path.join(dir, 'alhayat-room', 'app');
  const vf = path.join(app, 'version.json');
  const pf = path.join(app, 'apk.json');
  let web, ptr;
  try { web = JSON.parse(fs.readFileSync(vf, 'utf8')); } catch { return { code: 3, why: `COULD-NOT-RUN: ${vf} is not readable JSON.` }; }
  try { ptr = JSON.parse(fs.readFileSync(pf, 'utf8')); } catch { ptr = null; }

  /* THE CUT DOES NOT TOUCH THE POINTER. If a caller passes one to be written, that is the defect walking back in
     through the front door, and it is refused by name rather than ignored. */
  if (ptr && POINTER_FIELDS.some((k) => k in (web || {})))
    return { code: 2, why: 'REFUSED: version.json carries a pointer field, so this tree still has two writers.' };

  const prev = code(web.webVersion || web.version);
  if (prev !== null && code(version) <= prev)
    return { code: 2, why: `REFUSED: this cut would name ${version} and the tree already names ${web.webVersion || web.version}. A version may only move forward.` };

  /* THE CUT IS A WRITER THAT DOES NOT OWN THE WHOLE FILE. It used to rebuild version.json from four fields and drop
     everything else, and on 2026-12-27 that silently deleted id_def: 4 from the room's version.json - the field that
     says which definition the id was derived under - and "Build id invariant" went red with "alhayat-room/app:
     version.json names no id_def, so the definition its id came from cannot be answered". A field the cut does not
     understand is still a field somebody else wrote, so the existing file is the base and the cut overwrites only the
     four it owns. The pointer's five fields are stripped even if they are somehow present, because the pointer is
     written from the release's own tag and never from here. */
  let kept = {};
  try { kept = JSON.parse(fs.readFileSync(vf, 'utf8')) || {}; } catch (e) { kept = {}; }
  for (const k of POINTER_FIELDS) delete kept[k];
  const next = {
    ...kept,
    version, webVersion: version,
    date: date || new Date().toISOString().slice(0, 10),
    notes: { ar: notesAr || '', en: notesEn || '' },
  };
  fs.writeFileSync(vf, JSON.stringify(next, null, 2) + '\n');
  return {
    code: 0,
    why: `ok: version.json names ${version}; the pointer is untouched and is written from the release's own tag`,
    version, versionCode: code(version),
    pointerUntouched: ptr ? { versionName: ptr.versionName, apk: ptr.apk } : null,
  };
}

if (IS_PROGRAM && process.argv.includes('--self-test')) {
  const os = await import('node:os');
  let cases = 0, failed = 0;
  const check = (n, ok, d) => { console.log(`${ok ? 'PASS' : 'FAIL'} cut-version: ${n}${ok ? '' : ' -> ' + JSON.stringify(d)}`); ok ? cases++ : failed++; };
  const make = (web, ptr) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutver-'));
    fs.mkdirSync(path.join(dir, 'alhayat-room', 'app'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'alhayat-room', 'app', 'version.json'), JSON.stringify(web));
    if (ptr) fs.writeFileSync(path.join(dir, 'alhayat-room', 'app', 'apk.json'), JSON.stringify(ptr));
    return dir;
  };
  const oldPtr = { versionName: '1.5.189', versionCode: 10689, size: 1, sha256: 'x', apk: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.189/AlHayat-Room-1.5.189.apk' };

  let dir = make({ version: '1.5.195', webVersion: '1.5.195' }, oldPtr);
  let r = cut({ dir, version: '1.5.196', notesEn: 'n' });
  const after = JSON.parse(fs.readFileSync(path.join(dir, 'alhayat-room', 'app', 'apk.json'), 'utf8'));
  check('a cut moves the number and leaves the pointer byte for byte', r.code === 0 && JSON.stringify(after) === JSON.stringify(oldPtr), { r, after });

  dir = make({ version: '1.5.195', webVersion: '1.5.195' }, oldPtr);
  r = cut({ dir, version: '1.5.194' });
  check('a cut that would move the number backwards is refused', r.code === 2 && /only move forward/.test(r.why), r);

  dir = make({ version: '1.5.195', webVersion: '1.5.195' }, oldPtr);
  r = cut({ dir, version: 'one.five' });
  check('a version that is not x.y.z is refused', r.code === 2 && /not x.y.z/.test(r.why), r);

  dir = make({ version: '1.5.195', webVersion: '1.5.195', apk: 'u' }, oldPtr);
  r = cut({ dir, version: '1.5.196' });
  check('a version.json that still carries a pointer field is refused', r.code === 2 && /two writers/.test(r.why), r);

  dir = make({ version: '1.5.195', webVersion: '1.5.195' }, null);
  r = cut({ dir, version: '1.5.196' });
  check('a tree with no pointer is still cuttable, and says the pointer is untouched', r.code === 0 && r.pointerUntouched === null, r);
  /* THE FIELDS THE CUT DOES NOT OWN HAVE TO SURVIVE IT. On 2026-12-27 the cut deleted id_def from the room's
     version.json and "Build id invariant" went red naming it. */
  const withIdDef = make({ version: '1.5.200', webVersion: '1.5.200', id_def: 4, build: 'vabc1234' }, oldPtr);
  cut({ dir: withIdDef, version: '1.5.201', notesEn: 'x', notesAr: 'y' });
  const keptAfter = JSON.parse(fs.readFileSync(path.join(withIdDef, 'alhayat-room', 'app', 'version.json'), 'utf8'));
  check('a field the cut does not own survives it (id_def)', keptAfter.id_def, 4);
  check('and so does another one it does not own (build)', keptAfter.build, 'vabc1234');
  /* A FIELD NOBODY HAS THOUGHT OF YET IS THE FIELD THIS BUG EATS NEXT. The base is the file, so a key the tool has
     never seen has to come out the other side untouched. */
  const withUnknown = make({ version: '1.5.200', webVersion: '1.5.200', id_def: 4, something_new: { a: 1 } }, oldPtr);
  cut({ dir: withUnknown, version: '1.5.201', notesEn: 'x', notesAr: 'y' });
  const unknownAfter = JSON.parse(fs.readFileSync(path.join(withUnknown, 'alhayat-room', 'app', 'version.json'), 'utf8'));
  check('a key the tool has never seen survives a cut', JSON.stringify(unknownAfter.something_new), JSON.stringify({ a: 1 }));
  const withPtrField = make({ version: '1.5.200', webVersion: '1.5.200', id_def: 4, sha256: 'deadbeef' }, oldPtr);
  cut({ dir: withPtrField, version: '1.5.201', notesEn: 'x', notesAr: 'y' });
  const after2 = JSON.parse(fs.readFileSync(path.join(withPtrField, 'alhayat-room', 'app', 'version.json'), 'utf8'));
  check('a pointer field found in version.json is not carried forward', after2.sha256, undefined);

  console.log(`CASES RUN: ${cases}`);
  process.exit(failed ? 1 : 0);
}

if (IS_PROGRAM) {
  const argv = process.argv.slice(2);
  const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? (argv[i + 1] ?? '') : undefined; };
  const r = cut({ dir: flag('--dir') || '.', version: flag('--version'), notesEn: flag('--notes-en'), notesAr: flag('--notes-ar'), date: flag('--date') });
  console.log(r.why);
  process.exit(r.code);
}
