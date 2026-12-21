# T184 state (end of run 18:43)
Source: /downloads/mahdy3/index.src.html  backup: /tmp/t/index.src.T184.cols.bak
Built plain (DIAG=false) -> index.html md5 36bc88917fc6b6dc4920d523c5cae602, copy /downloads/mahdy-T184.html (sent to main)
NOT deployed. Live is T183.

## Works
- paper3 (printed header row): 2 rows, item i0/i5, q2 p4200, q1 p2200, name عميل تجريبي filled. Trace: cells read by crop "خانة qty: بصمة ٢ → 2".
- colOf now band-based with nearest-centre fallback (restores item words left of the item band).

## Broken
- paper4 (no header): geometric bands ARE found from word geometry (width<=80 = numeric candidates, >=80 = item),
  but the crops read garbage because the line words themselves are garbage; last p4 run gave 2 junk rows (q1 p0 / q1 p8).
- Root cause measured: in full-line OCR this engine does not read the Arabic-Indic digits on this paper at all
  ("ع/", "لا", "لي", "1-1"); only isolated cell crops read them (proved on paper3). Native tesseract 4.1.1 fails the same way.

## Next step (not started)
Find the table columns from the IMAGE, not from OCR words: ink projection over the table row band
(white gaps between item / qty / price / total columns are real), build cols from those bands, then let the
existing readCell/tmCell crop path read each cell. That removes the dependence on garbage word boxes.
Do not tune thresholds further on paper4 alone.

## End of run 18:46
- T184 deployed and verified: live / md5 36bc88917fc6b6dc4920d523c5cae602 == /downloads/mahdy-T184.html.
- Source restored to exactly the deployed state (backup /tmp/t/index.src.T184.live.bak, /tmp/t/index.src.T184.cols.bak).
- Ink-projection experiment was tried twice and REVERTED: it never traced (the fallback branch did not execute on paper4 in either builder),
  and paper4 output varies run to run because OCR is nondeterministic on that fixture. Do not resume by tuning; first instrument
  which builder runs for paper4 and whether cols is non-null before the fallback.
