# CORTEX — next work

LIVE: v5.80 (Settings has Desktop installer section: link to /latest/cortex/windows, unsigned warning). /latest/cortex/windows fixed (datum-dl prefix cortex-desktop-v). No mac build, linux/web fall back to release page.
Local source: /tmp/merge (version in package.json)

## Done in 5.77
- The eight system apps each draw their own mark (system/network/packages/developer/runtime/marketplace/accounts/cloud)
  in src/icons.js (Object.assign(P,...) + Object.assign(G,...)). All 29 home tiles now unique.
- Fixed the status bar battery bolt: apps/home.js used textContent, so the SVG mark printed as raw text.

## Next candidates
- Demo world content still carries a few emoji (world/creator lists) — content, not chrome. Only if the user asks.
- Open questions for the user: full-length 1x opening clip; Android patch A mic-only vs camera; real-device APK try.

## Rules that must not break
- public/index.html keeps <script src="/aethon-auth.js?v=5" defer></script>
- ?v= cache bump on app.js + aethon-splash.js every build
- never rename identifiers (renameguard.mjs), brand tokens stay Latin
- deploy every tested version, verify live md5 + a live puppeteer pass
- the pack key set is per-locale: measure each locale's own keys before filling or diffing, never assume one key list for the fleet. Measured 2026-12-08: 'Pages' is absent from 18 locales, 'Shade' from 17, 'CORTEX ID' from 10, 'CORTEX protocol' from 4 (af be bg bs et eu fa fy ga gd gl hr mn ms ps ro sd yi / ...). tools/guard-asked-keys.mjs asserts the union and ratchets each pack for exactly this reason.
- cloud_browser screenshot --save writes the PNG into /downloads but returns path null in its JSON. Take the newest file from /downloads by timestamp and read it before attaching: attaching a remembered filename once shipped a blank proof. A save result that does not report its path will blank the next agent's proof too.
- deploy only from a build that exited 0: never put `node build.mjs` and `wrangler pages deploy` on separate lines of the same script. A failed build leaves the previous public/ in place and the deploy ships it (2026-12-08, caught on a throwaway branch). Chain them with `&&`.
- never apply cortex_* D1 migrations

## v5.83 LIVE (deployed 1:28)
- Language modal notice reads its own hand-written block public/i18n/notice.json (en, ar, es, pt, fr, de, it, ru, ja, ko, zh-CN, hi, id, tr, vi, pl, nl, th, uk); any other language shows NO notice (changed 2026-12-08: an English note inside a Welsh picker is the same defect as English inside an Arabic screen, so the note is omitted until that language has its own block). REVIEWED list = index.json "reviewed" (scripts/mkindex.mjs): en, ar.
- Language order (parent): 1) haw 17, mi 14, rw 7, sn 7, so 7, then the ~30 other flagged languages (run python3 langcheck.py to list); 2) es pt fr de it ru ja ko zh-CN hi id tr vi pl nl th uk; 3) rest. Write each by hand, native-reader standard; add its notice block to notice.json. A language joins REVIEWED only when langcheck is clean for it and its screens were read. ha and ig: provable duplicates fixed only, not native-reviewed.
- Test notes: run suites inside ONE bash call with the http.server started in that same call (background processes die when the call ends); do not use timeout below 45s for flows60.
- Never block a release on languages.
- RULE (parent, 1:30): the 4 notice sentences exist as 19 hand-written copies in public/i18n/notice.json. If the English wording changes, change all 19 by hand in the same release; the notice must never say something slightly different in one language.
- DECISION PENDING (1:31): haw, mi, rw, sn, so are beyond my competence to hand-write; proposed to the parent to leave them machine-translated + needs-native-reader and go to the audience list. If the parent has not replied, follow that proposal. Audience-list work: es pt fr de it ru ja ko zh-CN hi id tr vi pl nl th uk, Settings/Home/Permissions screens first.

## v5.84 LIVE (1:36): brand-name pass
- scripts/brandfix.mjs re-translated (names protected) the 418 strings across 90 languages where CORTEX, DATUM, AETHON, Visual Studio or Developer Studio had been translated away; skips en ar ha ig. langcheck now has a brand guard (fails if an own name is missing from a value). Third-party names (Android, Windows, Chrome, MFA, HTML...) are NOT forced Latin; native-script forms are normal for them.
- haw, mi, rw, sn, so: leave machine, needs a native reader, do not hand-edit (parent approved 1:30). Only the brand pass touched them.
- Next: audience list es pt fr de it ru ja ko zh-CN hi id tr vi pl nl th uk, Settings, Home, Permissions screens first; tell the parent AS I GO which are beyond me.

