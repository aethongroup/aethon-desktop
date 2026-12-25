// Both directions for tools/release/check-apk-pointer.mjs, because a check that only ever fails is a wall and a check
// that only ever passes is a comment.
//
// The failing case is the exact shape of 263060b4d ("cut 1.5.182"), which shipped on 2026-12-25: versionName moved to
// 1.5.183 while the apk URL stayed on the 1.5.182 release. The site then offered an update and handed out the old file.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.resolve(process.env.APK_POINTER_SCRIPT || 'tools/release/check-apk-pointer.mjs');
const cases = [
  {
    name: 'agree',
    doc: { versionName: '1.5.183', versionCode: 10683, sha256: 'a'.repeat(64),
           apk: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.183/AlHayat-Room-1.5.183.apk' },
    code: 0, want: 'ok: alhayat-room/app/apk.json offers 1.5.183', args: ['--version-only'],
  },
  {
    // 263060b4d, byte for byte in the fields that mattered
    name: 'version-moved-url-not',
    doc: { versionName: '1.5.183', versionCode: 10683, sha256: 'a'.repeat(64),
           apk: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.182/AlHayat-Room-1.5.182.apk' },
    code: 1, want: 'versionName is 1.5.183 and the apk URL is alhayat-room-android-v1.5.182', args: ['--version-only'],
  },
  {
    // the second half must never pass silently: no network here, so it is COULD-NOT-RUN, not ok
    name: 'digest-unmeasured',
    doc: { versionName: '1.5.183', versionCode: 10683,
           apk: 'https://github.com/aethongroup/aethon-desktop/releases/download/alhayat-room-android-v1.5.183/AlHayat-Room-1.5.183.apk' },
    code: 3, want: 'COULD-NOT-RUN: alhayat-room/app/apk.json carries no apk URL or no sha256',
  },
];

let failed = 0;
for (const c of cases) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `apkptr-${c.name}-`));
  fs.mkdirSync(path.join(dir, 'alhayat-room', 'app'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'alhayat-room', 'app', 'apk.json'), JSON.stringify(c.doc, null, 2));
  let out = '', code = 0;
  try {
    out = execFileSync('node', [SCRIPT, '--dir', dir, ...(c.args || [])], { encoding: 'utf8' });
  } catch (e) { code = e.status ?? 1; out = String(e.stdout || '') + String(e.stderr || ''); }
  const ok = code === c.code && out.includes(c.want);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${c.name}: exit ${code} (wanted ${c.code}), ${out.includes(c.want) ? 'said' : 'MISSING'}: ${c.want}`);
  if (!ok) console.log(out.split('\n').map((l) => '    ' + l).join('\n'));
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} case(s) failed` : `\nall ${cases.length} cases behaved: one agreement, one disagreement named with both versions, one could-not-measure`);
process.exit(failed ? 1 : 0);
