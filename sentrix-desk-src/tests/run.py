#!/usr/bin/env python3
"""Runs every API test suite against throw-away servers (temporary databases, local fake Stripe / identity provider / LLM / SMTP / DNS).
Needs: node >= 22.13 and python3. No network, no real services.   Usage: python3 tests/run.py [suite ...]"""
import os, subprocess, sys, tempfile, time, socket, shutil, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, 'tests')
TMP = tempfile.mkdtemp(prefix='sentrix-tests-')
ENV0 = {**os.environ, 'SX_DNS_FILE': os.path.join(TMP, 'dns.json'), 'SX_MAILS': os.path.join(TMP, 'mails.jsonl')}
PLANS_SMALL = '[{"id":"free","name":"Free","limits":{"workflows":2,"runsPerMonth":3,"members":6,"agentCalls":1}},{"id":"pro","name":"Pro","label":"$29 / month","priceId":"price_pro","limits":{"workflows":10,"runsPerMonth":100,"members":9,"agentCalls":50}}]'
PLANS_BIG = '[{"id":"free","name":"Free","limits":{"workflows":20,"runsPerMonth":100,"members":9,"agentCalls":20}},{"id":"pro","name":"Pro","priceId":"price_pro","limits":{"workflows":50,"runsPerMonth":1000,"members":20,"agentCalls":200}}]'
procs = []

def wait_port(port, secs=15):
    end = time.time() + secs
    while time.time() < end:
        try: socket.create_connection(('127.0.0.1', port), 0.3).close(); return
        except OSError: time.sleep(0.2)
    raise SystemExit(f'nothing is listening on port {port}')

def spawn(cmd, port, env=None, log=None):
    f = open(log or os.devnull, 'w')
    p = subprocess.Popen(cmd, cwd=ROOT, env={**ENV0, **(env or {})}, stdout=f, stderr=subprocess.STDOUT); procs.append(p); wait_port(port); return p

def server(port, db, extra=None, dns=False, log=None):
    env = {'PORT': str(port), 'SENTRIX_DB': os.path.join(TMP, db), **(extra or {})}
    cmd = ['node'] + (['-r', os.path.join(HERE, 'mocks', 'fakedns.js')] if dns else []) + ['--disable-warning=ExperimentalWarning', 'server.js']
    return spawn(cmd, port, env, log)

def mock(name, port): return spawn([sys.executable, os.path.join(HERE, 'mocks', name)], port)

def stop_all():
    for p in procs: p.terminate()
    for p in procs:
        try: p.wait(3)
        except Exception: p.kill()
    procs.clear()

def suite_accounts():
    mock('mockidp.py', 4600)
    server(3131, 'acc-a.db', {'SENTRIX_API_KEY': 'boot-key', 'SENTRIX_PUBLIC_URL': 'http://localhost:3131', 'SENTRIX_SECRET_SERVERONLY': 'top',
        'SENTRIX_OIDC_ISSUER': 'http://localhost:4600', 'SENTRIX_OIDC_CLIENT_ID': 'sentrix-client', 'SENTRIX_OIDC_CLIENT_SECRET': 'shh', 'SENTRIX_OIDC_NAME': 'Acme SSO', 'SENTRIX_OIDC_DOMAINS': 'acme.com', 'SENTRIX_OIDC_ROLE': 'editor',
        'SENTRIX_GITHUB_CLIENT_ID': 'gh-client', 'SENTRIX_GITHUB_CLIENT_SECRET': 'shh', 'SENTRIX_GITHUB_OAUTH_URL': 'http://localhost:4600', 'SENTRIX_GITHUB_API_URL': 'http://localhost:4600'})
    server(3132, 'acc-b.db', {'SENTRIX_ALLOW_SIGNUP': '1'}); return {}

def suite_agent():
    mock('mockllm.py', 4700); server(3141, 'agent.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_PRIVATE': '1'}); return {}

