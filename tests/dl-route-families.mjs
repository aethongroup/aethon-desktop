// The pair that shipped wrong: /version/orion/windows answered "0.3.4" with a file named
// ORION-Simulator, because ORION's desktop family was the Simulator's tag family. A client asking
// "is there a newer ORION" was told yes and handed a different program.
//
// These tests ask the worker itself against a stubbed release feed, so what is judged is the
// resolver, not GitHub's uptime or the order releases happen to be published in.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SRC = 'tools/release/datum-dl-worker/worker.js';

const rel = (tag, assets, at) => ({ tag_name: tag, html_url: 'https://example.invalid/' + tag, draft: false, prerelease: false, published_at: at, assets: assets.map((name) => ({ name, size: 1 })) });

const RELEASES = [
  // The Simulator is its own product and its tags must never satisfy an ORION route.
  rel('orion-sim-v0.3.4', ['ORION-Simulator-0.3.4-x64.exe'], '2026-12-05T00:00:00Z'),
  rel('orion-android-v0.5.1', ['ORION-Android-0.5.1-release.apk'], '2026-12-08T00:00:00Z'),
  rel('lucid-android-v1.9.70', ['LUCID-1.9.70-release.apk'], '2026-12-08T10:15:00Z'),
  rel('lucid-android-v1.9.78', ['LUCID-1.9.78-release.apk'], '2026-12-08T12:00:00Z'),
  rel('forge-desktop-v1.0.17', ['FORGE-Setup.exe'], '2026-12-08T09:00:00Z'),
  // A draft and a prerelease must be invisible to every route.
  { ...rel('lucid-android-v9.9.9', ['LUCID-9.9.9-release.apk'], '2026-12-08T13:00:00Z'), draft: true },
  { ...rel('orion-android-v9.9.9', ['ORION-Android-9.9.9-release.apk'], '2026-12-08T13:30:00Z'), prerelease: true },
];

globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (u.hostname !== 'api.github.com') return json({ message: 'not stubbed: ' + u.href }, 500);
  if (u.pathname.endsWith('/releases')) {
    const page = Number(u.searchParams.get('page') || '1');
    return json(page === 1 ? RELEASES : []);
  }
  if (u.pathname.includes('/git/matching-refs/tags/')) {
    const prefix = decodeURIComponent(u.pathname.split('/git/matching-refs/tags/')[1]);
    return json(RELEASES.filter((r) => r.tag_name.startsWith(prefix)).map((r) => ({ ref: 'refs/tags/' + r.tag_name })));
  }
  if (u.pathname.includes('/releases/tags/')) {
    const tag = decodeURIComponent(u.pathname.split('/releases/tags/')[1]);
    const r = RELEASES.find((x) => x.tag_name === tag);
    return r ? json(r) : json({ message: 'Not Found' }, 404);
  }
  return json({ message: 'not stubbed: ' + u.href }, 500);
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-worker-under-test-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const mod = await import('file://' + tmp);
const worker = mod.default;
const { familyMatch } = mod;

const ORIGIN = 'https://dl.example.invalid';
let failures = 0;
const ok = (cond, what, detail) => {
  if (cond) { console.log('PASS: ' + what); return; }
  failures++;
  console.log('FAIL: ' + what + (detail === undefined ? '' : ' -- ' + detail));
};
const ask = async (p) => {
  const res = await worker.fetch(new Request(ORIGIN + p), {}, { waitUntil() {} });
  const body = await res.text();
  return { status: res.status, location: res.headers.get('location') || '', body, json: (() => { try { return JSON.parse(body); } catch { return null; } })() };
};

// The boundary itself, unit by unit, because it is the rule that keeps the products apart.
ok(familyMatch('orion-sim-v0.3.4', 'orion') === false, "the family 'orion' does not claim the tag orion-sim-v0.3.4");
ok(familyMatch('orion-sim-v0.3.4', 'orion-sim-v') === true, 'the Simulator family claims its own tag');
ok(familyMatch('forge-desktop-v1.0.17', 'forge-desktop-v') === true, 'a version right after a family name still matches');
ok(familyMatch('sentrix-v2.2.13', 'sentrix-v') === true, 'sentrix-v matches its own tag');
ok(familyMatch('sentrix-android-v2.2.15', 'sentrix-v') === false, 'sentrix-v does not claim a sentrix-android tag');

// The route an ORION client asks for its update check.
const orionWin = await ask('/version/orion/windows');
ok(orionWin.status === 404, '/version/orion/windows answers 404, not a build of another product', orionWin.status + ' ' + orionWin.body.slice(0, 120));
ok(!/orion-sim|Simulator/i.test(orionWin.body), '/version/orion/windows names neither the Simulator nor its tag', orionWin.body.slice(0, 160));
const orionLatest = await ask('/latest/orion/windows');
ok(orionLatest.status === 404, '/latest/orion/windows is an honest 404', orionLatest.status + ' ' + orionLatest.location);
ok(!/orion-sim/i.test(orionLatest.location), '/latest/orion/windows never redirects into orion-sim', orionLatest.location);

// The Simulator keeps a route under its own name.
const simWin = await ask('/latest/orion-sim/windows');
ok(simWin.status === 302 && /orion-sim-v0\.3\.4/.test(simWin.location), '/latest/orion-sim/windows still reaches the Simulator', simWin.status + ' ' + simWin.location);

// Everything that worked before still works, and drafts and prereleases stay invisible.
const lucid = await ask('/version/lucid/android');
ok(lucid.status === 200 && lucid.json && lucid.json.version === '1.9.78', '/version/lucid/android offers the newest published build', JSON.stringify(lucid.json && lucid.json.version));
ok(!/9\.9\.9/.test(lucid.body), 'a draft and a prerelease are not offered', lucid.body.slice(0, 160));
const forge = await ask('/version/forge/windows');
ok(forge.status === 200 && forge.json && forge.json.version === '1.0.17', '/version/forge/windows still resolves', JSON.stringify(forge.json && forge.json.version));

// The table an in-app updater reads all at once.
const versions = await ask('/dl/versions');
ok(versions.status === 200, '/dl/versions answers 200', versions.status + ' ' + versions.body.slice(0, 120));
const table = versions.json && versions.json.products ? versions.json.products : {};
ok(table.orion && !table.orion.windows, '/dl/versions has no Windows entry for ORION', JSON.stringify(table.orion));
ok(!JSON.stringify(table).includes('orion-sim'), '/dl/versions offers the Simulator to nobody', JSON.stringify(table).slice(0, 200));

fs.unlinkSync(tmp);
console.log(failures ? '\n' + failures + ' FAILED' : '\nall download-route family checks passed');
process.exit(failures ? 1 : 0);