- Blue screen answered: APKs on disk contain old builds T14/T15/T18 whose palettes are blue (#1a56b8 etc); shell has no blue;
  live manifest is cream/brown. APK must be rebuilt with T184.

## 18:48 splash fix deployed
- Live md5 35d58342036d4a3a6198360bc5160390 (splash plate removed). Source backup: /tmp/t/index.src.T184.splash.bak
- /downloads/mahdy-T184b.html == live build (sent to main). mahdy-source.zip == same build, sent.
- Splash: #spl .sic now background:none;border-radius:0;box-shadow:none. Mark itself is still blue artwork (main informed, awaiting decision).
- Remaining blue: .hero/.qa .q2/.wel/.wel button var fallbacks (harmless), body.t9 header hardcoded blue (theme 9 is olive), palette-1 swatch hardcoded blue.

## Reader instrumentation results (for next run)
- Only ocrParseG runs from localRead (ocrRowsG is never called).
- On paper4 the word-geometry fallback DOES build synthetic cols (qty/price/tot/item); cells then read wrong.
- normD() digit normalisation is defined and the boundary call site is traced but the APPLICATION was reverted:
  with it on, paper3 dropped from 2 correct rows to 1 row (q1 p1). Cause not yet understood - investigate before re-enabling.
- paper4 remains the fixture. Do not tune thresholds; find why the crop reads junk (band y-range comes from a garbage line).

## 18:50 no-blue round deployed
- Live md5 ad1dc1fa32e18797a02a97f3b9e3d39f. Source backup /tmp/t/index.src.T184.noblue.bak ; blue header logo backup /tmp/t/logo-hdr.blue.keep.png
- Splash mark: base64 PNG recoloured (modulate 100,100,194) -> brown. logo-hdr.png recoloured same way; ?v=7 -> ?v=8 (CDN was serving the old blue file without the bump).
- body.t9 header -> var(--p0)/var(--p1) with brown fallback.
- Palette-1 swatch -> cream/brown gradient, label no longer "أزرق".
- KNOWN: theme 1 in "cl" mode is blue by design (themeCalc: hue 217, p0 218/85/30, p1 215/100/48). Main informed; not changed.
- Reader untouched this round.

## 18:52 theme 1 brown deployed
- Live md5 60d92979a90cb76a81914b948e116195. Source backup /tmp/t/index.src.T184.t1brown.bak
- themeCalc: theme 1 cl palette [1,'',217,.85,[218,85,30],[215,100,48]] -> [1,'',29,.8,[29,63,30],[30,72,44]]
- Verified visually: /downloads/cr/t1_cl.png (theme 1 + colour mode, all brown), --p0 hsl(29,63%,40%).
- Edge lag: live page returned the previous md5 for ~20s after deploy; re-fetch before reporting.
- NEXT: reader, header-less paper only. Fixture /downloads/cr/paper4.png. Open questions: why the crop reads junk; normD regression on paper3.

## 18:55 marks rebuilt and deployed
- Live md5 fcae18067d3b84524d10eea9120ea844. Source backup /tmp/t/index.src.T184.marks.bak
- Mark generator: /tmp/t/mark_brown.svg / mark_cream.svg / mark_icon.svg (6 bricks + underline, single solid colour, transparent).
  Render with: magick -background none X.svg -resize NxN PNG32:out.png  (WITHOUT -background none you get a white square).
- splash data URI = brown mark; logo-hdr.png = cream mark; icon-192/512/apple-touch = brown mark, transparent.
- Backups of the old bitmaps: /tmp/t/logo-hdr.brown2tone.bak, icon192.bak, icon512.bak, apple.bak
- REMAINING: 20 numbered mark options (2 sheets of 10, single solid colour each, header size on brown + 192 on cream), send to main only.
- REMAINING: reader, header-less paper (fixture /downloads/cr/paper4.png).

## 19:07 wipe screen fixed, deployed
- Live md5 2c68503f75865fe5559978b24e5aabd9. Source backup /tmp/t/index.src.T184.wipe.bak
- wiped(): 72px box lost background:#0f3b8c and border-radius; wireframe stroke SVG replaced by the same solid cream (#F4EFE8) brick mark used on the splash.
- Wipe screen button: #0f3b8c/#fff -> #F4EFE8/#0b1118 (extra, main informed).
- Screenshot /downloads/cr/wipe.png (wipe.mjs drives it on the mock backend).
- REMAINING: 20 mark options sheet (main only); header-less reader (paper4 fixture).

## 19:41 splash size matched to wrapper, deployed
- Live md5 b435e3256f161f46e0f1c50535b4ef93. Source backup /tmp/t/index.src.T184.splsize.bak
- #spl .splbox 29.6vmin -> 26.3vmin (+margin:0 auto). Measured ink 89x69 CSS px, centred x exactly, y 3px low (artwork).
- REMAINING: 20 mark options sheet (main only); header-less reader (paper4 fixture).

## 20:23 self-review round: T185 deployed
- Live md5 eee65c75342deb69fcc4aed542a776d9, version.json T185, sw cache mahdy-T185. Source backup /tmp/t/index.src.T185.review.bak
- FIXED: body.t7 / body.t7.lt (default theme 1, dark + light) were a full blue palette -> brown family. THIS was the remaining blue he saw on open.
- FIXED: favicon.ico/32/16 regenerated from the solid mark (were the 13:27 artwork).
- FIXED: manifest icons ?v=6 -> v=7, apple-touch ?v=4 -> v=5.
- FIXED: version stamp T183 -> T185 (build.py arg), sw cache name follows.
- FIXED: CSS fallbacks #0f3b8c/#2f8bff -> #7a4a1c/#a9772f.
- Left: #4aa3ff in confetti/sparkle decoration only (5).
- Build recipe now: python3 build.py T185  (stamp must move each release).
- REMAINING: 20 mark options sheet (main only); header-less reader (paper4 fixture); APK rebuild is the wrapper agent's.

## 00:13 scan-screen fixes deployed (T185)
- Live md5 f08d0c2f47839aca2e8b337a4d6d46e6. Source backup /tmp/t/index.src.T185.scanfix.bak
- Sheet: removed inner 62vh scroller in showScan; .modal>div max-height 100dvh-10px, padding-bottom 96px + safe area, scroll-padding-bottom.
- New unreadLines() + card in showScan listing raw lines that produced no row.
- Measured: sheet 833px in 844 viewport, content 1856 -> single scroller; screenshots /downloads/cr/rev6_top.png, rev6_bot.png.
- Still open: his paper photo (not supplied); header-less digit reading (root cause).

## 00:18 T186 deployed (number handling)
- Live md5 1d798b763160d69daf46a9296529a355, version.json T186. Source backup /tmp/t/index.src.T186.nums.bak
- naa(): handles U+066B decimal, U+066C/Arabic comma thousands, mixed digits. ARP gate now accepts [٠-٩۰-۹0-9].
- REJECTED (measured, removed): normalising digits at the OCR boundary (kills ARP -> cell reader off; p3 went 2 rows 2/4200,1/2200 -> 1 row 1/1). Line-level ink-run cropping also rejected (same regression).
- HARD FACT: engine emits NO digits in whole-line OCR on these papers ("أسمنتأسود", totals "1-1"); only cropped cells read them. Header papers work because the header gives column bands.
- NEXT: column geometry from the image (header-less), then per-cell reads.

## T187 — digit parse fix (deployed 03:26)
- source backup before: /tmp/t/index.src.T186.pre-digfix.bak ; after: /tmp/t/index.src.T187.digfix.bak
- added digN() (٠-٩ + ۰-۹ + ٫ + ٬ + digit-group commas), lineNums() (standalone numbers win), lineItem()
- whole-line rescue fires only when there are NO header cols (gated: `if(!(qty>0)&&!(cols&&cols.length))`)
- restored price guard on column papers: a relaxed guard created a false row «1 حمد سالم» qty 1 price 0 on paper3
- synth suite /tmp/t/synth.mjs — 8 cases all correct in ocrRowsG and ocrParseG
- paper3: 2 rows exact. paper4: unchanged wrong (gutter work still local only)
- live md5 e21978cc9425b53997bb7307a6fd5c4e, version T187, token shredded
- icons: 20 blue designs, /tmp/t/icons/{icon,cell}NN.svg -> /downloads/cr/icons_blue_1.png + _2.png (812x2030), sent to main
- icons v2: 8 -> truck, 4 -> sack, 9 -> brick corner, 17 -> pile (main: 2x2 grid is the fleet's placeholder shape, banned); re-rendered both sheets, sent
- «طن أسود» in review = dN(n,u) display label in core.js (strips «أسمنت», prefixes unit). NOT paper text, NOT parser. Item select sits under the «الشغل» label on sale rows. Offered display fix «أسمنت أسود · طن» — awaiting main's word.

## T188 — unit label in review (deployed 03:29)
- dN2() added before scanRow; review item dropdown now uses dN2 → «أسمنت أسود · طن»
- class: any name with «أسمنت» or a (طن)/(شكارة) marker was reversed (4 of 7 demo items; «ش أسود» too)
- CSS: [id^="sr"] .si{font-size:13.5px} and .sq{flex:0 0 84px} so the full label fits
- dN unchanged everywhere else → stock screen, invoice lines, printed docs still show «طن أسود» (offered to main)
- backup /tmp/t/index.src.T188.unitlabel.bak ; live md5 c32fe417e3677d82e530118fc949ec77 ; version T188

## T189 — unit label on every surface (deployed 03:33)
- dN2 applied to 11 display sites; dN kept for the cart storage write (addl) and the name matcher
- lnName(l) helper renders a sale line: stored===dN(item) ? dN2 : stored (so renames/history keep stored text)
- BUG found+fixed during the round: my bulk replace rewrote lnName's own comparison to dN2, so it never matched; lnName must compare against dN
- before (live T188 probe): sell opts «طن أسود», cart stores «طن أسود»; after: opts «أسمنت أسود · طن», cart still stores «طن أسود» (identical)
- surfaces: review item select, sell select, cart line, invoice list, invoice modal, invoice print, customer statement, daily print, stock report, stock screen + وارد sheet title, home خلصان chip, اتباع مؤخرًا chips+quickpick, جرد/مخزن العميل selects, op log t1
- backup /tmp/t/index.src.T189.allunit.bak ; live md5 86d7ef9228797507e14d0a46acbe7d98 ; version T189
- Workers AI audit (main asked): app uses @cf/meta/llama-3.2-11b-vision-instruct, @cf/meta/llama-3.1-8b-instruct (x2), @cf/openai/whisper via /api/photo + /api/voice; photo needs cloud:1 consent + CLOUDOK tap, off by default. AI binding present in prod+preview. Deploy token 403s on aiInferenceAdaptiveGroups + account/subscriptions, so no call counts possible. No mistral/qwen/llama-3.3/llama-4 anywhere in tree.

## Deploy guard against the preview-alias trap (04:07)
- wrangler can deploy a git-backed tree to a preview alias while printing "Deployment complete"; production then keeps the old build.
- Closed twice: deploy.sh passes `--branch main` explicitly, and the branch here is main.
- New content guard in deploy.sh: fetches the served `/` with a cache buster, requires the build stamp inside it, and requires its md5 to equal the built index.html byte for byte. Exit 4 on missing marker, 5 on md5 mismatch.
- Verified on a real deploy: "content guard ok: served html md5 86d7ef9228797507e14d0a46acbe7d98 carries T189"; the Pages API reports that deployment as environment=production, branch=main.

## Guard must not race the edge (04:08)
- The production alias trails a deploy: three consecutive reads of / right after a deploy returned the new build, the old build, then the new one again. A single-read check fails good deploys.
- Content guard now polls for up to 45s (15 tries x 3s) and reports how long it waited. Tail of deploy.sh no longer re-reads version.json uncached; it prints the stamp the guard already verified.
- Tested on a real deploy of T190 (stamp-only rebuild, no code change): guard passed, Pages API says environment=production branch=main, id 0871b34c.

## T208 — a path that does not exist answers 404, instead of the site's HTML typed as JavaScript (05:21)
- Live bug: a .js or .png path that does not exist answered 200 with the root document, and the Worker's asset branch relabelled that markup as text/javascript or image/png. Markup run as a script is a feature dying with an error that points at the wrong file.
- Cause: the project had no 404.html, so Pages answered every unknown path with index.html at 200, and the Worker sets the content type from the extension whenever the asset fetch says 200.
- Fix: 404.html (Arabic, app palette, no JavaScript, one link to /). Pages now answers 404 with it, and the Worker's `if(r.status!=200) return r` passes it through untouched. No Worker change: _worker.js md5 1bc2f9a2e5db0e209682c1fbcebde35d, the same bytes as T204 and T207. deploy.sh now refuses to upload when 404.html is missing.
- Proof, local: harness/srv_pages.mjs runs the real _worker.js over the static directory with an ASSETS shim that copies Pages; harness/asset404.mjs runs the same four probes in both modes. Without 404.html it reproduces the bug (200 text/javascript over an HTML body); with it, 404 text/html for both missing paths and 200 with the right type for /sw.js and /icon-192.png.
- Proof, live: missing .js -> 404 text/html (1604 bytes, md5 bbf92b8335ed512193b0b790ec21f854), missing .png -> 404 text/html, /sw.js -> 200 application/javascript, /icon-192.png -> 200 image/png (md5 1b8a18c2bee2bfd26ef40acaec3202d2). Deployment 9a6ba492, version T208, served index md5 54a2ef9ef4c78013bc73f60afa9dbee2.
- No _redirects needed: the app serves no path-based routes (location.pathname is read in one place, the cache-busting reload; manifest start_url and scope are /).
- Note: sw.js still answers a navigation from the cached shell, so a bad link opened inside the installed app shows the app. The host itself now answers honestly.

## T209 (local only, NOT deployed) — header-less columns from the image
- New: inkBands() + inkRowBand() in index.src.html; when a paper has no header row, the table columns now come from the paper's own ink (white gutters between columns), and each cell crop's height comes from the image row band, not from an OCR word box.
- Root cause found and fixed: the word-geometry fallback ran unconditionally inside `if(!cols||!cols.length)` and OVERWROTE whatever cols were already built. That is why the two earlier ink-projection attempts "never traced": they built cols and the next block replaced them. Guarded with `if((!cols||!cols.length)&&nW.length>=2...)`.
- Also fixed: name lines were joined from OCR words in TSV (left-to-right) order, so a right-to-left name came out reversed; they are now sorted by x descending like the item words.
- Measured on fixtures (headless Chrome, mock backend, 390x844): paper4 (no header) now reads 2 correct rows — أسمنت أسود 2 x 4200 (i0), طوب أحمر 1 x 2200 (i5); before this change it produced 2 junk rows (q1 p0 / q1 p8). paper3 (header) unchanged: 2 correct rows.
- Ink bands measured on paper4: [[44,211],[523,534],[669,712],[841,887]] -> item/qty/price/tot; row bands [299,336] and [384,421].
- STILL WRONG on paper4: the printed total reads 100 instead of 10600, so the review screen shows "الإجمالي مش مطابق" (rows sum 10,600); the customer name reads حسين عبد الله for حسن عبدالله.
- NOT DEPLOYED on purpose: his real papers are handwritten and header-less, which is exactly the path this change rewrites; his own photo was never supplied. Deploy only with his paper in hand.
- Backups: /downloads/cr/index.src.pre-ink.bak (deployed T208 source). Screenshot: /downloads/cr/p4_fix3.png. Debug harness: harness/crop.mjs (dumps the cell crops the reader used).

### T209 deploy (9 Dec 2026, 12:03)

Deployed T209 to Pages: served html md5 `86981c343e95643e73e18f7544d6db47`, stamp T209, `/api/users` and `/api/state` 401, shared API assert PASS.

Paper reader, header-less paper (paper4): 2 rows correct, customer name reads the stored «حسن عبدالله» via the customer match, total 10600 from the last ink band of the الإجمالي row, no mismatch banner. Header control (paper3): same 2 rows, name now also reads «حسن عبدالله» (it is printed on that paper).

Name fix points: `nameFixG` wraps `custMatchG` (0.8 threshold plus a 0.1 gap to the runner-up) at every place a row name or the paper customer is set: the three row pushes, `namesFromText`, the SR row build from the parsed JSON, and the review field render.

### T209b (9 Dec 2026, 12:06)

The review screen had no total of its own: the line under each row (`الإجمالي 8,400 · المدفوع 0 · الباقي 8,400`) is that row's own total, so a two-row paper showed 8,400 and 2,200 and nothing summed them. Added one line under the found-lines header: `إجمالي الورقة X · مجموع السطور Y` (paper total from the ink band, rows sum recomputed live), shown only when both are known. Two rows: 10,600 / 10,600, no banner. Three rows (third added on the screen): 10,600 / 15,100 and the mismatch banner names the difference.


### T240 (11 Dec 2026, 01:26) — the boot guard, the edit lint, and the reader port measured

- Live: `t240-boot-guard`, served index.html md5 `9f084fe0292e3e93d9dae38a59eb0144`, derived id `vab62347`, deploy verified. Preview `https://preview.almahdy-store.pages.dev` passed the same three gates before promotion.
- Boot guard: `/*boot-guard:start*/ ... /*boot-guard:end*/`, its own script tag before the app script. On an uncaught error or an unhandled rejection while the page loads it paints a card into `#m` (heading «التطبيق ما فتحش», plain-Arabic body, the error text, a «حدّث الصفحة» button) and removes `#spl`/`#efade` so the notice is not covered. It paints only when `#m` has rendered nothing, so an error thrown later from a working screen never wipes it.
- `gate/bootguard.mjs` copies the built tree, injects a throw at the top of the app script, loads the copy, and asserts the notice, the button, the error text, splash gone, `#m` not empty. Green on t240; red against the previous HEAD (no guard → "carries no boot guard", exit 1). A syntax-error variant (`const = ;`) also lands on the notice — both captured at 390 in `harness/bootshot.mjs`.
- `gate/lint-edits.mjs`: refuses a line that is only a keyword (async/await/function/…) and a left-margin line ending on an operator. Green on 4,887 lines of the real tree; red on a copy carrying tonight's exact bare `async` (index.html:1749) and on a dangling `=` line, exit 1 both.
- `deploy.sh` and `deploy-preview.sh` now run lint → smoke → boot guard before any upload; the preview promotes only after the same three pass on the preview URL. The smoke gate gained a row: the page did not fall back to the boot notice.
- Reader port measured through `localRead` in the shipped page (mock worker at :8811, demo session, 390x844): 2400 px fixture → 6 rows, names 6/6, items 5/6 (رمل read as دمل), paper order kept; 900 px → 6 rows, names 6/6, items 3/6 exact, no row dropped or merged at either scale.
- Quantity and price are null at both scales, and the limit is the bundled model, not the geometry: the header row and its four columns are found (الاسم/الصنف/الكمية/السعر), but `ara` alone cannot read Arabic-Indic digits. Measured on cell crops upscaled 6x-10x and binarized, psm 6/7/8/10/11/13, in both tesseract 4.1.1 and the shipped tesseract.js core: ١٠ comes back "٠١", ٤٢٠٠ comes back "9179.٠". Digits are ~12 px tall in a 2400 px frame. Numbers stay blank with the app's marker; nothing is invented.

### T241 (11 Dec 2026, 01:31) — which reader ran, the one-edit guess, and the fixture slot

- Live: `t241-reader-map`, served index.html md5 `34454e7e5265745fb1ebee804a04b9b1`, preview then promote, lint + smoke + boot guard green on both.
- The review screen now carries one line when the mobile reader produced the rows: «القراءة دي على قارئ الموبايل، وقارئ السحابة مش متاح دلوقتي — والموبايل مش بيقرا الأرقام، فالكمية والسعر فاضيين: اكتبهم في كل سطر. أول ما السحابة ترجع تشتغل، الأرقام هتتقرا لوحدها.» `READSRC` is set by the paper path (`local` / `cloud`), so the line is a fact about this read, not a guess.
- A bare «طوب» does not pick an item: it stays empty and the row says «اختار الصنف». That was already the app's behaviour (`tk.length<2` guard in `applyScan`); it is now proven on the app's own path instead of the harness's mapping.
- `oneEditItem`: when substring and similarity both miss, exactly one catalog item within one edit of the read text (length ≥3, normalized) is filled, and the row shows «الصنف ده متخمّن من اللي اتقري — راجع إنه صح» in amber. Changing the select clears the marker. Measured: «دمل» → رمل, `gi:1`; ambiguous cases return nothing.
- `harness/paperapp.mjs` drives the app's own `sendPaper` with a real File, cloud off, and dumps the app's `SR` rows plus the review screen at 390. Fixtures come from `harness/fixtures/` when it holds an image, otherwise the two synthetic files — a real photo dropped there is used with no code change.
- Measured through that path (390x844, mock worker, demo session): 2400 fixture → 6 rows, names 6/6, items 5/6 exact plus «طوب» left blank by design; 900 fixture → 6 rows, names 6/6, 5 exact plus one marked guess. The app re-renders every paper to 2400 px before reading (`shotOf(f,2400,…)`), so a 900 px file is read at 2400; that is why the 900 result is no worse than the 2400 one through the app, while the raw 900 bitmap through `localRead` gave 3/6.
- Numbers still blank on both, for the model reason recorded under T240.

### T243 (11 Dec 2026, 02:08) — a reader price never fills the field

- Live: `t243-price-gate`. A model-read price is a suggestion, never a fill: the price field arrives empty and the reader's number is shown beside it, with «استخدمه» when it is acceptable and «مرفوض» when it is not.
- Two gates on the suggestion, both in the app: a guess at or above 5x the catalog price (or at or below a fifth of it) cannot be accepted, and says so with the multiple («ده حوالي 10 أضعاف سعر القايمة»); a price whose quantity times it exceeds the paper's printed total cannot be accepted either (`scanChk`: «الكمية × السعر أكبر من إجمالي الورقة»). With no printed total the multiple check is the only gate, and the field still starts empty.
- Why: on our own printed fixture a vision model read every quantity correctly and put ٥٠٠٠ for ٥٠٠ and ٣٥٠٠ for ٣٥٠ - ten times, at 1024 and still at 2400. A wrong quantity is caught by the total; a wrong price looks exactly like a price.
- `harness/pricegate.mjs` feeds that exact model answer (six rows, the two inflated prices) through `applyScan` and drives the review screen: 9 PASS, 0 FAIL, exit 0 - six fields empty, six suggestions, the two inflated ones marked and refused, the other four accepted, the two still empty at the end, and the total rule refusing a typed 50,000 with the printed total present.
- Scope: this applies to the paper path. The invoice and voice paths still fill a model price directly; the same rule belongs there and has not been built or tested.
- Not done, held on purpose: the Workers AI measurement of `@cf/meta/llama-3.2-11b-vision-instruct`. The account's daily 10,000-neuron allocation was used up (code 4006, about 76,400 used today by another worker), so a call returns the same error and burns nothing. Main said do not retry until the allocation is back.

### T244 (11 Dec 2026, 02:10) — the price gate is symmetric and covers all three paths

- The band around the catalog price is now both directions: a reader price at or above 5x the catalog price, or at or below a fifth of it, cannot be accepted. The line says which way and by how much: «ده حوالي 10 أضعاف سعر القايمة» or «ده حوالي ١/10 من سعر القايمة».
- `priceGuess(raw,itemId)` is the one place that decides, and all three paths use it: the paper screen, the invoice screen (`ivPrice`) and the customer page. Voice goes through `applyScan` with mode paper, so it is covered by the paper branch.
- `harness/pricegate.mjs` now runs 18 assertions, exit 0: the paper case (six rows, two inflated prices, four accepted, two empty at the end), the mirror case (350 read as 35 refused and named as a fraction), the invoice case (5,000 and 35 both refused, 4,200 accepted), and the customer page (price empty, tenth price marked).
- Screens: `/downloads/cr/pricegate_390.png` (paper, one accepted and one refused) and `/downloads/cr/pricegate_invoice_390.png` (invoice, both directions refused beside an accepted one).

### T245 (11 Dec 2026, 02:12) — the refusal looks like a state, not a button

- «مرفوض» was a red pill in the same slot and size as «استخدمه», so on a phone it read as the thing to press - and pressing it is the one thing that must not happen. It is now an inert outlined chip, «مش هينفع»: no fill, no shadow, muted border, not focusable, nothing to press. The sentence above it stays red, because that is what carries the alarm.
- The accept message no longer floats over the row below: «اتحط في الخانة، راجعه» is written into the suggestion line under the price field it refers to, on the paper screen and the invoice screen alike.
- The refusal toast that remains only fires if `srPrice`/`ivPrice` is called on a refused row, which no control does any more; it is a guard, not a path.

### T246 (11 Dec 2026, 02:19) — the total, the dead toast, the date, one numeral system

- Live: `t246-invoice-read`, served index.html md5 `1ecbc558e9279f5ab0723fc2f8fb0a9c`, preview then promote, lint + smoke + boot guard green on the build and on the preview.
- **The total does not include a refused price.** `ivTot()` adds quantity × the row's own price, or the catalog price when the row has no price of its own; a refused suggestion never writes into the row, so it cannot reach the total. Asserted, not argued: the invoice fixture with one refused row in it totals 44,900 = 1,500 + 1,400 + 42,000, and the refused 5,000 would have made it 63,900. The same test asserts the screen says so out loud: «فيه 2 سطر بسعر القايمة — راجع السعر», because those two rows are counted at the catalog price, not at a price anyone read.
- **The refusal toast is deleted, not guarded.** `srPrice`/`ivPrice` return early on a refused row and no longer render anything; the state chip and the line under the field are the whole refusal.
- **The date is spelled, not numeric.** The invoice date field shows «11 ديسمبر 2026» inside the box, with the native picker still covering the whole field (invisible indicator) so tapping it opens the calendar as before. `12/11/2026` is gone: an Egyptian reads that as 12 November, and a paper invoice cannot carry a date that can be read two ways.
- **One numeral system.** The fraction reads «ده حوالي 1/10 من سعر القايمة» in Latin digits, beside «10 أضعاف» and «5,000» and «42,000» - the same digits everywhere on the screen.
- **The invoice rows keep the item the reader matched.** `applyScan`'s invoice branch stored the matched catalog item object in `it` while every other path stores its id, so the row's select never preselected it, the catalog price lookup missed, and any harvest reset `it` to empty. Found by the total assertion: two rows were contributing 0. Now `it` is the id, the select shows زلط / رمل / أسمنت, and those rows price at the catalog. This was live before T246 on the invoice path.
- **Field alignment.** The price and quantity inputs on the invoice screen are start-aligned (right in RTL), so the «السعر» placeholder sits where the number will sit.
- `harness/pricegate.mjs` now runs 21 assertions, exit 0, no FAIL: the paper case, the mirror case, the invoice case, the customer page, the total-unchanged-by-a-refused-row case, and the spelled-date case. The fixture's rows use the reader contract's own key (`item`); the earlier fixture used `n`, which is why the item never matched in the test.
- Screens: `/downloads/cr/pricegate_invoice_390.png` (toast gone, date spelled, items selected, total 44,900 with the catalog-price note) and `/downloads/cr/pricegate_390.png` (paper path, same refusal state).
- Still held: the Workers AI measurement (main said do not retry until the allocation is back).

### T247 (11 Dec 2026, 02:25) — the number the total uses is in the row, and the accept-all is below the rows

- Live: `t247-review-shape`, served index.html md5 `716b76b829d1b65993cb20ea7e4cc6d0`, preview then promote, lint + smoke + boot guard green.
- **The catalog price is in the row it prices.** An invoice row with no price of its own used to contribute the catalog price to الإجمالي while that number appeared nowhere except a count under the total. Each such row now says, under its fields: «مفيش سعر في السطر ده / الإجمالي بيحسبه بسعر القايمة: 500». The number that enters the total is visible where it is used; the line under the total stays as the second line of defence.
- **«اعتمد الكل» sits after the rows it accepts**, on the paper review screen. The count («الورقة فيها 6 سطور… اعتمدت 6») stays above the rows, where it belongs. Asserted by document order, not by eye: the control must come after the last row card.
- **The invoice row gives the item the room.** The select had been squeezed into 90 px and truncated to «أسمن...» at 390. The row is now two lines: the item on its own line, then quantity and price sharing the next line with the remove button. «أسمنت أسود · شكارة» reads in full at 390.
- `harness/pricegate.mjs`: 23 assertions, exit 0, no FAIL — the earlier 21 plus the catalog-price-in-the-row check (both 500 and 350 present in the screen text) and the accept-all document-order check.
- Screens: `/downloads/cr/pricegate_invoice_390.png` (two-line rows, catalog price under each unpriced row, total 44,900), `/downloads/cr/pricegate_390.png` (paper screen, top), `/downloads/cr/pricegate_paper_bottom_390.png` (paper screen scrolled to the last row, «اعتمد الكل» below it).

### T248 (11 Dec 2026, 02:28) — the paper total says "cannot check", and the refusal stops moving

- Live: `t248-paper-check`, served index.html md5 `4aee9f604cecd39f7023547595b31ed5`, preview then promote, lint + smoke + boot guard green.
- **The two screens now answer different questions on purpose.** The invoice builds a total, so an unpriced row becomes the catalog price and the row shows that number («الإجمالي بسعر القايمة: 500»). The paper screen checks a total written on the paper, so an unpriced row is **excluded** from the comparison and named: «الإجمالي مش ممكن يتأكد — فيه 5 سطور من غير سعر، فمجموع السطور ناقص، مقدرناش نقارنه بإجمالي الورقة». «الإجمالي مش مطابق» is only said when every row has a price and the sum still differs. Two sentences, because they are two facts.
- Same rule under the typed paper total (`sheetDiff`): with an unpriced row present it says it cannot compare instead of printing a difference.
- `mmBlank(L)` counts unpriced sale rows; `mmBanner` and `mmUpd` branch on it, so the banner changes as prices are typed without a re-render.
- **The refusal chip is the first thing on its line on both screens** — «مش هينفع» at the start (right in RTL), then the sentence, then «استخدمه» at the end when it applies. It used to sit right of the line on the invoice and left of it on the paper.
- **The invoice row is three lines instead of five**: item, then quantity and price, then one note. The catalog-price clause rides in the same sentence as the reader's number («· الإجمالي بسعر القايمة: 500»), kept on one line, and only stands alone when the row has no reader suggestion (a row added by hand).
- `harness/pricegate.mjs`: 27 assertions, exit 0, no FAIL. New: a blank price yields the cannot-check banner and not «مش مطابق»; with every row priced a difference is still «مش مطابق»; the chip is the first element of its line on the paper screen and on the invoice screen.
- Screens: `/downloads/cr/pricegate_paper_cantcheck_390.png` (the cannot-check banner over six rows), `/downloads/cr/pricegate_invoice_390.png` (three-line rows, chip first, catalog clause in the sentence), `/downloads/cr/pricegate_paper_bottom_390.png` (accept-all below the last row).

### T249 (11 Dec 2026, 02:35) — a correction: the reader was right and my ground truth was wrong

- **The correction first.** I reported twice (T243 here, and the 02:06 measurement) that the vision reader put ٥٠٠٠ where the paper said ٥٠٠ and ٣٥٠٠ where it said ٣٥٠, "ten times, in both directions". That was wrong, and the error was mine. The fixture really does print **٥٠٠٠** (زلط) and **٣٥٠٠** (رمل): zoomed to 4x, the cells carry four glyphs each — a ٥ or ٣, then a dot count of three and two. I had written the ground truth from a thumbnail where the third dot blurred into the second, and I recorded the catalog price (500, 350) instead of what the paper said. The catalog for those two items is 500 and 350, so the paper and the catalog disagree by ten, and the reader read the paper correctly.
- Ground truth for `/downloads/g_hi.jpg`, read off the cells at 4x: ٤٢٠٠ / ٢٢٠٠ / ٥٠٠٠ / ٤٨٠٠ / ٢٤٠٠ / ٣٥٠٠. Names and quantities unchanged.
- Measured again just now through the same path: `gemini-3-flash-preview` on the 2400 px fixture returned **all six prices correct** (4200, 2200, 5000, 4800, 2400, 3500), all six names, all six quantities. The earlier "35" came from my own harness fixture (`price:35` typed by me), not from the model.
- What the two refused rows actually were: a paper that says ten times the catalog price. The band refused them, said «ده حوالي 10 أضاف سعر القايمة», and left the field empty for him to decide - which is exactly the intended behaviour when the paper and the catalog disagree. The gate was right; my ground truth was wrong.
- Control experiment, to be sure the failure was not in the model's digits: the same six rows, same layout, same Arabic-Indic digits rendered in DejaVu Sans and sent through the same prompt came back **12/12 correct** on two sheets, one with a mixed 3- and 4-digit price column and one with an all-3-digit column. So no digit-width effect either.
- What is mock about the fixture: `/downloads/g_hi.jpg` is a table I rendered myself - printed type, Arabic-Indic digits, no handwriting, no folds, no shadow, no phone-camera distortion. A real yard paper is handwritten. Nothing here measures handwriting, and the cloud reader the app actually ships (Workers AI) is still held.
- **UI, from the same review:** the first two controls of a paper row (the line type and the name) were the only ones without labels - they now carry «نوع السطر» and «الاسم زي ما هو مكتوب على الورقة». On the invoice screen the customer name was printed twice (the typed name, then a dropdown showing the same name) - when the typed name matches a ledger customer the dropdown is replaced by «العميل في الدفتر: …» with a «تغيير» button that brings the list back; `ivHarvest` keeps the customer when the list is not on screen.
- `harness/pricegate.mjs`: 30 assertions, exit 0, no FAIL. New: both paper labels present; the invoice shows no second customer control and does say «العميل في الدفتر»; «تغيير» brings the list back.
- Live: `t249-labels`, served index.html md5 `f32a015d062ecb2052f88e36aeb93c81`, preview then promote, lint + smoke + boot guard green.

### T250 (11 Dec 2026, 02:37) — the ledger line stops repeating the name, and the invoice fixture stops lying

- Live: `t250-one-name`, served index.html md5 `2b5e69a88a1522baa91d09e6c162ac40`, preview then promote, lint + smoke + boot guard green.
- The invoice said the customer's name twice: once in the field he can edit, once in «العميل في الدفتر: الشيخ مهيدي». The ledger line now reads «مطابق لعميل في الدفتر» with «تغيير» beside it - it confirms the match without restating the name, and the name appears once, where he can change it.
- **The invoice test fixture was carrying a number the reader never produced.** `harness/pricegate.mjs` fed the invoice path `{"item":"رمل","qty":4,"price":35}` - a value typed by hand into the fixture - and the resulting screenshot showed «القارئ قرا 35», which reads as a reader that dropped a digit. It did not; nobody had measured that. The fixture now carries the reader's actual answer for this paper (5,000 and 3,500), and the down direction is its own case on its own feed, after the screenshot, so the picture shows only what a reader produced.
- `harness/pricegate.mjs`: 31 assertions, exit 0, no FAIL. New: a tenth of the catalog price is still refused on the invoice path, on a feed that is explicitly synthetic.
- What the shipped reader returns for this cell is **not measured**: the app's cloud reader is Workers AI (`api('photo')` → the worker), and its daily allocation is exhausted (code 4006). Every number in this file about model reads is Gemini through the same prompt, a stand-in, not the shipped path.
- Known hole, stated because the band cannot cover it: a digit drop that lands exactly on the catalog price (3,500 read as 350 where the catalog is 350) passes the band silently. The only cross-check that catches it is quantity × price against the printed paper total, and only when the paper prints one.

### T251 (11 Dec 2026, 02:41) — the row amount is a second check, and the units question answered

- Live: `t251-row-amount`, served index.html md5 `ffb523b6b517ab3bee86b8b95aef187d`, preview then promote, lint + smoke + boot guard green.
- **The units question, answered from the data.** The catalog holds زلط at 500 and رمل at 350, both per **متر**; the paper writes 5,000 and 3,500 with quantities 3 and 4 and no unit column. The app's own load conversion is a حمولة = 2 متر (4 for a جرار), so a factor of ten is not any conversion the app models. The two items that disagree are exactly the two sold by the sand/gravel load; the four sold by bag and by thousand match the catalog to the pound. That is a units mismatch between a paper priced per ten-cubic-metre load and a catalog priced per metre - not a reading error, and not two readings failing the same way. Until the catalog carries a per-load price for sand and gravel, the band will flag every sand row from that yard, which is how a signal becomes noise.
- **Row amount check.** The paper prompt already asks for `amount` per row; the invoice prompt did not, and now does (`_worker.js`). When a row carries a printed amount, quantity × price is checked against it: a suggested price that cannot reconcile cannot be accepted, and the row says why in red («مش مطابق: 4 × 3,500 = 14,000، والورقة مكتوب فيها 9,999»); when it reconciles the row says so in green. A row whose arithmetic disagreed inside `sanRows` keeps its printed amount as `amD` instead of being silently priced, and `scanChk` refuses it.
- When the paper prints no amount for any row, the review screen says it once at the top («الورقة دي مفيهاش مبلغ لكل سطر — الحساب مش ممكن يتأكد من الورقة») rather than skipping the check in silence; if only some rows carry one, the others say «مفيش مبلغ للسطر ده».
- Why it matters: a digit drop that lands exactly on the catalog price (3,500 read as 350 where the catalog is 350) passes the band and looks perfect. The row amount is the only thing that catches it.
- `harness/pricegate.mjs`: 36 assertions, exit 0, no FAIL. New: a price that does not reconcile cannot be accepted and the row says so; a price that does reconcile is accepted; a paper with no amounts says the arithmetic cannot be checked; a paper row whose amount disagrees is refused.
- Screens: `/downloads/cr/pricegate_invoice_amount_390.png` (a mismatched row refused with the printed amount named, a matching row accepted in green).

### T259 (11 Dec 2026, 12:28) — the accurate second pass was built, measured on both fixtures, and refused
- **A fact about the product, not the code:** the camera reads printed sheets and does not read his handwriting, and no cloud read we measured did either. Printed fixture: 6 of 6 rows, names and items. His page: one junk row («ب», qty 8) on the shipped on-device reader; Gemini four times gave rows 13/7/9/7, names on 3 of 6 lines, and invented the worker on 5 of 7. That is why the screen asks him to type the numbers and offers the name as a suggestion.
- **The second local pass** (deskew by row-projection, contrast stretch to the 2nd/98th percentile, crop to the writing, then the same reader) was built behind a «قراية أدق» toggle and measured with and without the crop: printed 6 rows -> 0 rows both ways; his page 1 junk row -> 4 junk rows with the crop, 2 without. Worse in both cases, so it was not shipped and the code was removed from the tree (the harness that measured it stays: `harness/accum.mjs`).
- **Why it failed, for whoever rebuilds it:** the deskew estimate picks the angle whose row projection is sharpest, and on a page with six long lines and a lot of white space that is the ruling or a wrong angle rather than the text, so the whole page is rotated by a wrong amount; the contrast stretch then costs the printed case the structure it had. Anyone trying this again should fix the angle estimate first and measure it on a printed page before touching a handwritten one.
- Nothing deployed in this tag; live remains `t258-suggest`.

### T257 (11 Dec 2026, 10:19) — the paper row is his four fields, and the paper screen stops asking for a price
- Live: `t257-four-fields`, served index.html md5 `9b916b7b52a26d281e673366355d8470`, preview then promote, routegate no FAIL on the live bytes, `/api/state` 401 JSON. The deploy was held from 10:02 while the owner's publishing stop was on and went out the moment it was lifted (ISO exception does not touch this lane).
- **He answered the shape question himself, at 09:58:** «كمية واسم وملاحظة والعامل» - quantity, name, note, worker, and no price on the sheet. So the row is those four: quantity typed, the name as written with the ledger binding, a note field that exists only when the paper has one, and the worker entered once for the page and applied to every line with the per-line select still available for a page with two workers. A row with a quantity and a name and no worker is complete and is not flagged.
- **No price on the paper screen at all.** The price field is gone (asserted: zero `.sp` in the DOM), the line says «السعر من قايمة الأسعار، مش من الورقة — مفيش خانة سعر هنا», and a line whose item has no catalog price stops with «الصنف ده مش متسعّر في القايمة — اكتب سعره الأول ومش هيتسجل بصفر» - never a zero and never a carried price.
- **The balance carried is the first thing on the screen** and is measured, not eyeballed: card bottom at 721 px of an 844 px viewport. Ledger figure per customer, an input for the figure written on his paper, and the difference as a number beside it («الفرق 200 · الورقة أكتر» in red, «مطابق» in green).
- **A paper line can carry two product columns.** His page has كيلو اسود and كيلو ابيض, so the row has a second (item, quantity) pair, each with its own picker, empty by default and ignored when empty. The second picker had been rendering the first pair's item because both selects were built from one list - fixed, and the row's own total now includes both pairs (10 × 4200 + 5 × 500 = 44500 measured).
- **Measured on his paper, field by field** (Gemini, the worker's prompt, his photo pre-processed as the app does): 7 rows for 6 written lines; name on 3 of 6; worker filled on 5 of 7 with four different people - the model reads the second name on a line as the worker, which is why the worker is a page-level field with the model's value as a suggestion; note on 2 of 7; quantity on 5 of 7 with ٨٣٠ read where the page says ٨٢٣. Limit stated to main: names and notes are the model's reading; only the quantities were checkable against my own read.
- Also in this stack: the empty fixed nav no longer draws a strip on the login (T254); the customer picker hides once the name binds, so a bound row shows the raw text and the match line rather than the same name three times (T256); the amount field is labelled «المدفوع مع البيع» on a sale and «المبلغ» elsewhere (T256).
- Gates: pricegate 40 assertions 0 failed, lint OK, routegate no FAIL, smoke OK on the local build and on the preview URL, boot guard OK.
- Not proven: an end-to-end committed sale. The harness runs the demo build where `op()` returns immediately, so the commit path is verified by reading the code, not by a stored sale. Said to main in those words and it stands.

### T253 (11 Dec 2026, 07:30) — the cloud reader the page could never reach is gone, and a gate now asks whether a claimed route is reachable

- Live: `t253-dead-route`, served index.html md5 `b2b8ad6fe771a82d3b75c7882d43d6a2`, build id `v4905dca`, preview (`preview.almahdy-store.pages.dev`) then promote; version.json on the edge reads `{"b":"t253-dead-route","id":"v4905dca"}`, `/api/state` 401 JSON.
- **The defect.** `CLOUDOK` was declared 0 and never assigned 1 in any commit in this repo's history (`git log -S'CLOUDOK=1'` returns nothing). Both photo paths were written `if(du&&!CLOUDOK){ …on-phone read… }` followed by a full cloud attempt, so the cloud attempt was unreachable in every build ever shipped: `/api/photo` was never called from the page, and the stock-photo path could not read anything at all. The product carried it as if it were a route.
- **Measured before deciding anything.** Shipped on-phone reader, his real page, three runs back to back on the mock backend in headless Chrome: 1 row of 6, the row is item «ب» with qty 8 and price 8, identical in all three runs, 0 numbers right. Same reader on the printed fixture: 6 of 6 rows, 6 names, 6 items, 0 of 24 numbers (every qty and price null). So the on-phone reader is a printed-text OCR that finds structure on print and has never produced a number.
- **Gemini on his page, four calls** (`gemini-3.5-flash-lite`, the LUCID project key, the worker's own `PRM.paper`, 899x1599 pre-processed as the app does it, 2.0-3.4 s): rows 13 / 7 / 9 / 7 — not stable. Prices 0 of 24 in all four, but his page has no prices: its columns are «كيلو اسود», «باقي الحساب», «كيلو ابيض» and the figures on it are quantities and running balances, so 24 was the fixture's number and does not exist on his page. What was stable is the names (احمد صالح, عبد الرحمن, محمد حوية, شريف عطوة, محمد سيف عطوة in all four runs); what was not is the numbers (run 3 placed 9 of ~12, run 1 invented 5000 three times and turned «٦٥ و١١» into 65.11, run 4 placed none) and the line segmentation.
- **The change.** The unreachable cloud attempt is removed from both photo paths, not left as a comment, together with the two messages that could only be reached through it (`PERR=='slow'`, the quota/noai modal) and the `err` variable they read. Behaviour is unchanged by construction: the removed code could not run.
- **`gate/routegate.mjs`**, wired into `deploy-preview.sh` and `deploy.sh` before the smoke gate. Three checks, each able to go red alone: (1) every `api('x')` call site in the built page is a route the built worker serves; (2) no upper-case flag that gates code is only ever assigned a falsy value — this is the CLOUDOK class, with a named build-time exemption for `DIAG` and its reason; (3) the route list in the gate (which routes are claimed on, which off and why) agrees with the bytes. Proven able to fail: on the bytes that were live before this deploy it reports `FAIL flag CLOUDOK is only ever assigned a falsy value (0 | 0 | 0) and it gates code` and `FAIL /api/photo is claimed off and the page calls it anyway`. On the bytes the edge serves now it reports `routegate: no FAIL`.
- Gates: lint OK, smoke OK on the local build and on the preview URL, boot guard OK, `routegate` no FAIL on the live bytes, `harness/pricegate.mjs` 39 assertions 0 failed.
- Not done, and next: the paper record shape. His page is name, quantity in, quantity out and a balance carried, not a priced invoice, so the paper screen should stop asking for a price per row; and the reader fallback is scoped to names only, local first, Gemini only when the on-phone read returns nothing usable, presented as a list he assigns rather than a filled table.

### T252 (11 Dec 2026, 06:09) — the scan stops putting numbers on the screen, and a name only binds when the ledger gives one answer

- Live: `t252-no-numbers`, served index.html md5 `eb7a5e7d7f878ffef55d6d6a86ad9aaf`, preview then promote, lint + smoke + boot guard green. version.json `{"b":"t252-no-numbers"}`, `/api/state` 401 JSON (worker up, shell page not standing in).
- **No number a scan did not read enters the review screen.** `applyScan` now builds every paper, invoice and customer-page row with an empty quantity, price 0 and amount 0. The model's price is not stored on the row at all, so there is nothing to suggest, nothing to fill and nothing for «اعتماد الكل» to accept: the suggestion block, the «استخدمه» button and the `srPrice`/`ivPrice` fill functions are gone, not dormant. Each of the three screens says it plainly in Arabic («القارئ بيساعدك في الأسماء والأصناف بس. الورقة فيها الكمية والسعر والمبلغ، وإحنا مش بنقراهم — اكتبهم بإيدك في كل سطر»). A number he types is still checked against the catalog band and against a total he types.
- **The count under the rows was vouching for work nobody did.** A paper scan filled the "approved" list with every row it had just read, so the screen could say «اعتمدت 6» before he touched anything. The list is now only what he approves, the count is derived from what was found minus what is still on the rows list, and the line reads «لقيت 6 سطور. ومفيش سطر منهم اتعتمد لسه — كل سطر بيتحفظ لما تدوس «اعتمد» عليه.»
- **The header's red-name promise was unenforced.** A name in no ledger arrived in normal colour with an empty suggestion strip. It now paints red with «الاسم ده مش في الدفتر — اختار عميل من القايمة أو اعمله جديد», and a name that matches says «مطابق لعميل في الدفتر: …» instead of offering itself as a button.
- **A name binds only when the ledger gives one answer.** `applyNames` used to fill names from the page text by position and then bind the nearest match at 0.86 similarity - which turned «احمد صالح» into «أحمد سالم», a different customer, while the screen simultaneously said the name was not in the ledger. There is no nearest match in the code now: exact name or a prefix of exactly one binds; a prefix shared by two ledger names binds nothing and shows both as buttons; anything else binds nothing and leaves the customer field on «اختار العميل».
- The row state reads «مقفول = لما تعتمده هيتحسب ويتخصم من المخزن» (future tense: stock moves only when the approve op is sent), and the entry button is «اعتماد السطور الجاهزة» rather than «اعتمد الكل», because it approves only the rows that pass and lists the rest with their own reason.
- Missing item and missing quantity are named separately: «اختار الصنف» / «اكتب الكمية».
- **The reader.** `readImage` tries the LUCID vision route first (`POST https://lucid-aethon.pages.dev/api/vision-read`, same prompt, same pre-processing), then a direct `env.GEMINI_KEY` if one is ever set, then Workers AI. `vision_cap` stops the reader and reports a quota; `model_spent` moves on; 502/503 are failures. The route answers 403 Cloudflare "error code: 1010" to a request with no User-Agent, so one is set explicitly - a worker's fetch sends none. Ceilings match each reader: 18 s Gemini, 12 s Workers AI, both under the app's 35 s wait, and a slow answer returns 504 «timeout» distinct from a 502 no-answer.
- **Measured on our own fixtures, not his hand:** Workers AI `@cf/meta/llama-3.2-11b-vision-instruct` 0 of 24 prices correct, row counts 8/1/2/6. Gemini `gemini-3-flash-preview` 12 of 24 (6/6 when it answered), the two misses were HTTP 429 daily quota (20 requests/day per model, free tier). Gemini `gemini-3.5-flash-lite` 17 of 24, 1.2-3.1 s. The LUCID route on our rendered sheet: 6 rows, 6 names, 6 prices, 2.7 s.
- **First real page from the yard (11 Dec, 06:00).** Seven rows for a page with six data lines plus a written header line; every item a mash of the line's text; no number placed in a number field. Two runs of the same reader returned 8 and 12 rows, and one returned «٦٠ و١١» as 71 - which is why the prompt now asks for `line` and forbids arithmetic in words. The page is a running account (goods in كيلو and طن and شكارة, a name, a note), not an invoice: the shape of the request is wrong for it before the reader is involved. That question is with the owner.
- **Rows must name their line.** A row with no `line`, or a line another row already claimed, is not a row: it goes to a card at the bottom («سطور القارئ جابها ومش عارف مكانها») which is not counted, not saved, and offers «حطّه سطر» or «امسحه». The double read was built and then removed - two runs of one reader agree on the same mistake and it spends half the daily scans; the independent witness has to be the paper.
- **`countInkLines` is in the page and off.** It counts written lines from the pre-processed canvas (ink bands against each pixel's own local background, no model, no network). On his page it says 8; on a clean synthetic page with 8 drawn lines it says 4. A threshold tuned on one page under one light is not a measurement, so nothing on the screen uses it until it has seen more pages than one.
- `harness/pricegate.mjs`: 39 assertions, exit 0, no FAIL.
- Screens: `/downloads/cr/noscangate_paper_390.png`, `noscangate_invoice_390.png`, `namerule_390.png`, `realpage_top_390.png`, `rp2_top.png` (his page through the app: seven rows, red name, empty customer).

## The one-publisher rule (21 Dec)

- **1.0.40 was published twice.** A local `dist` and the workflow's own tree stamped the same label, so two different sets of bytes both called themselves 1.0.40 and the store page and the APK could disagree while each looked right. The rule from it: **the workflow is the only publisher of the store.** A local build is for measuring, never for publishing; nothing is uploaded from this box by hand, and the version label is stamped in the tree the workflow builds, once.
- A version that names the app is a claim about a surface. When saying a version is live, say which surface it was read from: the page's `/version.json`, the download route's feed, or the APK inside the artifact. Only the last one is the app.

## The balance harness (21 Dec)

- `harness/bal.mjs` with `harness/d1.mjs`: the app's own worker in node, on 127.0.0.1, against an in-memory D1 and KV that answer the statements the worker issues (including the version predicate and `meta.changes` that `save()` depends on). The page it reads is the shipped page.
- Two entries and a payment: server 10,600 − 5,000 − 2,000 = 3,600, the page 3,600, and the screen shows the working («واصل 7,000 من 10,600 · عليه 3,600»).
- **A payment posted twice is refused, not counted.** The first version counted it twice (two log rows, balance 1,600). It now keys on the client's own id: a `custPay` carrying an id already recorded is refused with `dup`, the row stores `cid`, and the page's error map says «الدفعة دي متسجلة خلاص، مامسجّلتهاش تاني». The harness posts the same payment twice and gets one 200 and one 400 `dup`, one payment, balance 3,600, and the page reads 3,600. Note `gid()` only honours an id of 6-24 letters or digits, so the dedupe keys on the raw client id, not the stored row id. Whether the pay button can double-submit on a slow line is still not measured.
- `harness/navcheck.mjs`: the selected nav pill at 390×844 and 360×640 sits inside its track (pill 764–827 inside nav 759–832) and its label sits inside the pill (796–816); nothing clips. The header's top edge is at 0 in the harness because the harness frame has no status bar; the page's own top padding is 26px and the Android wrapper pads the window by the cutout top and the bottom inset, so the page is never under system UI.

## The row that never arrived (21 Dec)

- The five-column sheet's row «محمد سوية · جبس · 1 · نقل · عامل 1» parses as name, quantity 1 and worker read, with
  the item and the note empty. It is not the matcher refusing: the reader records every item it scores in
  `window.IRDBG`, and that row is not in the list at all - four items reach the matcher (أسمنت أ سود, طوب أحمر, زلط,
  طوب مخصوص) and جبس never does. So the item cell never arrived, and neither did the note «نقل».
- Every cell that did arrive on that sheet is four letters or more, or a number; the two that vanished are the two
  three-letter words. That points at the reader's own word handling, not at the item matcher, but which layer drops
  them (tesseract's word filter, the page's word collection, or the column band) is not yet measured - do not name a
  culprit before it is.
- The row is currently rendered as a sale with a blank item, quantity 1, price 0. That is the defect to fix first,
  and it does not depend on knowing the layer: a sale whose item cell is blank must refuse and name the sheet's own
  words on the card, the way an unplaceable line already does.
- `harness/reportread.mjs` prints the reader's own item log after the ledger sheet; that is how the four-item list
  above was measured.
- Where it is not dropped: `tsvWords` keeps every word tesseract emits at level 5 with no confidence filter and no
  length filter, and `tsvLines` groups them by row without dropping any. So the word «جبس» did not survive the OCR
  pass itself, or the column band put it somewhere that is never rendered - the collector is not the place to look
  for a length floor, which is what the first reading of this assumed. The next measurement is the TSV for that
  sheet: if «جبس» is in it, the band assignment lost it; if it is not, the OCR pass never read a three-letter word
  in that cell and the fix is a second read of the cell at a larger scale, not a filter.