def suite_sso_billing():
    mock('mockidp.py', 4600); mock('mockstripe.py', 4800)
    server(3161, 'sb-a.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_PRIVATE': '1', 'SENTRIX_PUBLIC_URL': 'http://localhost:3161', 'SENTRIX_STRIPE_KEY': 'sk_test_x', 'SENTRIX_STRIPE_WEBHOOK_SECRET': 'whsec_t', 'SENTRIX_STRIPE_API': 'http://localhost:4800', 'SENTRIX_PLANS': PLANS_SMALL}, dns=True)
    server(3162, 'sb-b.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_PUBLIC_URL': 'http://localhost:3162'}, dns=True); return {}

def suite_mail_reset():
    spawn(['node', os.path.join(HERE, 'mocks', 'fakesmtp.js')], 2526)
    server(3171, 'mail-a.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_SIGNUP': '1', 'SENTRIX_PUBLIC_URL': 'https://app.example.com', 'SENTRIX_SMTP_HOST': '127.0.0.1', 'SENTRIX_SMTP_PORT': '2526', 'SENTRIX_SMTP_FROM': 's@t.local', 'SENTRIX_ALLOW_PRIVATE': '1'})
    server(3172, 'mail-b.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_SIGNUP': '1', 'SENTRIX_PUBLIC_URL': 'https://app.example.com'}); return {'SXDB': os.path.join(TMP, 'mail-a.db')}

def suite_privacy():
    mock('mockstripe.py', 4800); log = os.path.join(TMP, 'privacy.log')
    server(3181, 'priv.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_PUBLIC_URL': 'http://localhost:3181', 'SENTRIX_STRIPE_KEY': 'sk_test_x', 'SENTRIX_STRIPE_WEBHOOK_SECRET': 'whsec_t', 'SENTRIX_STRIPE_API': 'http://localhost:4800', 'SENTRIX_PLANS': PLANS_BIG}, log=log)
    return {'SXDB': os.path.join(TMP, 'priv.db'), 'SXLOG': log}

def suite_generate():
    mock('mockllm.py', 4700); server(3191, 'gen.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_PRIVATE': '1', 'SENTRIX_HOOK_RATE': '10'}); return {}

def suite_tokens():
    server(3201, 'tok.db', {'SENTRIX_API_KEY': 'k'}); return {'SXDB': os.path.join(TMP, 'tok.db')}

def suite_two_factor():
    spawn(['node', os.path.join(HERE, 'mocks', 'fakesmtp.js')], 2526)
    server(3211, 'tf.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_PUBLIC_URL': 'https://app.example.com', 'SENTRIX_SMTP_HOST': '127.0.0.1', 'SENTRIX_SMTP_PORT': '2526', 'SENTRIX_SMTP_FROM': 's@t.local', 'SENTRIX_ALLOW_PRIVATE': '1'}); return {'SXDB': os.path.join(TMP, 'tf.db')}

def suite_ops():
    import sqlite3, hashlib, base64
    mock('mockops.py', 4900)
    old = os.path.join(TMP, 'ops-old.db'); db = sqlite3.connect(old)   # a database from before numbered migrations existed
    db.executescript("CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);"
        "CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT, is_admin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);"
        "CREATE TABLE memberships (user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, role TEXT NOT NULL, disabled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, workspace_id));"
        "CREATE TABLE sso_configs (workspace_id TEXT PRIMARY KEY, issuer TEXT NOT NULL, client_id TEXT NOT NULL, secret_enc TEXT NOT NULL, role TEXT NOT NULL);")
    salt = os.urandom(16); h = hashlib.scrypt(b'oldpassword1', salt=salt, n=16384, r=8, p=1, dklen=64)
    db.execute("INSERT INTO workspaces VALUES ('main', 'Main', '2026-01-01')")
    db.execute("INSERT INTO users (id, email, name, pass, is_admin, created_at) VALUES ('u1', 'old@user.com', 'Old User', ?, 0, '2026-01-01')", ('scrypt$%s$%s' % (base64.b64encode(salt).decode(), base64.b64encode(h).decode()),))
    db.execute("INSERT INTO memberships VALUES ('u1', 'main', 'owner', 0)"); db.commit(); db.close()
    common = {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALERT_WEBHOOK': 'http://127.0.0.1:4900/alert', 'SENTRIX_ALLOW_PRIVATE': '1'}
    server(3231, 'ops-a.db', {**common, 'SENTRIX_INSTANCE_NAME': 'box-a', 'SENTRIX_UPDATE_URL': 'http://127.0.0.1:4900/release', 'SENTRIX_FEATURES_OFF': 'generate,agent', 'SENTRIX_METRICS_TOKEN': 'metrics-secret'})
    server(3232, 'ops-old.db', {**common, 'SENTRIX_INSTANCE_NAME': 'box-old'}); return {'SXOLD': old}

def suite_scim():
    mock('mockidp.py', 4600); server(3251, 'scim.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_PRIVATE': '1', 'SENTRIX_PUBLIC_URL': 'http://localhost:3251'}, dns=True); return {'SXDB': os.path.join(TMP, 'scim.db')}

