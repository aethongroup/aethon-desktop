# Release tooling and the self-updating deploy script (with stand-ins for docker, curl and sleep, so no real containers are needed).
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import json, os, subprocess, shutil, tempfile, stat, sys
ROOT=os.getcwd()
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:300]) if (extra!='' and not c) else ''))
def run(cmd,**kw): return subprocess.run(cmd,capture_output=True,text=True,**kw)
VERSION=json.load(open('package.json'))['version']
# ---- release notes
r=run(['node','scripts/release-notes.js',VERSION]); ok(r.returncode==0 and r.stdout.startswith('## IDENT '+VERSION) and '  - ' in r.stdout,'release notes are built from the changelog (English line + Arabic line)',r.stderr)
ok(run(['node','scripts/release-notes.js','9.9.9']).returncode==1,'a version without a changelog entry cannot be released')
# ---- bump
tmp=tempfile.mkdtemp(); shutil.copy('package.json',tmp); shutil.copy('CHANGELOG.md',tmp); env={**os.environ,'SENTRIX_ROOT':tmp}
r=run(['node','scripts/bump-version.js','9.0.0'],env=env); pk=json.load(open(tmp+'/package.json')); cl=open(tmp+'/CHANGELOG.md').read()
ok(r.returncode==0 and pk['version']=='9.0.0' and cl.index('## 9.0.0')<cl.index('## '+VERSION),'bump sets the version and puts a new entry at the top of the changelog',r.stderr)
ok(run(['node','scripts/release-notes.js','9.0.0'],env=env).returncode==1,'...and the release is blocked while the entry still says TODO')
ok(run(['node','scripts/bump-version.js','9.0.0'],env=env).returncode==1 and run(['node','scripts/bump-version.js','1.0.0'],env=env).returncode==1 and run(['node','scripts/bump-version.js','x'],env=env).returncode==2,'bump refuses the same version, an older one, and nonsense')
cl2=cl.replace('- TODO what changed, in English // TODO بالعربي','- Something new // شيء جديد'); open(tmp+'/CHANGELOG.md','w').write(cl2); ok(run(['node','scripts/release-notes.js','9.0.0'],env=env).returncode==0,'once the entry is written the release notes work')
shutil.rmtree(tmp)
# ---- the workflows say what we rely on
import yaml
ci=yaml.safe_load(open('.github/workflows/ci.yml')); rel=yaml.safe_load(open('.github/workflows/release.yml'))
steps=lambda w: ' '.join(str(s.get('run',''))+str(s.get('uses','')) for s in w['jobs'][list(w['jobs'])[0]]['steps'])
ok('tests/run.py' in steps(ci) and 'shellcheck' in steps(ci) and 'release-notes.js' in steps(ci),'CI runs the tests, shellcheck and the changelog check')
ok('tests/run.py' in steps(rel) and 'GITHUB_REF_NAME' in steps(rel) and 'build-push-action' in steps(rel) and 'action-gh-release' in steps(rel) and rel[True]['push']['tags']==['v*'],'the release workflow: tag check, tests, image, GitHub release')
dep=yaml.safe_load(open('.github/dependabot.yml')); ok({u['package-ecosystem'] for u in dep['updates']}=={'docker','github-actions'},'dependabot keeps the base image and the actions current')
# ---- auto-update.sh against stand-ins
STUBS={'docker':r'''#!/usr/bin/env bash
S="$STUB"; echo "docker $* [SENTRIX_IMAGE=${SENTRIX_IMAGE:-}]" >> "$S/calls.log"
case "$*" in
  "compose ps -q sentrix") echo cid1;;
  "inspect --format {{.Image}} cid1") cat "$S/running";;
  "compose pull sentrix") [ -f "$S/pull_fail" ] && exit 1; touch "$S/pulled";;
  "image inspect --format {{.Id}} "*) if [ -f "$S/pulled" ]; then cat "$S/new_id"; else cat "$S/running"; fi;;
  *"scripts/backup.js"*) [ -f "$S/no_backup" ] && exit 1; echo /app/data/backups/sentrix-test.db;;
  *"package.json"*) cat "$S/ver_$(cat "$S/running")";;
  *"fetch("*) grep -qx "$(cat "$S/running")" "$S/bad_ids" 2>/dev/null && exit 1; exit 0;;
  "tag "*) echo "$2" > "$S/rollback_id";;
  "compose up -d --no-build sentrix") if [ "${SENTRIX_IMAGE:-}" = "sentrix-rollback:latest" ]; then cp "$S/rollback_id" "$S/running"; else cp "$S/new_id" "$S/running"; fi;;
  *) ;;
esac
exit 0''','curl':'#!/usr/bin/env bash\nfor a in "$@"; do case "$a" in \\{*) echo "$a" >> "$STUB/notify.log";; esac; done; exit 0','sleep':'#!/usr/bin/env bash\nexit 0'}
def scenario(name,env_text,setup,expect):
    d=tempfile.mkdtemp(); stub=os.path.join(d,'stub'); os.makedirs(stub); work=os.path.join(d,'deploy'); os.makedirs(work)
    for k,v in STUBS.items(): p=os.path.join(stub,k); open(p,'w').write(v); os.chmod(p,0o755)
    shutil.copy('deploy/auto-update.sh',work); open(os.path.join(work,'.env'),'w').write(env_text)
    S=os.path.join(d,'state'); os.makedirs(S); open(S+'/running','w').write('sha256:OLD'); open(S+'/new_id','w').write('sha256:NEW'); open(S+'/ver_sha256:OLD','w').write('2.0.0'); open(S+'/ver_sha256:NEW','w').write('2.1.0')
    setup(S)
    def go():
        e={**os.environ,'PATH':stub+':'+os.environ['PATH'],'STUB':S}; r=run(['bash',os.path.join(work,'auto-update.sh')],env=e,cwd=work)
        calls=open(S+'/calls.log').read() if os.path.exists(S+'/calls.log') else ''; notes=open(S+'/notify.log').read() if os.path.exists(S+'/notify.log') else ''
        return r,calls,notes,open(S+'/running').read()
    expect(go,S,work); shutil.rmtree(d)
