#!/usr/bin/env python3
"""The live worker's vars are the truth, not the config file - so compare them.

`wrangler deploy --keep-vars` keeps any var that is no longer in the config. Measured 2026-12-22 on
Al-Hayat's rooms worker: a var deleted from wrangler.jsonc stayed live on the worker, and a route the
config said was off was still open. Deleting a line closes nothing, and nothing in the repository can
tell you that, because the repository is the side that drifted.

So this asks the worker. For every binding the config declares and every binding the worker holds, it
names the difference in both directions:
  live, not declared      - a var that survived its own removal (the keep-vars footgun), or was set by hand
  declared, not live      - a var the next deploy will add, so what runs now is not what the tree says

Exit 1 on a difference, 3 when either side could not be read (naming which), 0 when they agree.
The instrument is the Cloudflare API and the config file; neither is a statement about the other.

The live side is the bindings of the version the deploy just created, named with --version-id (wrangler
prints it). Without that flag it reads the worker's settings, and an empty settings list for a worker the
config binds is COULD-NOT-RUN rather than drift: on 2026-12-22 the settings read answered one second after
an upload without the new version's bindings, and five bindings the deploy had just attached were reported
as five absences.

usage:
  worker-vars-drift.py --config alhayat-room/deploy/wrangler.jsonc --worker alhayat-room --version-id <id>
  worker-vars-drift.py --config alhayat-room/maktab/wrangler.toml --worker ah-maktab [--account ID]
  worker-vars-drift.py --config ... --worker ... --live-file /tmp/settings.json   (offline, for a fixture)
  worker-vars-drift.py --self-test
"""
import json
import os
import subprocess
import sys
import urllib.request

# Bindings that are configuration, not secrets, and that the API reports. A secret is never compared:
# the API returns its name and never its value, and a name is all this needs.
def declared_jsonc(config_path):
    """wrangler.jsonc, which is what this fleet's Workers actually use.

    JSON.parse does not accept the comments wrangler allows, so they are removed here - outside strings
    only, because a `//` inside a URL is not a comment. A file this cannot parse is a could-not-run: a
    parser that quietly skipped a section would report a declared var as absent.
    """
    try:
        raw = open(config_path, encoding='utf-8').read()
    except OSError as exc:
        print(f'COULD-NOT-RUN: {config_path} could not be read ({exc})')
        sys.exit(3)
    out_chars, i, n, in_str, esc = [], 0, len(raw), False, False
    while i < n:
        c = raw[i]
        nxt = raw[i + 1] if i + 1 < n else ''
        if in_str:
            out_chars.append(c)
            if esc:
                esc = False
            elif c == '\\':
                esc = True
            elif c == '"':
                in_str = False
            i += 1
            continue
        if c == '"':
            in_str = True
            out_chars.append(c)
            i += 1
            continue
        if c == '/' and nxt == '/':
            while i < n and raw[i] != '\n':
                i += 1
            continue
        if c == '/' and nxt == '*':
            i += 2
            while i + 1 < n and not (raw[i] == '*' and raw[i + 1] == '/'):
                i += 1
            i += 2
            continue
        out_chars.append(c)
        i += 1
    try:
        cfg = json.loads(''.join(out_chars))
    except Exception as exc:
        print(f'COULD-NOT-RUN: {config_path} could not be parsed as JSONC ({exc}), so nothing was compared')
        sys.exit(3)
    out = {}
    for v in (cfg.get('vars') or {}):
        out[v] = 'var'
    for item in ((cfg.get('durable_objects') or {}).get('bindings') or []):
        if item.get('name'):
            out[item['name']] = 'do'
    for key, kind in (('kv_namespaces', 'kv'), ('d1_databases', 'd1'), ('r2_buckets', 'r2'), ('queues', 'queue')):
        for item in cfg.get(key, []) or []:
            if item.get('binding'):
                out[item['binding']] = kind
    for item in ((cfg.get('assets') or {}).get('binding') and [{'binding': cfg['assets']['binding']}] or []):
        out[item['binding']] = 'assets'
    return out