def suite_deploy(): return {}

def suite_qr(): return {}

def suite_robust():
    log = os.path.join(TMP, 'robust.log'); server(3271, 'robust.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_SIGNUP': '1', 'SENTRIX_SIGNUP_RATE': '100000', 'SENTRIX_HOOK_RATE': '100000', 'SENTRIX_LOG': '1', 'SENTRIX_DEBUG_SOCKETS': '1'}, log=log); return {'SXDB': os.path.join(TMP, 'robust.db'), 'SXLOG': log}

def suite_limits():
    server(3291, 'lim-a.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_SIGNUP': '1', 'SENTRIX_MAX_WORKSPACES': '3', 'SENTRIX_SIGNUP_RATE': '1000'})
    server(3292, 'lim-b.db', {'SENTRIX_API_KEY': 'k', 'SENTRIX_ALLOW_SIGNUP': '1'}); return {}

def suite_deploy(): return {}

def suite_qr(): return {}

SUITES = {'accounts': suite_accounts, 'agent': suite_agent, 'sso_billing': suite_sso_billing, 'mail_reset': suite_mail_reset, 'privacy': suite_privacy, 'generate': suite_generate, 'tokens': suite_tokens, 'two_factor': suite_two_factor, 'ops': suite_ops, 'deploy': suite_deploy, 'qr': suite_qr, 'scim': suite_scim, 'robust': suite_robust, 'limits': suite_limits}

def main():
    wanted = sys.argv[1:] or list(SUITES); bad = []; rows = []
    try:
        for name in wanted:
            if name not in SUITES: raise SystemExit(f'unknown suite {name}. Available: {", ".join(SUITES)}')
            for f in ('dns.json', 'mails.jsonl'):
                try: os.remove(os.path.join(TMP, f))
                except OSError: pass
            extra = SUITES[name]()
            r = subprocess.run([sys.executable, os.path.join(HERE, name + '.py')], cwd=ROOT, env={**ENV0, **extra}, capture_output=True, text=True, timeout=1200)
            out = r.stdout + r.stderr; ok = len(re.findall(r'^PASS', out, re.M)); fail = re.findall(r'^FAIL.*', out, re.M)
            if fail and extra.get('SXLOG'):
                # The server log used to live only under the temp dir, which is removed on exit, so a failing
                # run left no evidence of what the server saw. Measured 2026-12-15: a reset connection could
                # not be told from a dropped request for exactly that reason.
                try:
                    tail = open(extra['SXLOG'], encoding='utf-8', errors='replace').read().splitlines()[-25:]
                    out += '\n---- server log (last %d lines) ----\n' % len(tail) + '\n'.join(tail)
                except OSError:
                    pass
            crashed = r.returncode != 0
            rows.append((name, ok, len(fail), crashed)); print(f'{name:<13} PASS {ok:<3} FAIL {len(fail)}{"  CRASHED" if crashed else ""}')
            for l in fail: print('   ' + l[:200])
            if crashed: print('   ' + '\n   '.join(out.strip().splitlines()[-6:]))
            if fail or crashed: bad.append(name)
            stop_all()
    finally:
        stop_all(); shutil.rmtree(TMP, ignore_errors=True)
    print('\n' + ('All suites passed.' if not bad else 'Failed: ' + ', '.join(bad)))
    sys.exit(1 if bad else 0)

if __name__ == '__main__': main()
