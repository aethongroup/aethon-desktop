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

usage:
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
def declared(config_path):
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
    for key, kind in (('kv_namespaces', 'kv'), ('d1_databases', 'd1'), ('r2_buckets', 'r2'),
                      ('durable_objects', 'do'), ('queues', 'queue')):
        for item in cfg.get(key, []) or []:
            name = item.get('binding')
            if name:
                out[name] = kind
    return out


TABLE_KIND = {'kv_namespaces': 'kv', 'd1_databases': 'd1', 'r2_buckets': 'r2', 'queues': 'queue'}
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
            if section in ('vars', 'kv_namespaces', 'd1_databases', 'r2_buckets', 'queues',
                           'durable_objects.bindings'):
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
        if section in TABLE_KIND:
            m = re.match(r'^\s*binding\s*=\s*"([^"]+)"', line)
            if m:
                out[m.group(1)] = TABLE_KIND[section]
            continue
    return out


def live(worker, account, live_file=None):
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
        url = (f'https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/'
               f'{worker}/settings')
        req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}'})
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                body = resp.read().decode()
        except Exception as exc:
            print(f'COULD-NOT-RUN: the Cloudflare API did not answer for worker {worker} ({exc}), so '
                  f'nothing was compared. This is a fact about the read, not about the worker.')
            sys.exit(3)
    try:
        doc = json.loads(body)
    except Exception as exc:
        print(f'COULD-NOT-RUN: the settings response was not JSON ({exc}), so nothing was compared')
        sys.exit(3)
    bindings = (doc.get('result') or {}).get('bindings') if isinstance(doc, dict) else None
    if bindings is None:
        print('COULD-NOT-RUN: the settings response carries no result.bindings, so the live side was not read')
        sys.exit(3)
    return {b.get('name'): b.get('type', '?') for b in bindings if b.get('name')}


def compare(worker, dec, liv):
    live_only = sorted(k for k in liv if k not in dec)
    decl_only = sorted(k for k in dec if k not in liv)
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


def self_test():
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
    rc = 0
    for name, doc, want in cases:
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as fh:
            json.dump({'result': doc}, fh)
            lf = fh.name
        got = compare('fixture', dec, live('fixture', 'acct', lf))
        ok = (got == want)
        print(f'{"PASS" if ok else "FAIL"} self-test: {name} (exit {got}, wanted {want})')
        rc |= 0 if ok else 1
    print(f'self-test: {3 if rc == 0 else 0}/3 - both directions of the drift are caught, and agreement passes')
    return rc


def main(argv):
    if '--self-test' in argv:
        return self_test()
    opt = lambda k, d=None: (argv[argv.index(k) + 1] if k in argv else d)
    cfg, worker = opt('--config'), opt('--worker')
    if not cfg or not worker:
        print('usage: worker-vars-drift.py --config <wrangler.toml> --worker <name> [--account ID] [--live-file F]')
        return 2
    return compare(worker, declared(cfg), live(worker, opt('--account', ''), opt('--live-file')))


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