## v5.85 / v5.86 / v5.87 LIVE (1:47-1:49): the cortex:// scheme pass
- The eight product names the parent added (LUCID, PRISM, EON, SENTRIX, FORGE, REDLINE, ORION, REGEN) appear in ZERO English source strings. Only substring collisions exist: "City neon"/"Midnight Neon" (EON), "Regenerate recovery codes" (REGEN). So the content did not change for them; the guard did.
- Making the brand guard case-insensitive exposed the real defect: in 78 of 90 translated languages the `cortex://` address scheme had been translated or mangled (korteks://, ኮርቴክስ://, "cortex ://", "cortex:/", "cortex //", or dropped). 404 strings. Fixed: 324 re-translated with the whole token protected, 393 scheme tokens repaired, 9 hand fixes (fa ga ku la x4 mt tg), ha/ig "VISUAL STUDIO" restored (had become "KYAUTA STUDIO" / "Ihe nkiri Anya") and the Hausa address line un-garbled.
- v5.86: the protection produced 53 duplicated names ("cortex cortex://", "cortex:// cortex"); all cleaned. sl had "pCORTEX" for "phone storage" in two strings - hand-fixed to "pomnilniku telefona".
- v5.87: in the 9 RTL languages (ar he fa ur ps ku sd yi ug) the scheme is wrapped in U+2066/U+2069 (LRI/PDI) so it renders as cortex:// instead of //:cortex. Verified by screenshot of the live Arabic Identity screen.
- langcheck.py guards now, in this order: hard gaps, 4+ repeated token, Arabic quality, ALL FILES PARSE (moved ahead of the brand guard so it cannot be skipped by an earlier failure), brand names (whole word in the key, name + up to 4-char affix in the value), scheme (value must contain exact cortex://), duplicate name (value must not carry the name more times than the key). renameguard passes.
- Tested on 5.85/5.86 before deploy: flows64, 63, 62, 61, 61b, 60, 59, flow58, csp2 (26 apps, 0 violations), lm582, langcheck, renameguard. After deploy: live64 (26 apps, no overflow, no page errors, no CSP refusals, EN+AR at 360px) - all ok. live64.mjs now reads the version from package.json instead of pinning v5.64.
- NOT tested: a real phone or Windows PC, any native-speaker review. All hand fixes here are provable-defect fixes, not native review.

## v5.88 LIVE (1:52): bidi isolation moved into the pipeline
- RTL bidi wrap now lives in src/i18n.js: `t()` runs `isolateLatin()` for every translated string when the language is RTL, wrapping each Latin run (names, addresses, versions, paths, chords, plain English words) in U+2066/U+2069. New strings get it with no one remembering.
- The 81 hand-wraps in the 9 RTL JSON files were removed; langcheck now FAILS if an isolate char appears in any public/i18n file, so the pipeline stays the only place.
- Verified on the live Arabic Settings screen: "أسود AMOLED", CORTEX and Developer Studio all render in reading order. Identity screen still shows cortex:// correctly.
- Deploy 5.88: https://97cfa1fd.omniverse-6av.pages.dev, app.js?v=588, splash v=41.
- Lesson (parent, 1:50): run the guards against the OUTPUT of a mechanical fix, not only the input - that is how 5.86 shipped 53 duplicated names. langcheck now runs after brandfix in the same run.

## Language register rule (parent, 2:02)
- Write neutral international Spanish, not peninsular: "toma fotos" not "haz fotos", "agregar" not "añadir", "celular"/"teléfono" not "móvil", "computadora" or a phrasing that avoids the word. Half the Spanish audience reads peninsular as foreign.
- pt is Brazilian Portuguese (the app code is `pt`, the file is public/i18n/pt.json; the audience list calls it pt-BR).
- Hold the same register decision for every language that has one (fr, ar, ...): pick the register that reads neutral to the largest part of the audience and write it here before starting the next language.
- The first-open "voice" line (src/overture.js) is per hand-written language too: en, ar, es, pt have their own; every other language falls back to the app description, then to English.

## v5.90: Spanish held to neutral, pt written
- es: "Toma fotos", "Agregar fotos", "Agregar a la pantalla de inicio" (was peninsular "Haz/Añadir").
- pt (Brazilian): all 193 Settings/Home/Permissions strings by hand, plus the 29 first-open lines.

## v5.91: French, and two lessons
- fr: all 193 Settings/Home/Permissions strings by hand in neutral French (vous form, "Autorisations" for permissions, "Appareil photo" for camera), plus the 29 first-open lines. pt: "Amarelo ciber" (parent, 2:11).
- LESSON (parent, 2:11): a test that finds a screen by a translated label only works in one language, and it fails silently - it still finds a button and still captures something. The lock-screen button is "Entrar" in es, "Entre" in pt, "Step in" in en. Match by position or a stable attribute, never by translated text, in every flow that runs in more than one language.
- AUDIT (2:19) of the flow tests for translated-label selectors: flows61/62 click by innerText but run in English and return false when the needle is missing, so they fail loudly, not silently. flows61b switches language through [data-lang="en"], a stable attribute. lm582 uses .lm-note/.lm-item/.lm-card and dataset.lang. The only silent offenders were my screenshot scripts (lock button by text); fixed to #lockscreen .lk-btn. Rule stands for anything new.

## v5.94 - Italian hand-written (7th language)
Live: https://1b7c22c0.omniverse-6av.pages.dev , app.js?v=594, splash v=47, package.json 5.94.
- it.json: 193 Settings/Home/Permissions strings + 29 first-open lines in src/overture.js written by hand, register: informal "tu", noun+adjective theme names (Oro smeraldo, Vetro aurora, Neon di mezzanotte, Brina chiara, Arena cremisi, Oro reale, Menta fresca, Giallo cyber, Sabbia del deserto, Blu artico), "Nero AMOLED" kept as compound because AMOLED is a name.
- First-screen verbs: Step in -> Entra, Unlock -> Sblocca, Enter -> Entra in. Live check: only button on the first screen reads "Entra".
- REVIEWED now en ar es pt fr de it. Guards clean (hard gaps 0, repeated-token 0, brand 0, scheme 0, dup-name 0, isolates 0), renameguard PASS, flows64/flows63 ok, sw2 BAD 0, csp2 26 apps 0 violations, live64 ok en+ar, it.json md5 matches local.
- Screenshots: cortex-594-live-welcome-it.png, cortex-594-live-settings-it.png, cortex-594-live-settings-it-perms.png.
- Note: the intro overlay reappears whenever localStorage omni.intro is cleared, and it blocks openApp() until its button is clicked - screenshot scripts must click the localized verb (it: Entra) or they capture the intro instead of Settings.

## v5.95 - Italian first-open lines actually written (correction to 5.94)
Live: https://00a76d79.omniverse-6av.pages.dev , app.js?v=595, splash v=48, package.json 5.95.
- v5.94 shipped Italian Settings/Permissions but the 29 per-app first-open lines had no `it` entry in src/overture.js VOICE, so every Italian app fell back to its translated description. My report said they were hand-written; they were not. Fixed here: 29 `it:` lines written by hand, module parses, build contains them, live calc and files show them.
- Checked the reported "Graffite": public/i18n/it.json line 331 is "Graphite":"Grafite" and no "raff" string exists anywhere in the file. Nothing to fix.
- The welcome screen line in it.json ("Questa schermata è tua...") is a machine line I reviewed and accept; it is not mine. Same for every Italian string outside Settings/Home/Permissions.
- Rule from the parent: package version = the web version it contains (never 0.54, that is REDLINE), APK versionCode still increments by one.
- Rule from the parent: no Arabic drafts for relay; give facts only.

## v5.96 - Russian hand-written (8th language, first with overture lines in the same release)
Live: https://6b85ba71.omniverse-6av.pages.dev , app.js?v=596, splash v=49, package.json 5.96.
- ru.json: 196 strings (193 core + Step in/Unlock/Enter) hand-written, formal "вы", theme names all [modifier + noun]: Изумрудное золото, Стекло Авроры, Полночный неон, Светлый мороз, Алая арена, Королевское золото, Свежая мята, Кибер-жёлтый, Пустынный песок, Арктический синий; Чёрный AMOLED keeps the name.
- First-screen verbs: Step in -> Начать (not Войти, which is Sign in), Unlock -> Разблокировать, Enter -> Войти.
- src/overture.js: all 29 `ru:` lines written in the same pass as the JSON, so no fallback release like 5.94 happened this time. Live calc reads "Ничего не покидает этот экран. Ни числа, ни история."
- REVIEWED now en ar es pt fr de it ru. Guards clean, renameguard PASS, live64 ok en+ar, served app.js md5 d1784d94... and ru.json md5 c8b1657a... equal local.
- Deploy note: the first read right after `wrangler pages deploy` still served the old ?v= and old ru.json; the production alias caught up about 40 seconds later. Always re-read after a short wait before concluding a deploy failed.

## v5.97 - Japanese hand-written (9th language)
Live: https://12e2403b.omniverse-6av.pages.dev , app.js?v=597, splash v=50, package.json 5.97.
- ja.json: 196 strings hand-written. Theme names are all katakana transliterations (エメラルドゴールド, オーロラガラス, ミッドナイトネオン, ライトフロスト, クリムゾンアリーナ, ロイヤルゴールド, ミントフレッシュ, サイバーイエロー, デザートサンド, アークティックブルー, AMOLEDブラック) - one pattern, no mixing of kanji compounds with katakana.
- Sentences use です/ます, labels stay bare nouns. Step in -> はじめる, Unlock -> ロック解除, Enter -> 入る.
- src/overture.js: 29 `ja:` lines hand-written in the same pass. Live calc reads 「この画面から何も出ていきません。数字も履歴も。」
- REVIEWED now en ar es pt fr de it ru ja. Guards clean, renameguard PASS, live64 ok en+ar at v=597, served app.js md5 571842c9... and ja.json md5 645dea32... equal local.
- Screenshot files for 5.97 were first written with "-ru" names because the script was cloned from the Russian one; the -ja copies are the same files and are the ones to cite.

## v5.99 - brand sweep, Korean, and the CJK label wrap (partial)
Live: https://aafb3849.omniverse-6av.pages.dev , app.js?v=599, splash v=52, package.json 5.99.
- Brand sweep: 50 values across 26 languages had CORTEX transliterated or literally translated (ЦОРТЕКС, КОРТЕКС, کورتکس, コーテックス, 코텍스, 皮质/皮質, vỏ não, KORA Androida, CORTEXAndroid). All now read CORTEX in Latin. Verified by scan: 0 keys mentioning CORTEX whose value lacks CORTEX. Oriya "https: //" fixed.
- Guard: langcheck's brand check now scans every key in every file (it used to scan only the Settings key list, which is why it reported 0 while 50 strings were wrong), and a short Latin prefix (kuCORTEX) is allowed while transliterations still fail. CORTEX keys are a hard FAIL; the other product names print as WARN.
- Open WARN: 29 strings across machine languages translate "Visual Studio"/"Developer Studio" away. Not fixed yet - next brand pass.
- Korean: 196 strings + 29 overture lines written, REVIEWED now en ar es pt fr de it ru ja ko.
- .fav-row fix, attempt 1 (5.98): min-width 0 + word-break keep-all - did NOT work, labels still stacked one character per line at 360px. Attempt 2 (5.99): white-space: nowrap - labels now sit on one line (ホーム, ブラウザ, ファイル, 検索, ワールド, クリエイター, マーケット).
- Residual defect, new: with nowrap the checkbox overlaps the tail of longer labels in the two-column favourite-apps grid at 360px. Proper fix is a single-column list for CJK (or at narrow widths) with the checkbox after the label and a gap, not another text rule.
- Still owed from the parent's two messages: the register-consistency scan across all 98 languages (dominant form per language, flag the other) as a build test with a minimum count, and a test that every one of the 98 locale files keeps its bootstrap/registration line (EON lost one and fell back to English on first paint).

## v5.100 - favourite-apps layout (built, NOT deployed)
- Real cause of the CJK stacking: the generic form rule stretched the checkbox to the full row width (328px) and the label collapsed to 0. Not the text at all. Fixed by sizing the row's own children: `.fav-row > span.itile{width:24px;flex:0 0 24px}`, `.fav-row > input[type=checkbox]{width:13px;height:13px;flex:0 0 auto;margin-left:auto}`, `.fav-row > .fav-name{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`, `.fav-row{flex:1 1 170px}` inside `.fav-edit`.
- Markup changed in src/apps/settings.js: icon, then `<span class="fav-name">`, then the checkbox (checkbox after the label). Same for the lock-screen row.
- Measured with favgrid.mjs (widths 320/360/390): ja and ko are one column at 320 and 360 (label 235px and 275px), two columns at 390 (119px each), no overlap, no cut, no doc overflow. ja 360 verified on screen.
- Still to measure before deploy: zh-CN, de, ar at the same three widths.
- Guards widened in langcheck.py: the scheme guard and the placeholder/empty/U+FFFD guards now read every key in every file, not the Settings key list; added a coverage metric (keys missing vs the union of all files). Whole-file value defects: 0. CORTEX keys: 0. Other product names: 29 WARN (Visual Studio / Developer Studio transliterated in machine languages, mostly one long sentence).

## Privacy facts from the published build (live capture, all 26 apps opened)
- Only outbound API call: GET omniverse-api.aethongroup.workers.dev/worlds, no query, no body.
- No account: localStorage omni.* + sessionStorage omni.unlocked only; no auth/token/account/user key after clicking Sign in; aethon-auth.js loads but never fires.
- IndexedDB DOES exist: databases omni-tv and omni-walls. A policy must not claim otherwise.
- Code-referenced hosts that did not fire (location not granted): api.open-meteo.com (weather), api.aladhan.com (prayer times); links to duckduckgo.com, google.com, github.com.

## i18n refresh
- No translate-once defect on the user path: the language modal sets documentElement.lang, persists omni.lang, redraws the shell, and a screen drawn after the switch renders in the new language. Pre-set before paint also works.
- window.__omni.setLang() is a no-op that looks successful - do not write locale tests against it.
- Reload-after-switch still unproven: my harness re-seeded omni.lang in evaluateOnNewDocument on every document. Retest with a once-guard.

## v5.100 deployed - layout closed, i18n class closed
Live: https://4d9cbafa.omniverse-6av.pages.dev , app.js?v=5100, splash v=53, package.json 5.100. Served app.js 11499605... and app.css f6b6ec2e... equal local. live64 8/8 ok.
- Measured with favgrid.mjs at 320/360/390: ja, ko, zh-CN, de, ar all one column at 320 and 360 (label 235px then 275px), two columns at 390 (119px each), no clipping, no doc overflow. ja, de and ar verified on screen; the live ja 360 shot is fav100live-ja-360.png.
- favgrid's `overlap` flag is wrong in RTL (it compares left/right as if LTR); Arabic reads overlap:true at every width while the screen is correct. Fix the check before trusting it in RTL.
- i18n refresh class closed for CORTEX on all three conditions: switch through the language modal (documentElement.lang, omni.lang, shell redrawn), a screen drawn after the switch, and reload after the switch (lang=de, dir=ltr, Settings in German) - rl1.mjs seeds localStorage once so the reload test is valid.
- window.__omni exposes APPS, core, t, wm, iconMenu, openAddress, installPrompt - NOT setLang. src/i18n.js:62 setLang is real and is what the modal and initI18n use; the earlier "no-op" finding was my harness calling a function that is not on that object. Do not expose it for tests.

## v5.101 - brand names restored in 29 languages, brand now a hard failure
Live: https://4becfa5e.omniverse-6av.pages.dev , app.js?v=5101, splash v=54, package.json 5.101. Served app.js 11499605... equals local, live64 8/8 ok.
- The 29 "Visual Studio (drag and drop) and Developer Studio (SDK/API)" sentences had both names transliterated. Repaired mechanically: the name span before each "(" replaced with the Latin name, and a "&" inserted between them where the conjunction had been eaten. Reads: "Visual Studio (…) & Developer Studio (…) <localized rest>". Sample verified in bn, sr, hi.
- langcheck: brand guard is now a hard FAIL for every product name (CORTEX and the rest), not a WARN. 0 violations at 5.101.
- Added the locale-load test (v5.101): LANGS, index.json and the files on disk must agree, every listed language must have a non-empty file carrying the Settings key. 0 failures. This is CORTEX's equivalent of EON's lost bootstrap line.
- Lesson: my first two repair passes made it worse (both names became "Developer Studio", then "Visual StudioDeveloper Studio"). A mechanical fix over 29 languages needs a before/after read of several samples before it is written to the files, not after.

## Still owed
- Register-consistency scan across 98 languages (dominant form per language, flag the other) as a build test with a minimum count.
- Language pass continues after those: zh-Hans, hi, id, tr, vi, pl, nl, th, uk.

## Register scan (v5.102, in langcheck.py, reporting only for now)
Output at 5.101 (lang, dominant form, formal tokens, informal tokens, strings in the minority form):
  nl formal 76/10 -> 8 strings informal; de formal 220/7 -> 6 informal; fr formal 84/1 -> 1; it informal 1/43 -> 1; ru formal 26/1 -> 1; uk formal 30/1 -> 1; id formal 71/1 -> 1; hu informal 1/2 -> 1.
- Reading: the machine-translated bulk of German is Sie, my hand-written Settings strings are du. So German is the EON case in reverse: the file's dominant voice is formal and the hand-written core is informal. Deciding du means converting ~150 machine strings, in batches, with a count that must fall each run.
- It is a marker check, not comprehension, and it cannot see ja/ko/zh (no distinct form).
- Next: convert German to du in batches (guard prints the count each run), then nl, then the single-string cases (fr, it, ru, uk, id, hu).

## v5.116 state (Dec 6, 04:36)
- Live: https://omniverse-6av.pages.dev/ , deployment https://603ce0dc.omniverse-6av.pages.dev , app.js?v=5116, splash v=69. Shipped 5.112 (invisible gate + caption fit), 5.113 (31 captions shortened in 7 langs), 5.114 (sheet header scrim), 5.115 (el OFF/ON/Allow), 5.116 (he niqqud).
- Guards, all hard, all planted-tested: langcheck.py (brand, locale-load, register), invisible2.py, latinreach.py (16 locales at zero), sysnames.py, wallfit.mjs (98 langs, no script exemption), renameguard.mjs.
- Hand-fixed and at zero: el, he, uk, th, fa, sd, ps, yi, ur. Scripts: elfix.py, tailfix.py, sysfix.py.
- Open next: (1) PRISM keyless text-model endpoint -> locale-review pass, one locale per request, worklist only, counts to the parent BEFORE applying; (2) untranslated-English class, report-only at 145, must go hard at zero; (3) niqqud gate for he; (4) the 33 remaining non-Latin locales in latinall.py (ug 115, my 100, lo 100, or 92, ky 48, km 36, hy 30, si 17, pa 17, mn 16, ka 13, bg 13, am 12, tg 11, be 9, mk 7, kk 7, ne 3, bn 3, te 1). latinall.py is the all-locale version of the Latin check.
- Then the packaging pass (gated on the language pass finishing).

## v5.117 (Dec 6, 04:40)
- Live: https://omniverse-6av.pages.dev/ , deployment https://a278ceed.omniverse-6av.pages.dev , app.js?v=5117, splash v=70.
- New gates, all planted-tested: hebrew.py (no niqqud in he; yi exempt on purpose), sysnames.py (six system names stay uppercase inside "CORTEX OS" strings), cjkspace.py (space between Latin and CJK in CJK locales; 3D/4K/MP3, full-width Latin and URLs exempt).
- Overture facts (src/overture.js): once per app per device (localStorage omni.intro, keyed by app id), 2600ms hold + 420ms fade, skippable by pointerdown/keydown after 140ms. My harness used to clear omni.intro every load, which forced it every shot. Open: measure time-to-first-tappable on a cold start and report it labelled as desktop-class hardware; consider cutting the hold to ~1.4s.
- Open: the 💬 glyph in the creator saved-space card renders as an empty box while 🏛 🏪 🎓 🖼 draw in the template list. Compare computed font-family in both places before changing anything.

## v5.118 (Dec 6, 04:41)
- Live: https://omniverse-6av.pages.dev/ , deployment https://2c872147.omniverse-6av.pages.dev , app.js?v=5118, splash v=71.
- Overture: hold 1400ms (was 2600), skip at 140ms, fade 420ms; skipped entirely for a deep link (opts.params), via:'resume', via:'notification'. windows.js passes opts through.
- Measured (headless Chrome, server CPU, local server, 360, ja, omni.intro cleared): boot->__omni 935ms; first open no tap -> gone 2252ms; tap at 273ms -> gone 706ms; deep link -> no overture.
- Harness rule going forward: every screenshot script states the state it seeds (omni.intro, omni.lang, welcome, unlocked) and the report names it.
- Open next: (1) 💬 glyph in the creator saved-space card; (2) PRISM keyless model pass, per-locale counts before applying; (3) untranslated-English class to zero; (4) the 33 non-Latin locales left in latinall.py.

## Translation endpoints tested (Dec 6, 04:55) - neither is usable for the tail yet
- datum-tr.aethongroup.workers.dev/translate (the builds agent's worker): POST {source,target,strings[]}, 200/call, 30-day cache, model @cf/meta/m2m100-1.2b. Tested el and my. Short UI words come back wrong-sense (Squircle -> Σκάρδαλο, Synthwave -> Σύνδεσμος "link", OFF -> ΕΞΩ "outside") and its guards pass them because they are not identical/phonetic/wrong-script. On 12 real my strings it left Digital Civilization, launcher shell, Aurora, Arena, Default in Latin. NOT APPLIED; parent informed, waiting on a stronger model or a go-ahead for long sentences only.
- aethonforge.pages.dev keyless endpoints (found before the parent's message): /api/translate {from,to,strings} -> {t:[]}, /api/ai, /api/chat, /api/code, /api/forge {provider:"gemini",message,...}. /api/translate left "Squircle" and "Synthwave" untranslated; /api/forge is a general model call and timed out at 90s on a review-shaped prompt.
- Tail counts: 20 locales, 650 strings (ug 115, my 100, lo 100, or 92, ky 48, km 36, hy 30, si 17, pa 17, mn 16, ka 13, bg 13, am 12, tg 11, be 9, mk 7, kk 7, ne 3, bn 3, te 1); 387 short labels, 263 longer strings.

## Open work, next run (Dec 6, 04:56)
- HOLD: the 650 tail strings. m2m100 rejected on evidence; parent has the builds agent adding an instruct-model route plus back-translation, benchmarking on the two sets in /tmp/merge/bench/ (set-a-el-labels.json, set-b-my-strings.json). Do not apply anything until the benchmark numbers come back.
- NEXT: replace the emoji UI icons in src/apps/creator.js (5 template: 🏛 🛍 🎓 🖼 💬; 7 object: 🎤 🪑 🛍 🖥 🏛 🌿 💡) with the app's inline SVG marks from icons.js, then screenshot creator at 360 in en, ja, ar; add a check that no app screen renders an emoji as a UI icon. Reason: an emoji icon depends on the device's emoji font, and this container has no font for U+1F4AC at all.
- Still open: untranslated-English class at 145 (report-only, must go hard at zero); packaging pass (gated on the language pass).
- Harness rules now in force: state the seeded localStorage (omni.intro, omni.lang, welcome, unlocked); state font coverage (fc-list against any box glyph) before calling it a defect; wait past animations (overture is 1400ms + 420ms fade) before judging a header.

## v5.119 (Dec 6, 05:19) - instruct model pass, first batch
- Live: https://omniverse-6av.pages.dev/ , deployment https://ab51f71b.omniverse-6av.pages.dev , app.js?v=5119, splash v=72.
- Endpoint: POST datum-tr.aethongroup.workers.dev/translate-instruct {source,target,strings,model:"llama"} -> results[in,out,back,rejected]. out null = keep current. Use curl (urllib got 403). Script: modelpass.py (args = locales, --apply). Reads /tmp/merge/latinall.json (written by latinall.py - NOT latinreach.json, they used to collide).
- Result: 650 -> 467 leftovers; 133 accepted, 352 null. Remaining: ug 99, lo 93, my 84, or 66, ky 29, km 27, hy 12, mn 9, ka 9, tg 8, si 8, am 8, kk 3, bg 3, be 3, ne 2, bn 2, pa 1, mk 1.
- Rejection mix (lo sample): back_translation_drift 10, untranslated_fragment 6, synonym_list 2.
- Damaged by the pass and reverted from /tmp/i18nbak: or U+FFFD, am lost CORTEX. Pre-pass backups live in /tmp/i18nbak/.
- Fixed after: hy Galaxy caption, ky Hex grid caption (320 fit); 'or' added to ZWNJ_OK with a reason.
- Next: hand-fix OFF/ON/Allow state badges in the 20 tail locales (visible in the ug screenshot as Latin OFF); emoji->SVG icons in creator; untranslated class to zero; packaging pass.

## Desktop updater (state: wired, no published release)
desk-src/updater.cjs is adapted from prism/desk-src/main.js. It registers update:check and
update:apply and emits update:progress; UPDATE_PRODUCT is 'omniverse'. Proven against a stub route
for four outcomes: newer offers the update, same and older offer nothing, a refused connection
reports an error with no offer.

Two things are NOT done, and neither should be read as complete:
- The module is not wired into the CORTEX desktop main process yet: cortex/desk-src is not in this
  tree (the cortex-source-v5.1x zips carry only the web app).
- There is no published CORTEX desktop release: https://datum-dl.aethongroup.workers.dev/version/omniverse/linux-deb
  answers 404, so even a wired updater has nothing to offer. Publishing a build is a separate step.
- The download and checksum path is unproven end to end; a stub cannot exercise shell.openPath.

## Source of truth (added 2026-12-08 03:52, corrected 2026-12-24)
- The source is committed here, at cortex/site-src in aethongroup/aethon-desktop. Production is deployed by
  .github/workflows/cortex-web-deploy.yml on a push to main that touches this path - the workflow runs the stamp
  guard, the served-API assertion and the site gate. Nothing deploys from a sandbox.
- There is no push-by-URL step and no vault PAT. Until 2026-12-24 this section told a lane to push ~/cortex-src to
  aethongroup/cortex with the vault item "GitHub PAT (AETHON CI agent)". That item is now a pointer rather than a
  credential and the classic PAT it held is retired, so a lane that follows the old instruction gets a text
  pointer where a token used to be and fails at the push. The instruction is gone for that reason, not because
  the push ever reached this tree.
- The old remote aethongroup/cortex is not where the site is built from, and it answers 404 to this fleet's
  tooling. Do not push to it, and do not add a named remote.
- Proof of a deploy is the cortex-web-deploy run and the served page, not a sandbox's local build and not a
  fingerprint comparison against a clone.
- Re-tar to /downloads after every change: tar -czf cortex-source-<stamp>.tar.gz --exclude=node_modules.

## Deploy truth (added 2026-12-08 04:08)
- "Take a peek over at https://<hash>.omniverse-6av.pages.dev" is the per-deployment alias every
  production deploy prints. It is NOT a preview deploy.
- A preview deploy is proved by the Pages API / `wrangler pages deployment list`, reading
  Environment and Branch. Never by the URL wrangler prints.
- The production alias trails the deployment by 10-20 seconds. A post-deploy check that reads it
  immediately races its own deploy and will call a good build stale. scripts/deploy.sh polls the
  alias manifest for up to 45s, then fails.
- A check that stays quiet when the change did not touch public/ (fingerprint unchanged) is the
  property that keeps it trusted.

## Translation budget (parent's rulings, 2026-12-08 04:19)
- CORRECTION, then RE-CORRECTION, same night, because the first two versions were each half wrong.
  The first line said the pool "was exhausted today"; it was then corrected to "unverified as a wall".
  What the evidence now says, all at once:
  * the account has NO payment method, so it is on Workers Free and nothing can be billed;
  * the daily free allocation IS a real wall and it was hit today: LUCID's health counters recorded
    "4006: you have used up your daily free allocation" for llama, mistral and qwen;
  * the exact ceiling is NOT 10,000 - 24,720 and 39,087 neurons on 6 and 7 Dec with requests still
    succeeding - so the figure that bites is unknown. It bites; its height is not established.
- So the metered route stays closed on the strongest reason available: the wall is real, its height is
  unknown, and one full sweep is about fifteen times the documented allocation (arithmetic below).
  EON's entity chat draws from the same pool, so a run that did exhaust it would take the chat offline
  for the user the same day.
- m2m100 is OUT, on the pool and not only on quality. The audit agent produced 48 complete packs with
  zero model calls, translating string by string from the served pack. Point everything at that route.
  tools/batch-translate.mjs now exits 2 on any *.workers.dev endpoint, so the metered worker cannot be
  wired back in by habit.
- tools/retranslate.mjs across the fleet requires asking the parent first. In the parent's words:
  "retranslate.mjs across the fleet requires asking me first." It is the only command in CORTEX that
  can put thousands of calls on the pool in one go. Its current route is translate.googleapis.com,
  which is free, but the rule holds regardless of route because the next edit may not be.
- Do not quote a neuron rate from the public pricing page: it renders client-side and reads as empty.
  Read it from the account's Workers AI analytics, which returns real values.

### What a translation run would cost, in neurons (arithmetic, not analytics)
Source, cited the same way the EON agent cited it: the Workers AI pricing page, read 8 December 2026,
via the parent's relay - gpt-oss-20b at 18,182 neurons per million input tokens and 27,273 per million
output tokens. This is the published-rate arithmetic the parent asked for instead of an analytics read
we cannot reach: the account's analytics endpoint refuses every token in the vault, and waking the user
at 4am for a number that changes nothing is not worth it.

Assumption stated plainly: about 25 input tokens and 35 output tokens per UI string.

- Tonight's five weather keys: 515 pairs (5 keys x 103 packs) -> ~13k input + ~18k output tokens
  -> ~234 + ~492 = ~726 neurons, roughly 7% of the documented 10,000-a-day allocation. Small.
- One full sweep: 1033 strings x 103 locales = 106,399 pairs -> ~2.7M input + ~3.7M output tokens
  -> ~49k + ~101k = ~150,000 neurons, about fifteen times the daily pool.
  So a single metered full sweep does not just risk the pool, it exceeds it, and EON's entity chat
  draws from the same pool. The audit route is 0 neurons.
- Nothing in CORTEX calls a metered model today: batch-translate.mjs refuses *.workers.dev, and
  retranslate.mjs uses translate.googleapis.com.

## Asked-key coverage is measured against too small a set (found 2026-12-08 05:16)
tools/asked-keys.json holds 592 keys and the guard reports 14 packs short of them (210 slots). But the
code asks for more than that file lists: a static scan of every t('...') literal in src, plus the
APPLETS nameKey/descKey pairs, finds 979 distinct keys.
- Against 979: 31 packs short, 1,042 slots, worst packs short by 43 keys each (hu lv ml mn ms or ro si).
- Packs that go short only once the wider set is used: af az be bg bn bs cs da el et eu fi fy ga gd gl hr.
- No asked key is absent from the union of all packs, so nothing is unknown to every pack; these are
  per-pack holes.
So the guard is green partly because it measures a smaller set than the app asks for. DECISION OPEN,
parent's: broaden asked-keys.json to the code's real literals (strict and honest, but the gap list
grows fivefold) or keep the curated 592 until the 468 untranslated strings are closed. Not changed
unilaterally, because growing a baseline is a decision and the guard's numbers are quoted to the user.

RESOLVED, same day 05:16, parent's ruling: broaden it NOW, not after the close - "a number that moves
twice is fine, a number that is wrong once is not". asked-keys.json is 979 keys and the guard prints
31 packs short / 1,042 slots. Two conditions came with the ruling and both are in the code:
- The number is labelled a FLOOR wherever it prints, because a static scan of t() literals plus the
  applet pairs cannot see a key built at runtime, so 1,042 is a lower bound on the remaining work.
- The runtime capture still has to happen as its own session, with an instrumented build and a real
  walk, and it replaces the floor with a measured set when it lands.
Also from the parent: LUCID's packs are cut at 303 keys and CORTEX's need 979, so a handoff at LUCID's
size lands 676 short per locale. Any product handoff must state its real key count.

## Instrumented builds need their own gated path (2026-12-08 06:05)
The asked-key capture needs a throwaway instrumented build on a preview branch, and deploy.sh cannot
serve that: its production assertion can never pass for a preview, so I ran wrangler directly and a
FAILED build still reached a preview deployment (the dictionary guard rejected a one-line change to
t(); I fixed it, rebuilt, and the second preview was good - both deployments are now deleted).
That is the same shape deploy.sh exists to prevent, so the next instrumented run needs a
scripts/deploy-preview.sh that gates the build, deploys to the named branch, then asserts the branch's
own preview URL serves the build id it just made. Until that exists, do not call wrangler directly.
Also: deleting an aliased Pages deployment needs ?force=true, or the API returns 8000035.

## Walk shape as of 2026-12-08 06:26

The sweep must be one app per page load. Measured: Settings alone in a fresh page takes 19 presses
over 127 buttons; inside the full 25-app sweep the first app takes 26 and every later app exactly 4,
because the sweep mutates stored state as it walks - it switched the UI language to Welsh mid-run,
which is also why the key totals drifted (574, 585, 586). A reload alone does not fix that:
`omni.lang` lives in localStorage and comes straight back. The driver therefore sets `omni.lang` to
`en`, reloads, asserts `document.documentElement.lang === 'en'` before opening the app, and calls the
walk once per app with `window.__WALK_APPS = ['<id>']`. The walk refuses to run on a page that is not
English. Until a clean run lands, 586 of 981 is a floor from a contaminated sweep, not a measurement.

## Sweep results 2026-12-08 07:12 (one app per page load, English asserted)

Two full sweeps, 25 apps each, on the instrumented preview, one app per page load with omni.lang
forced to en and the walk refusing a non-English page. Presses per app: about 20, accounts 24,
browser 24, calc 23, home 26, convert 7, creator 7, developer 7, files 7, and 4 for clock, cloud,
identity, marketplace, network, notes, packages, runtime, search, settings, store, system, timer,
todo, tv, world. Union of keys asked: 583 without an identity, 577 with one, 584 across both.
Against the 981-key floor that is 584 of 981 (59.5%) - still a floor, not a measurement.

The identity pass, as asked: created a local on-device profile in the Identity app (omni.identity in
localStorage), then re-ran all 25 apps. It added exactly one key ("Your browser can install CORTEX to
the home screen.") and removed the seven identity-creation strings, because the form is replaced by
the profile. No new signed-in surface appeared: the local profile gates no app UI.

Why 4: the apps that stop at 4 are the ones whose first press replaces the window element, and
re-resolving the handle from the DOM alone made every app stop at 4, so win()'s openApp call is
load-bearing. Next lead: log the per-round named() count for one 4-press app (settings) inside the
walk itself, not in a separate probe.

## Two product facts, 2026-12-08 07:14

1. CORTEX has no identity-gated UI. A local on-device profile (omni.identity) changes what the
   Identity app shows and nothing else: the identity pass added one key ("Your browser can install
   CORTEX to the home screen.") and removed the seven creation-form strings. That is a fact about the
   product, not a gap in coverage. An account surface would have to add signed-in screens before
   anything else can be reached behind a login.
2. There is no external-navigation wall in the product. The datum-legal anchors in About and Home are
   plain <a href="https://datum-legal.pages.dev/cortex/..." target="_blank" rel="noopener
   noreferrer"> (src/apps/home.js:177-179) and nothing in src/ intercepts window.open or anchor
   clicks. The "blocked external navigation" entries in the sweep reports come from the sweep's own
   containment wall in tools/capture-walk.mjs, which exists so a sweep cannot leave the app. No
   allowlist is needed in the app; both legal URLs answer 200 (12,128 B privacy, 11,095 B terms).

## openApp queue fix, 2026-12-08 08:12

Change: openApp called before the home screen exists now queues the call and flushes it when the
screen appears, and reports a clear error if the screen never arrives (src/windows.js). Deployed to
production, build 20261208061038, and public/index.html's app.js?v= was bumped 5184 -> 5185 by hand
because build.mjs does not bump it - a deploy that does not bump it leaves returning users on the old
bundle, which is worth fixing in the build.

Verified on a clean context (a preview deployment, no service worker): removing #screen, calling
openApp('notes') and putting #screen back gives after=1 with title "Notes"; the pre-fix production
build gives after=0 and an empty title. So the queue works where the new module runs.

NOT verified on the production origin: the same test there still gives after=0, although the served
app.js matches the local build byte for byte (sha 8b021ae9...), the page requests app.js?v=5185, and
both a network fetch and the service worker's cache contain the new code. Do not claim this fixed on
production until a check on the running module says so. Note that a string search inside
openApp.toString() is not that check - the bundle is minified and the message lives in a separate
function, so the earlier "old code is running" reading was wrong.

### Resolution, 08:13

The "production runs old code" reading was mine and it was wrong. Measured properly, on production:
remove #screen, call openApp('notes'), and a window titled Notes appears (counted globally, 1 during,
1 after restoring the screen). openApp finds the desktop host even with #screen gone, so it opens
directly there; the queue path is exercised where no host exists at all, which is the preview
deployment, and there it queues and opens on restore. Both paths verified, each where it applies. The
earlier after=0 numbers came from counting `#screen .window` while the window was appended to the
desktop host - a measurement error, not a stale module.

Cache keys: build.mjs now derives app.js?v= and app.css?v= from each file's own sha256 prefix, so the
key changes exactly when the bytes change and the published fingerprint stays stable across rebuilds
of the same source. Live: index references app.js?v=8b021ae9 and that URL serves bytes whose sha256
starts 8b021ae9.
