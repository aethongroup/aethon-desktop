#!/usr/bin/env node
// What an Android cut must refuse BEFORE it builds anything.
//
// Two failures on 2026-12-20, both silent until they were expensive:
//   1. Three cuts in a row ran a tree that predated the split of version.json into a web number and an APK
//      pointer, so they rewrote the old file and collided on every push. A cut on the wrong tree should say so
//      at the top, not discover it at the push.
//   2. A stale deploy dispatching late could write a pointer whose versionCode is LOWER than the one the host is
//      already serving, and a phone would then be offered an older build as an update. Nobody sees that: the
//      release looks new, the pointer looks written, and the route moves backwards.
//
// USAGE
//   node tools/release/cut-preflight.mjs --version-file <version.json> --pointer <apk.json> \
//        [--served <json|file>] [--self-test]
// EXIT: 0 may build, 2 refused (named), 3 could not look.
import fs from 'node:fs';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? (argv[i + 1] ?? '') : undefined; };
const has = (n) => argv.includes(n);

const enc = (v) => { const m = /^([0-9]+)\.([0-9]+)\.([0-9]+)$/.exec(String(v || '')); return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : null; };
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

export function preflight({ versionFile, pointer, served }) {
  const web = readJson(versionFile);
  if (!web) return { code: 3, why: `COULD-NOT-RUN: ${versionFile} is not readable JSON, so this cut cannot say what it would build.` };
  const ptr = readJson(pointer);
  if (!ptr) return { code: 2, why: `REFUSED: ${pointer} is not in this tree. This tree predates the split of the web number from the APK pointer (2026-12-20), so a cut here would write the old version.json and collide on every push. Build from the commit the site deployed, not from an older one.` };
  if ('versionCode' in web || 'sha256' in web || 'apk' in web)
    return { code: 2, why: `REFUSED: ${versionFile} carries APK pointer fields (${['versionCode', 'sha256', 'apk'].filter((k) => k in web).join(', ')}), so this tree still has two writers for one fact. The pointer belongs in ${pointer}.` };

  /* A POINTER THAT NAMES TWO VERSIONS IS REFUSED BEFORE ANYTHING IS BUILT. This is the state the cut itself used
   * to write on 2026-12-25 - versionName moved to the new number and the apk URL left on the old release - and the
   * site then offered a phone a version it could not download. The pointer check catches it after the fact; this
   * stops the cut that would build on top of it. */
  if (ptr.apk && ptr.versionName) {
    const m = /\/releases\/download\/([^/]+)\/([^/]+)$/.exec(String(ptr.apk));
    const t = m ? /-v(\d+\.\d+\.\d+)$/.exec(m[1]) : null;
    const urlV = t ? t[1] : null;
    if (!urlV) return { code: 2, why: `REFUSED: ${pointer} names an apk URL whose version cannot be read (${ptr.apk}), so this tree offers a package nobody can name.` };
    if (urlV !== ptr.versionName) return { code: 2, why: `REFUSED: ${pointer} names versionName ${ptr.versionName} and an apk URL for ${urlV}. The site would offer ${ptr.versionName} and hand out the ${urlV} file. Nothing was built.` };
  }

  const want = enc(web.webVersion || web.version);
  if (want === null) return { code: 3, why: `COULD-NOT-RUN: ${versionFile} names ${JSON.stringify(web.webVersion || web.version)}, which is not x.y.z, so the code this cut would write cannot be derived.` };

  if (served) {
    const have = Number(served.versionCode || 0);
    /* EQUAL IS NOT A REFUSAL, IT IS NOTHING TO DO. A deploy dispatches the cut for the version it just served, so
     * the second deploy of the same version asks for a code the host already carries - and this refused it,
     * which reddened the publish run 50948871129 at exit 2 with "the host already serves 10562". Nothing was
     * wrong: the phone already had that build. Only a cut that would write a LOWER code than the host carries
     * is a backwards move, and that is what stays refused. */
    if (Number.isFinite(have) && have > 0 && want === have)
      return { code: 0, want, why: `nothing to do: the host already serves versionCode ${have}, which is what this cut would write (from ${web.webVersion || web.version}). No phone is offered anything, and nothing is rebuilt.` };
    if (Number.isFinite(have) && have > 0 && want < have)
      return { code: 2, why: `REFUSED: this cut would write versionCode ${want} (from ${web.webVersion || web.version}) and the host already serves ${have}. A pointer may only move forward: writing this would offer a phone an older build as an update. Nothing was built.` };
  }
  return { code: 0, want, why: `ok: this cut would write versionCode ${want} (from ${web.webVersion || web.version})${served ? `, ahead of the ${Number(served.versionCode || 0)} the host serves` : ''}` };
}