def declared(config_path):
    if config_path.endswith(('.jsonc', '.json')):
        return declared_jsonc(config_path)
    try:
        import tomllib
    except ImportError:                                     # python < 3.11
        return _declared_fallback(config_path)
    try:
        with open(config_path, 'rb') as fh:
            cfg = tomllib.load(fh)
    except Exception as exc:
        print(f'COULD-NOT-RUN: {config_path} could not be parsed ({exc}), so nothing was compared')
        sys.exit(3)
    out = {}
    for v in cfg.get('vars', {}) or {}:
        out[v] = 'var'
    # EVERY TABLE IN TABLE_KIND, not the five this started with. The map above was widened on 2026-12-22 for
    # [[analytics_engine_datasets]] and only the fallback parser was changed with it, so this path - the one
    # a python with tomllib takes, which is the one CI takes - still read five tables and reported the
    # router's DL_ANALYTICS as LIVE AND NOT DECLARED on every deploy. Measured on run 51105145797: the fix
    # was on main, the run included it, and the check still refused. One map, read by both paths, or the
    # next table added goes missing in one of them again.
    for key, kind in TABLE_KIND.items():
        for item in cfg.get(key, []) or []:
            name = item.get('binding') if isinstance(item, dict) else None
            if name:
                out[name] = kind
    # durable_objects keeps its bindings one level down, in a nested table, so it is not in TABLE_KIND's shape
    # - and it is the one table that spells the binding's name `name`, not `binding`. Measured 2026-12-26 on
    # run 51997204307: both router configs declare [[durable_objects.bindings]] name = "BUILD_STATUS", this
    # read `binding` only, found nothing, and reported BUILD_STATUS as LIVE AND NOT DECLARED on both names -
    # the same false finding, in the same check, as the [[analytics_engine_datasets]] one of 2026-12-22. A
    # table whose key is spelled differently from its siblings has to be read with its own spelling.
    for item in ((cfg.get('durable_objects') or {}).get('bindings') or []):
        name = (item.get('binding') or item.get('name')) if isinstance(item, dict) else None
        if name:
            out[name] = 'do'
    return out


# EVERY BINDING TABLE WRANGLER CAN DECLARE, not the four this started with. Measured 2026-12-22 on run
# 51100993560: the router's config declares DL_ANALYTICS in [[analytics_engine_datasets]] and this map did not
# know that table, so the binding was read as absent from the config and reported as LIVE AND NOT DECLARED - a
# true fact about the parser wearing the words of a real finding. A binding table missing from this map turns
# every correct deploy into a red, and a red that is wrong teaches the next person to bypass the check.
TABLE_KIND = {'kv_namespaces': 'kv', 'd1_databases': 'd1', 'r2_buckets': 'r2', 'queues': 'queue',
              'analytics_engine_datasets': 'analytics_engine', 'services': 'service',
              'vectorize': 'vectorize', 'hyperdrive': 'hyperdrive', 'dispatch_namespaces': 'dispatch'}
VARS_KEY = __import__('re').compile(r'^\s*([A-Za-z0-9_]+)\s*=')


