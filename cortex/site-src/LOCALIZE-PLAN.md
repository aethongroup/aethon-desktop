# v5.49 localization plan (new screens, 98 languages)

State: /tmp/merge = merged CORTEX v5.48, built (public/app.js 845 KB, md5 c9d93a18a33d10511fa13c609610ad36), tested, packaged to /downloads/omniverse/cortex-web-v5.48-local.tgz.
Server for tests: `cd /tmp/merge && (python3 -m http.server 8765 -d public >/dev/null 2>&1 & echo $! > /tmp/srv.pid); sleep 1; timeout N node X.mjs; kill $(cat /tmp/srv.pid)`
Rebuild: `cd /tmp/merge && node build.mjs`  (node_modules already merged from /tmp/omni)

## Files with hardcoded user-visible English (wrap in t(), add `import { t } from '../i18n.js';`)
Counts of candidate literals:
- src/apps/cloud-sync.js 136  (biggest: cloud account, devices, sessions, approvals, auditor shares)
- src/apps/developer-accounts.js 22 (incl. two prompt() strings)
- src/apps/marketplace.js 22
- src/apps/developer.js 19
- src/apps/packages.js 15
- src/apps/runtime.js 13
- src/apps/network.js 11
- src/system-control.js 12
- src/app-runtime.js 4
- src/package-manager.js 2
- src/memory.js 1
- src/windows.js 2

## Rules
- Inside template literals use ${t('...')} for text nodes and placeholder="${t('...')}".
- No apostrophes inside t('...') single quotes; use a double-quoted key or rephrase.
- Keep code fragments, ids, sample JSON, `https://api.example.com`, `my-first-app`, `src/main.js` untranslated.
- Interpolated notices (e.g. `${p.name} installed.`) become template strings with placeholders that the extractor understands: use t('...') around the static parts, or add keys with {0} style placeholders and check placeholder parity.
- After edits: `node scripts/extract.mjs` then `node scripts/translate.mjs 280` (adds only missing keys), then `python3 langcheck.py` (expect 0 hard gaps).

## Verify
1. node build.mjs
2. sw2.mjs (26 apps, 0 errors), csp2.mjs, menu.mjs, brow.mjs, gest.mjs
3. AR screenshots of each new screen (shots.mjs pattern) and read them visually: no English text, no RTL punctuation artifacts like ".No submissions yet".
4. Re-run langpass.mjs for a sample of languages (ar, he, fa, ur, de, fr, es, ru, zh-CN, ja) and report which were checked.

## Then
- Repackage as v5.49 tgz + zip, update /downloads/cortex-diff-v5.48.md or add v5.49 notes, report to parent.
- Release hold still in force: no deploy, no public release.

## STATUS as of Dec 4 21:38 (v5.49 in progress, /tmp/merge)
DONE (wrapped in t(), keys extracted, 98 languages 0 hard gaps, build + sw2 26 apps 0 errors, AR render checked):
- src/apps/developer.js, packages.js, network.js, runtime.js, developer-accounts.js, marketplace.js
- 125 new keys translated into all 97 non-English languages; langcheck.py: 0 gaps (i18n-src.json now 723 keys).

REMAINING (still hardcoded English):
- src/apps/cloud-sync.js (136 strings: cloud account, devices, sessions, approvals, auditor shares)
- src/system-control.js (12), src/app-runtime.js (4), src/windows.js (2), src/memory.js (1)
- Data-level strings: package catalog names/descriptions in src/package-manager.js render English ("Notes", "lightweight notes package", "Weather", "weather dashboard") because t(p.name) has no key. Add them as keys (extract only sees t('literal'), so add an explicit extras list in scripts/extract.mjs).
- network-manager history event labels (e.g. "initialized") render raw; map event types to t() labels.
- src/apps/runtime.js sample textarea content stays code (intentional).

Next run: finish those, rebuild, re-run extract+translate+langcheck, run sw2/csp2/menu/brow/gest, AR screenshots of every new screen (check no Latin words except CORTEX/HTML/iframe/technical), then repackage v5.49 and report.