if (has('--self-test')) {
  const os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutpre-'));
  const w = (n, o) => { const p = path.join(dir, n); fs.writeFileSync(p, JSON.stringify(o)); return p; };
  let cases = 0, failed = 0;
  const check = (n, ok, d) => { console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${n}${ok ? '' : ' -> ' + JSON.stringify(d)}`); ok ? cases++ : failed++; };

  const split = w('web.json', { version: '1.5.45', webVersion: '1.5.45' });
  const URL44 = 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.44/AlHayat-Room-1.5.44.apk';
  const ptr = w('apk.json', { version: '1.5.45', versionName: '1.5.44', versionCode: 10544, size: 1, sha256: 'x', apk: URL44 });
  let r = preflight({ versionFile: split, pointer: ptr, served: { versionCode: 10544 } });
  check('a split tree ahead of the served pointer may build', r.code === 0 && r.want === 10545, r);

  r = preflight({ versionFile: split, pointer: path.join(dir, 'absent.json'), served: { versionCode: 10544 } });
  check('a tree with no pointer file is refused before building', r.code === 2 && /predates the split/.test(r.why), r);

  const old = w('old.json', { version: '1.5.45', webVersion: '1.5.45', versionCode: 10544, sha256: 'x', apk: 'u' });
  r = preflight({ versionFile: old, pointer: ptr, served: { versionCode: 10544 } });
  check('a version.json that still carries pointer fields is refused', r.code === 2 && /two writers/.test(r.why), r);

  r = preflight({ versionFile: split, pointer: ptr, served: { versionCode: 10545 } });
  check('a second deploy of the same version has nothing to cut and is not a failure', r.code === 0 && /nothing to do/.test(r.why), r);

  const ahead = w('ahead.json', { version: '1.5.44', webVersion: '1.5.44' });
  r = preflight({ versionFile: ahead, pointer: ptr, served: { versionCode: 10545 } });
  check('a pointer that would move the route backwards is refused', r.code === 2 && /only move forward/.test(r.why), r);

  r = preflight({ versionFile: split, pointer: ptr, served: { versionCode: 10546 } });
  check('an older tree dispatched late is refused rather than published', r.code === 2 && /already serves 10546/.test(r.why), r);

  r = preflight({ versionFile: path.join(dir, 'nope.json'), pointer: ptr });
  check('an unreadable version file is COULD-NOT-RUN, not a pass', r.code === 3, r);

  fs.rmSync(dir, { recursive: true, force: true });
  /* THE STATE THE CUT ITSELF WROTE THREE TIMES ON 2026-12-25: versionName moved, the URL stayed. */
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cutpre-two-'));
  const w2 = (n, o) => { const p = path.join(dir2, n); fs.writeFileSync(p, JSON.stringify(o)); return p; };
  const split2 = w2('v-two.json', { version: '1.5.196', webVersion: '1.5.196' });
  const ptr2 = w2('apk-two.json', { versionName: '1.5.196', versionCode: 10696, size: 1, sha256: 'x',
    apk: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.189/AlHayat-Room-1.5.189.apk' });
  r = preflight({ versionFile: split2, pointer: ptr2, served: { versionCode: 10695 } });
  check('a pointer that names two versions is refused before building', r.code === 2 && /names versionName 1\.5\.196 and an apk URL for 1\.5\.189/.test(r.why), r);

  console.log(`CASES RUN: ${cases}`);
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const vf = flag('--version-file'), pt = flag('--pointer'), sv = flag('--served');
  if (!vf || !pt) { console.error('usage: cut-preflight.mjs --version-file <f> --pointer <f> [--served <json|file>] [--self-test]'); process.exit(3); }
  let served = null;
  if (sv) { served = fs.existsSync(sv) ? readJson(sv) : (() => { try { return JSON.parse(sv); } catch { return null; } })(); }
  const r = preflight({ versionFile: vf, pointer: pt, served });
  console.log(r.why);
  process.exit(r.code);
}