def _declared_fallback(config_path):
    """A minimal reader for the two shapes this compares, for a python without tomllib.
    It reads `[vars]` and the binding tables, and it REFUSES rather than guessing: anything it does not
    understand in those sections is a could-not-run, because a parser that quietly skips a line reports a
    binding as absent when it was declared."""
    import re
    out, section = {}, None
    try:
        lines = open(config_path, encoding='utf-8').read().split('\n')
    except OSError as exc:
        print(f'COULD-NOT-RUN: {config_path} could not be read ({exc})')
        sys.exit(3)
    for raw in lines:
        line = raw.split('#', 1)[0].rstrip()
        if not line.strip():
            continue
        # `vars = { A = "1", B = "2" }` - an inline table, which is how the fixtures and some configs write it
        m = re.match(r'^\s*vars\s*=\s*\{(.*)\}\s*$', line)
        if m:
            for pair in re.findall(r'([A-Za-z0-9_]+)\s*=', m.group(1)):
                out[pair] = 'var'
            continue
        m = re.match(r'^\s*\[\[?([A-Za-z0-9_.]+)\]\]?\s*$', line)
        if m:
            section = m.group(1)
            if section in ('vars', 'kv_namespaces', 'd1_databases', 'r2_buckets', 'queues'):
                continue
            if section == 'durable_objects.bindings':
                continue
            if section.startswith('env.'):
                section = None
                continue
            section = None if section not in TABLE_KIND else section
            continue
        if section == 'vars':
            m = VARS_KEY.match(line)
            if m:
                out[m.group(1)] = 'var'
            continue
        if section == 'durable_objects.bindings':
            # this table spells it `name`, and the parser above spelled it `binding` - see the note there
            m = re.match(r'^\s*name\s*=\s*"([^"]+)"', line)
            if m:
                out[m.group(1)] = 'do'
            continue
        if section in TABLE_KIND:
            m = re.match(r'^\s*binding\s*=\s*"([^"]+)"', line)
            if m:
                out[m.group(1)] = TABLE_KIND[section]
            continue
    return out


def live(worker, account, live_file=None, version_id=None, floor=()):
    """The live side: the bindings of the version this deploy created, when it is named.

    READ THE OBJECT THE DEPLOY MADE, NOT THE SURFACE THAT MAY NOT HAVE CAUGHT UP. Measured 2026-12-22 on
    run 51070658057: the deploy printed all five of alhayat-room's bindings and the version id it created,
    and this check read /workers/scripts/alhayat-room/settings a second later, got a 200 whose bindings did
    not yet list the new version's, and reported five FAILs - ASSETS among them, which a Worker cannot lose
    without the site failing. The next run of the same workflow passed with the same tree. The worker was
    never wrong; the check read the wrong object at the wrong moment.
    """
    if live_file:
        try:
            body = open(live_file, encoding='utf-8').read()
        except OSError as exc:
            print(f'COULD-NOT-RUN: {live_file} could not be read ({exc}), so the live side was not compared')
            sys.exit(3)
    else:
        token = os.environ.get('CF_API_TOKEN') or os.environ.get('CLOUDFLARE_API_TOKEN')
        if not token:
            print('COULD-NOT-RUN: no CF_API_TOKEN or CLOUDFLARE_API_TOKEN, so the worker was not asked '
                  'and nothing was compared. A missing token is not a worker with no vars.')
            sys.exit(3)
        if version_id:
            url = (f'https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/'
                   f'{worker}/versions/{version_id}')
            what = f'version {version_id} of worker {worker}'
        else:
            url = (f'https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/'
                   f'{worker}/settings')
            what = f'worker {worker}'
        req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}'})
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                body = resp.read().decode()
        except Exception as exc:
            print(f'COULD-NOT-RUN: the Cloudflare API did not answer for {what} ({exc}), so '
                  f'nothing was compared. This is a fact about the read, not about the worker.')
            sys.exit(3)
    try:
        doc = json.loads(body)
    except Exception as exc:
        print(f'COULD-NOT-RUN: the settings response was not JSON ({exc}), so nothing was compared')
        sys.exit(3)
    result = (doc.get('result') or {}) if isinstance(doc, dict) else {}
    # A VERSION CARRIES ITS BINDINGS UNDER resources.bindings; the settings endpoint carries them flat. Both
    # shapes are read, and neither is guessed: a document with neither is a read that did not happen.
    bindings = result.get('bindings')
    if bindings is None:
        bindings = (result.get('resources') or {}).get('bindings')
    if bindings is None:
        print(f'COULD-NOT-RUN: the response carries no bindings at result.bindings or result.resources.bindings '
              f'({"version " + version_id if version_id else "settings"}), so the live side was not read')
        sys.exit(3)
    # THE FLOOR, NOT THE FIX. An empty list is a real answer only for a worker whose config binds nothing. For
    # a worker the config binds, an empty list means the read came back about something else - which is exactly
    # what happened on 51070658057 - and that is a read that failed, never five reds. With --version-id this
    # should never fire; if it does, the read can still come back empty and we learn it.
    if not bindings and floor:
        print(f'COULD-NOT-RUN: {"version " + version_id if version_id else "the live settings"} reports no '
              f'bindings at all, and the config declares {len(floor)} ({", ".join(sorted(floor))}). An empty '
              f'live list is not a worker with no bindings - it is a read that did not see them - so nothing '
              f'is called drift here.')
        sys.exit(3)
    return {b.get('name'): b.get('type', '?') for b in bindings if b.get('name')}