ENV='SENTRIX_IMAGE=ghcr.io/you/sentrix:2\nSENTRIX_ALERT_WEBHOOK=https://hooks.example/x\nSENTRIX_INSTANCE_NAME=prod\n'
def s1(go,S,w):
    r=go()[0]; ok(r.returncode==2 and 'SENTRIX_IMAGE is not set' in r.stdout,'auto-update without SENTRIX_IMAGE explains itself and does nothing')
scenario('unset','SENTRIX_ALERT_WEBHOOK=x\n',lambda S:None,s1)
def s2(go,S,w):
    r,calls,notes,running=go(); ok(r.returncode==0 and 'already up to date (2.0.0)' in r.stdout and 'up -d' not in calls and 'backup.js' not in calls,'same image -> "already up to date", no backup, no restart',r.stdout+calls)
scenario('current',ENV,lambda S:open(S+'/new_id','w').write('sha256:OLD'),s2)
def s3(go,S,w):
    r,calls,notes,running=go(); lines=calls.splitlines(); order=[next((i for i,l in enumerate(lines) if k in l),-1) for k in ['compose pull','backup.js','docker tag','compose up -d --no-build']]
    ok(r.returncode==0 and running=='sha256:NEW' and order==sorted(order) and -1 not in order,'healthy new image: pull, backup, keep the old image, restart, in that order',(order,r.stdout))
    ok('compose stop' not in calls and 'updated 2.0.0 -> 2.1.0' in notes and '[prod]' in notes and not os.path.exists(w+'/.last-failed-image'),'no rollback, the operator is told "updated 2.0.0 -> 2.1.0"',notes)
scenario('good',ENV,lambda S:None,s3)
def s4(go,S,w):
    r,calls,notes,running=go()
    ok(r.returncode==1 and running.strip()=='sha256:OLD','unhealthy new image: the old image is running again',(r.returncode,running))
    ok(calls.index('compose stop')<calls.index('compose run')<calls.rindex('compose up -d --no-build') and 'SENTRIX_IMAGE=sentrix-rollback:latest' in calls.splitlines()[-4]+calls.splitlines()[-3]+calls.splitlines()[-2]+calls.splitlines()[-1] and "cp '/app/data/backups/sentrix-test.db' /app/data/sentrix.db" in calls,'rollback order: stop, restore the pre-update database backup, start the old image',calls)
    ok('FAILED its health check' in notes and 'rolled back to 2.0.0' in notes and open(w+'/.last-failed-image').read().strip()=='sha256:NEW','the operator is told twice, and the bad image is remembered')
    open(S+'/calls.log','w').write(''); r2,calls2,notes2,run2=go(); ok(r2.returncode==3 and 'backup.js' not in calls2 and 'up -d' not in calls2,'the next run does not retry the same bad image')
    open(S+'/new_id','w').write('sha256:NEWER'); open(S+'/ver_sha256:NEWER','w').write('2.1.1'); open(S+'/calls.log','w').write(''); r3,calls3,notes3,run3=go()
    ok(r3.returncode==0 and run3=='sha256:NEWER' and 'updated 2.0.0 -> 2.1.1' in notes3,'a newer, different image is tried and succeeds')
scenario('bad',ENV,lambda S:open(S+'/bad_ids','w').write('sha256:NEW\n'),s4)
def s5(go,S,w):
    r,calls,notes,running=go(); ok(r.returncode==1 and 'compose up' not in calls and running=='sha256:OLD' and 'UPDATE CANCELLED' in notes,'no backup -> no update (nothing is changed without a safety net)',(r.stdout,calls))
scenario('nobackup',ENV,lambda S:open(S+'/no_backup','w').write('1'),s5)
def s6(go,S,w):
    r,calls,notes,running=go(); ok(r.returncode==1 and 'backup.js' not in calls and running=='sha256:OLD' and 'could not pull' in notes,'registry unreachable -> nothing changes, operator informed')
scenario('nopull',ENV,lambda S:open(S+'/pull_fail','w').write('1'),s6)
def s7(go,S,w):
    r,calls,notes,running=go(); ok(r.returncode==1 and 'ROLLBACK FAILED' in notes,'if even the rollback is unhealthy the operator gets a clear "manual action needed"')
scenario('bothbad',ENV,lambda S:open(S+'/bad_ids','w').write('sha256:NEW\nsha256:OLD\n'),s7)
# the installer scripts
r=run(['bash','-c','bash deploy/enable-auto-update.sh 2>&1 | head -2; id -u']); ok('Run as root' in r.stdout or r.stdout.strip().endswith('0'),'enable-auto-update checks for root')
