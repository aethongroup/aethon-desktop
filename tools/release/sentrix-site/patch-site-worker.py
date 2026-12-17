#!/usr/bin/env python3
"""Patch the live `sentrix` Worker so the install page stops handing out an old Android build.

Why this is a text patch and not a source edit: the Worker's source project is not in any repository
(see sentrix-engine/deployed/PROVENANCE.md). The repo holds a committed copy of the deployed script, but
the live script may have moved on since, and deploying the repo copy could roll the console back. So the
patch is applied to the LIVE script, and every anchor must be found exactly once or nothing is deployed.

The defect: the console's /dl route and its /dl/versions read GitHub releases through a table that asks
only for `sentrix-android-v`. IDENT's Android builds are published as `ident-android-v`, so the page and
its version labels both resolved to the last Sentrix Android build (2.2.15) while the router served 2.2.19.

A patch that is already in the live script counts as applied, not as a missing anchor: the page was fixed by
one deploy and every later run would otherwise fail on the anchors it had already replaced.

An entry may carry a fifth element, True, when the anchor legitimately appears more than once in the bundle (the
program directory is inlined twice, byte-identical). It is then replaced everywhere and the run reports the count.
Every other entry still needs exactly one occurrence.

usage: patch-site-worker.py <live script> <patched output>
exit: 0 patched or already applied, 2 an anchor was missing (nothing is written), 3 an anchor appeared more than once
"""
import sys

# (description, anchor, replacement) - each must appear exactly once in the live script.
PATCHES = [
    (
        "the Android release family: IDENT publishes ident-android-v, not sentrix-android-v",
        'android: slim(await byPrefix("sentrix-android-v"))',
        'android: slim(await byPrefix("ident-android-v")) || slim(await byPrefix("sentrix-android-v"))',
    ),
    (
        "the Android button points at the router, so the page cannot drift from the release",
        '<a class="b" href="/dl/android" data-t>Download for Android</a>',
        '<a class="b" href="https://aethon-dl.aethongroup.workers.dev/latest/sentrix/android" data-t>Download for Android</a>',
    ),
    (
        "the version label follows the button it belongs to",
        """add('a[href="/dl/android"]',v.android)""",
        """add('a[href="https://aethon-dl.aethongroup.workers.dev/latest/sentrix/android"]',v.android)""",
    ),
    (
        "desktop asset names: IDENT publishes IDENT-Setup.exe and IDENT-Linux-*, the old names stay matched",
        'windows: /^Sentrix-Setup.*\\.exe$/i, linux: /Sentrix-Linux.*\\.AppImage$/i',
        'windows: /^(?:IDENT|Sentrix)-Setup.*\\.exe$/i, linux: /(?:IDENT|Sentrix)-Linux.*\\.AppImage$/i',
    ),
    (
        "the tab row scrolls on its own and the workflow buttons wrap instead of pushing the card border off",
        ".tabs{padding:8px 10px 0;overflow-x:auto;flex-wrap:nowrap}.tabs button{flex:none}",
        ".tabs{padding:8px 10px 0;overflow-x:auto;flex-wrap:nowrap;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;scrollbar-width:thin}.tabs button{flex:none;white-space:nowrap}#wfb{flex-wrap:wrap!important;gap:6px}#wfb button{padding:8px 10px;font-size:12px}",
    ),
    (
        "the app can hide the Get-the-app link by marking itself as the app",
        "html,body{max-width:100%;overflow-x:hidden}pre{max-width:100%}",
        "html,body{max-width:100%;overflow-x:hidden}pre{max-width:100%}html[data-inapp] #getapp{display:none}",
        "html[data-inapp] #getapp{display:none}",
    ),
    (
        "the Get-the-app link and its separator are one element, so hiding it leaves no orphan dot",
        '<footer style="text-align:center;padding:18px;font-size:12px"><a href="/get" style="color:#94a0bd">Get the app (Android, Windows, Mac, Linux)</a> &middot; ',
        '<footer style="text-align:center;padding:18px;font-size:12px"><span id="getapp"><a href="/get" style="color:#94a0bd">Get the app (Android, Windows, Mac, Linux)</a> &middot; </span>',
    ),
    (
        "one sentence instead of a stacked prompt: the detail card waits until a workflow is picked, and the sentence carries its own Arabic",
        "$('#list').textContent=T(st.usersEnabled?'Log in first.':'Connect or create the admin.')",
        "var _d=$('#detail');if(_d)_d.style.display=st.usersEnabled?'none':'';try{AR['Log in first, then pick a workflow.']='\\u0633\\u062c\\u0651\\u0644\\u0020\\u062f\\u062e\\u0648\\u0644\\u0020\\u0627\\u0644\\u0623\\u0648\\u0644\\u060c\\u0020\\u0648\\u0628\\u0639\\u062f\\u064a\\u0646\\u0020\\u0627\\u062e\\u062a\\u0627\\u0631\\u0020\\u0623\\u062a\\u0645\\u062a\\u0629\\u002e'}catch(e){}$('#list').textContent=T(st.usersEnabled?'Log in first, then pick a workflow.':'Connect or create the admin.')",
        "Log in first, then pick a workflow.",
    ),
    (
        "the version list asks the router for the Android build instead of trusting the release feed",
        "async function latestReleases(env) {",
        "async function routerVersion() {\n  try {\n    const r = await fetch(\"https://aethon-dl.aethongroup.workers.dev/version/sentrix/android\", { signal: AbortSignal.timeout(5e3) });\n    if (!r.ok) return null;\n    const j = await r.json();\n    const s = String(j && j.version || \"\");\n    return /^\\d+\\.\\d+\\.\\d+$/.test(s) ? s : null;\n  } catch (e) {\n    return null;\n  }\n}\n__name(routerVersion, \"routerVersion\");\n__name2(routerVersion, \"routerVersion\");\nasync function latestReleases(env){",
        "__name2(routerVersion, \"routerVersion\");",
    ),
    (
        "a network failure reads as a plain sentence, not the browser's own error string, and it is the only place errors are turned into text",
        "async function api(m,p,b){",
        "function errText(e) {\n  const s = String((e && e.message) || '');\n  if (!s || /failed to fetch|networkerror|load failed|fetch|aborted|timeout|network connection/i.test(s))\n    return (typeof window.T === 'function' ? window.T : function (x) { return x; })('The server could not answer just now. Try again.');\n  return s;\n}\n/* errText runs in the page script, where the bundler helpers do not exist */\nasync function api(m,p,b) {",
        "function errText(e) {",
    ),
    (
        "the plain sentence must not call a T that only exists inside the console's own scope - that was a ReferenceError on every failed request",
        "    return T('The server could not answer just now. Try again.');",
        "    return (typeof window.T === 'function' ? window.T : function (x) { return x; })('The server could not answer just now. Try again.');",
        "typeof window.T === 'function' ? window.T",
    ),
    (
        "the page script has no __name helper, so the two bundler calls after errText are removed - they threw ReferenceError and took the whole console with them",
        "__name(errText, \"errText\");\n__name2(errText, \"errText\");",
        "/* errText runs in the page script, where the bundler helpers do not exist */",
        "/* errText runs in the page script",
    ),
    (
        "the fetch in api() turns a dropped connection into that sentence instead of throwing the engine's TypeError",
        "body:b===undefined?undefined:JSON.stringify(b)});const j=await r.json()",
        "body:b===undefined?undefined:JSON.stringify(b)}).catch(function(net){throw new Error(errText(net))});const j=await r.json()",
    ),
    (
        "the workflow list says the server could not answer and offers a retry, instead of printing the raw error",
        "catch(e){$('#list').textContent=e.message}",
        "catch(e){console.warn(e);const _l=$('#list');_l.textContent=errText(e);_l.append(el('button',{class:'g',style:'margin-top:8px',onclick:()=>loadList()},'Retry'))}",
    ),
    (
        "a failed view says the same thing and offers a retry, instead of printing the raw error",
        "catch(e){v.replaceChildren(el('div',{class:'failed'},e.message))}",
        "catch(e){console.warn(e);v.replaceChildren(el('div',{class:'mut'},errText(e)),el('button',{class:'g',onclick:()=>show()},'Retry'))}",
    ),
    (
        "/dl/versions reports the Android version the router is actually serving",
        'return new Response(JSON.stringify({ desk: v(r.desk), mac: v(r.mac), android: v(r.android) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });',
        'const _rv = await routerVersion();\n      return new Response(JSON.stringify({ desk: v(r.desk), mac: v(r.mac), android: _rv || v(r.android) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });',
    ),
    (
        # The program directory is inlined twice in the bundle (the Worker body and the console's copy of it) and
        # both copies are byte-identical, so this anchor is replaced everywhere it appears instead of once. A fifth
        # element of True is what allows that; every other entry still needs exactly one.
        "the CORTEX tile points at the project that serves CORTEX, not at the one deleted on 2026-12-12",
        '"id": "cortex","name": "CORTEX","line": "An integrated digital environment: OS, WORLD, NETWORK, IDENTITY, CREATOR, MARKET.","href": "https://omniverse-6av.pages.dev/"',
        '"id": "cortex","name": "CORTEX","line": "An integrated digital environment: OS, WORLD, NETWORK, IDENTITY, CREATOR, MARKET.","href": "https://cortex-datum.pages.dev/"',
        '"id": "cortex","name": "CORTEX","line": "An integrated digital environment: OS, WORLD, NETWORK, IDENTITY, CREATOR, MARKET.","href": "https://cortex-datum.pages.dev/"',
        True,
    ),
]