def compare(worker, dec, liv, allow=()):
    """allow: names that are live-only ON PURPOSE - the ones --keep-vars exists to protect. They are named
    in the output rather than dropped, because a difference that is not printed is a difference nobody
    knows about."""
    kept = sorted(k for k in liv if k not in dec and k in allow)
    live_only = sorted(k for k in liv if k not in dec and k not in allow)
    decl_only = sorted(k for k in dec if k not in liv)
    if kept:
        print(f'kept by --keep-vars, not drift: {", ".join(kept)}')
    if not live_only and not decl_only:
        print(f'ok {worker}: {len(dec)} declared binding(s), {len(liv)} live, the same names')
        return 0
    for k in live_only:
        print(f'FAIL {worker}: "{k}" is LIVE and not declared ({liv[k]}). '
              f'A var removed from the config stays live under --keep-vars, so deleting the line closed nothing.')
    for k in decl_only:
        print(f'FAIL {worker}: "{k}" is declared and NOT live ({dec[k]}). What runs now is not what the tree says.')
    print(f'FAIL {worker}: {len(live_only)} live-only, {len(decl_only)} declared-only')
    return 1


def _self_test_body():
    import tempfile
    cfg = 'vars = { AH_MAKTAB = "0", KEEP = "1" }\n'
    with tempfile.NamedTemporaryFile('w', suffix='.toml', delete=False) as fh:
        fh.write(cfg)
        path = fh.name
    dec = declared(path)
    cases = [
        ('agree', {'bindings': [{'name': 'AH_MAKTAB', 'type': 'plain_text'},
                                {'name': 'KEEP', 'type': 'plain_text'}]}, 0),
        ('live has a var the config dropped', {'bindings': [
            {'name': 'AH_MAKTAB', 'type': 'plain_text'}, {'name': 'KEEP', 'type': 'plain_text'},
            {'name': 'AH_INBOX', 'type': 'plain_text'}]}, 1),
        ('config declares a var the worker lacks', {'bindings': [
            {'name': 'KEEP', 'type': 'plain_text'}]}, 1),
    ]
    # A BINDING TABLE THE MAP KNOWS, READ BY THE PATH CI TAKES. The router's config declares DL_ANALYTICS in
    # [[analytics_engine_datasets]]; the map was widened for it on 2026-12-22 and only the fallback parser was
    # changed, so every deploy still reported the binding as LIVE AND NOT DECLARED while the fix sat on main.
    # This case fails if declared() stops reading the table, whichever python runs it.
    with tempfile.NamedTemporaryFile('w', suffix='.toml', delete=False) as fh:
        fh.write('name = "router"\n\n[[analytics_engine_datasets]]\nbinding = "DL_ANALYTICS"\ndataset = "dl"\n')
        analytics_cfg = fh.name
    got = declared(analytics_cfg)
    if got.get('DL_ANALYTICS') != 'analytics_engine':
        print(f'FAIL self-test: a config declaring [[analytics_engine_datasets]] binding DL_ANALYTICS was read as '
              f'{got.get("DL_ANALYTICS")!r}, so the binding is invisible and every deploy is refused as drift')
        return 1
    print('PASS self-test: a binding declared in [[analytics_engine_datasets]] is read as a declared binding')
    # THE TABLE THAT SPELLS IT `name`. Measured 2026-12-26 on run 51997204307: both router configs declare
    # BUILD_STATUS in [[durable_objects.bindings]] with `name =`, the reader looked for `binding`, and the check
    # reported the binding as LIVE AND NOT DECLARED on both names and rolled both back. This case fails if
    # either parser stops reading that spelling, and it asserts the count so an empty read cannot pass it.
    with tempfile.NamedTemporaryFile('w', suffix='.toml', delete=False) as fh:
        fh.write('name = "router"\n\n[[durable_objects.bindings]]\nname = "BUILD_STATUS"\nclass_name = "BuildStatus"\n')
        do_cfg = fh.name
    do_dec = declared(do_cfg)
    if do_dec.get('BUILD_STATUS') != 'do':
        print(f'FAIL self-test: a config declaring [[durable_objects.bindings]] name = "BUILD_STATUS" was read as '
              f'{do_dec.get("BUILD_STATUS")!r}, so the binding is invisible and every deploy is refused as drift')
        return 1
    print(f'PASS self-test: a binding declared in [[durable_objects.bindings]] with name = is read as a declared binding ({len(do_dec)} binding(s) read)')
    # JSONC: the shape this fleet's Workers use, with both comment forms and a // inside a URL
    import tempfile as _tf
    with _tf.NamedTemporaryFile('w', suffix='.jsonc', delete=False) as fh:
        fh.write('{\n  // a line comment\n  "name": "x",\n  /* a block comment */\n'
                 '  "vars": { "AH_MAKTAB": "0", "URL": "https://a//b" },\n'
                 '  "durable_objects": { "bindings": [ { "name": "ROOM", "class_name": "Room" } ] }\n}\n')
        jsonc_path = fh.name
    dec_jsonc = declared(jsonc_path)
    jsonc_ok = dec_jsonc.get('AH_MAKTAB') == 'var' and dec_jsonc.get('ROOM') == 'do' and dec_jsonc.get('URL') == 'var'
    print(f'{"PASS" if jsonc_ok else "FAIL"} self-test: a wrangler.jsonc is read with its comments stripped '
          f'and a // inside a string kept')
    rc = 0 if jsonc_ok else 1
    import contextlib as _cl, io as _io
    _buf = _io.StringIO()
    with _cl.redirect_stdout(_buf):
        kept_rc = compare('fixture', {'A': 'var'}, {'A': 'plain_text', 'BRIDGE_URL': 'plain_text'},
                          allow=['BRIDGE_URL'])
    kept_ok = kept_rc == 0 and 'kept by --keep-vars' in _buf.getvalue() and 'BRIDGE_URL' in _buf.getvalue()
    print(f'{"PASS" if kept_ok else "FAIL"} self-test: a var kept on purpose is named and does not fail the check')
    rc |= 0 if kept_ok else 1
    # AN EMPTY LIVE LIST IS A FAILED READ, NOT A WORKER WITH NOTHING BOUND. The case that made this defect
    # visible: the settings read answered with no bindings while the config declared five.
    import contextlib as _cl2, io as _io2, tempfile as _tf2
    with _tf2.NamedTemporaryFile('w', suffix='.json', delete=False) as fh:
        json.dump({'result': {'bindings': []}}, fh)
        empty_path = fh.name
    try:
        live('fixture', 'acct', empty_path, None, ['AH_MAKTAB', 'ASSETS'])
        floor_rc = 0
    except SystemExit as exc:
        floor_rc = exc.code
    floor_ok = floor_rc == 3
    print(f'{"PASS" if floor_ok else "FAIL"} self-test: an empty live bindings list for a worker the config '
          f'binds is COULD-NOT-RUN (exit {floor_rc}, wanted 3), not one red per binding')
    rc |= 0 if floor_ok else 1
    # AND A VERSION'S OWN SHAPE IS READ, because that is the object the deploy made.
    with _tf2.NamedTemporaryFile('w', suffix='.json', delete=False) as fh:
        json.dump({'result': {'id': 'v1', 'resources': {'bindings': [
            {'name': 'AH_MAKTAB', 'type': 'plain_text'}, {'name': 'KEEP', 'type': 'plain_text'}]}}}, fh)
        ver_path = fh.name
    ver = live('fixture', 'acct', ver_path, 'v1', ['AH_MAKTAB', 'KEEP'])
    ver_ok = ver == {'AH_MAKTAB': 'plain_text', 'KEEP': 'plain_text'}
    print(f'{"PASS" if ver_ok else "FAIL"} self-test: a version\'s bindings are read from resources.bindings')
    rc |= 0 if ver_ok else 1
    total, passed = 7, (2 if jsonc_ok and kept_ok else (1 if jsonc_ok or kept_ok else 0)) + (1 if floor_ok else 0) + (1 if ver_ok else 0)
    for name, doc, want in cases:
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as fh:
            json.dump({'result': doc}, fh)
            lf = fh.name
        # the fixture is SUPPOSED to drift, so its report is captured: a self-test that prints FAIL beside
        # PASS reads as a failing test to everyone who scrolls past it
        import contextlib, io
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            got = compare('fixture', dec, live('fixture', 'acct', lf))
        ok = (got == want)
        print(f'{"PASS" if ok else "FAIL"} self-test: {name} (exit {got}, wanted {want})')
        rc |= 0 if ok else 1
        passed += 1 if ok else 0
    return rc


def self_test():
    """THE COUNT IS THE MEASUREMENT, NOT A NUMBER BESIDE IT. This function's own summary line was a hand-kept
    arithmetic - `total, passed = 7, ...` - and by 2026-12-26 it printed 7/7 while nine PASS lines had run:
    every case added since was invisible to the count. It now reads the cases it printed, so a case that runs
    is counted and a case that silently stops running shows up as a smaller total rather than a green."""
    import io, contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc = _self_test_body()
    out = buf.getvalue()
    print(out, end='')
    lines = out.splitlines()
    p = sum(1 for l in lines if l.startswith('PASS'))
    f = sum(1 for l in lines if l.startswith('FAIL'))
    print(f'self-test: {p}/{p + f} case(s) ran - both directions of the drift are caught, agreement passes, '
          'a JSONC config is read rather than refused, an empty live list is a failed read rather than five reds, '
          'and a version\'s own bindings are read')
    return rc or (1 if f else 0)


def main(argv):
    if '--self-test' in argv:
        return self_test()
    opt = lambda k, d=None: (argv[argv.index(k) + 1] if k in argv else d)
    cfg, worker = opt('--config'), opt('--worker')
    if not cfg or not worker:
        print('usage: worker-vars-drift.py --config <wrangler.toml> --worker <name> [--account ID] '
              '[--version-id ID] [--live-file F]')
        return 2
    account = opt('--account') or os.environ.get('CLOUDFLARE_ACCOUNT_ID') or os.environ.get('CF_ACCOUNT_ID') or ''
    if not account and not opt('--live-file'):
        print('COULD-NOT-RUN: no account id (--account, CLOUDFLARE_ACCOUNT_ID or CF_ACCOUNT_ID), so the '
              'worker was never asked. An empty account id answers 404 and would read as a missing worker.')
        return 3
    allow = [x.strip() for x in (opt('--allow-live-only', '') or '').split(',') if x.strip()]
    dec = declared(cfg)
    return compare(worker, dec, live(worker, account, opt('--live-file'), opt('--version-id'), list(dec)), allow)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