def main() -> int:
    src, dst = sys.argv[1], sys.argv[2]
    text = open(src, encoding="utf-8").read()
    already = 0
    for entry in PATCHES:
        what, anchor, repl = entry[0], entry[1], entry[2]
        # A fifth element of True means the anchor is legitimately repeated in the bundle and every copy is replaced.
        every = bool(entry[4]) if len(entry) > 4 else False
        # An entry may carry a fourth element: a plain-ASCII marker proving the patch is in the live script.
        # Comparing the replacement itself fails when the replacement holds non-ASCII text (the live bundle
        # does not keep Arabic byte-identical to this file) or when the replacement is edited after a deploy.
        marker = entry[3] if len(entry) > 3 else repl
        # The marker is checked before the anchor: a patch whose replacement keeps part of the anchor text
        # would otherwise be applied again on every run, and two copies of a function is a syntax error in
        # a module. Already applied wins over the anchor still being there.
        if text.count(marker) >= 1:
            print("already applied: %s" % what)
            already += 1
            continue
        n = text.count(anchor)
        if n == 0:
            print("FAIL: anchor not found, nothing written: %s" % what)
            print("  looked for: %s" % anchor)
            return 2
        if n > 1 and not every:
            print("FAIL: anchor appears %d times, nothing written: %s" % (n, what))
            return 3
        text = text.replace(anchor, repl)
        print("patched: %s%s" % (what, " (%d copies)" % n if n > 1 else ""))
    if already == len(PATCHES):
        print("nothing to patch: the live script already carries every patch")
    open(dst, "w", encoding="utf-8").write(text)
    print("wrote %s (%d bytes)" % (dst, len(text.encode())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
