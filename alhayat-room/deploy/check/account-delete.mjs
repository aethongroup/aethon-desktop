#!/usr/bin/env node
/* THE STAFF'S DELETE DOOR, MEASURED THROUGH THE THING THAT RUNS.
 *
 * The route is a Durable Object behind a Worker, so a Node-level test of room.js proves the object and says nothing
 * about the path a phone takes: the Worker's mount, the route table, the environment the object reads its roles from.
 * This drives the same cases through `wrangler dev --local` (workerd + Miniflare) on a port of its own, with the
 * staff list and the two test clocks set in the environment.
 *
 * The two clocks are the only test-only inputs, and production defaults do not move: without them the grace is
 * DELETE_GRACE_MS and the sweep is SWEEP_EVERY_MS.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = Number(process.env.PORT || 8801);
const BASE = `http://127.0.0.1:${PORT}`;
const ROOM = 'hayat';
const GRACE_MS = 4000;
const SWEEP_MS = 500;
let pass = 0, fail = 0;
const ok = (w) => { pass += 1; console.log('PASS: ' + w); };
const no = (w, d) => { fail += 1; console.log('FAIL: ' + w + (d ? ' :: ' + JSON.stringify(d) : '')); };
const post = async (route, body, token) => {
  const r = await fetch(`${BASE}/room/${ROOM}/${route}`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}),
  });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, j };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* THE VARS GO ON THE COMMAND LINE, NOT IN THIS PROCESS'S ENVIRONMENT. A shell variable exported to `wrangler dev`
   is not a Worker var: run 1 of this check created a staff account and every staff case answered 403 not_staff,
   because AH_STAFF had never reached the object. `--var` is the flag that puts it in the Worker's own env, and the
   two test clocks travel with it for the same reason. */
/* A FRESH STORE EACH RUN. The object's storage is kept on disk between boots, so a second run of this check found
   every account it had created still there and answered "taken" before a single case ran. --persist-to a directory
   of this run's own makes the check start from an empty room every time. */
const STATE = mkdtempSync(join(tmpdir(), 'ah-acct-'));
const wr = spawn('npx', ['--yes', 'wrangler@3', 'dev', '--local', '--persist-to', STATE, '--port', String(PORT), '--ip', '127.0.0.1',
  '--var', 'AH_STAFF:staff1=admin,teach1=teacher',
  '--var', 'AH_TEST_DELETE_GRACE_MS:' + GRACE_MS,
  '--var', 'AH_TEST_SWEEP_MS:' + SWEEP_MS], {
  cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let booted = false;
const onData = (b) => { const s = b.toString(); if (/Ready on/.test(s)) booted = true; if (process.env.VERBOSE) process.stderr.write(s); };
wr.stdout.on('data', onData); wr.stderr.on('data', onData);
const stop = () => { try { wr.kill('SIGTERM'); } catch {} try { rmSync(STATE, { recursive: true, force: true }); } catch {} };
process.on('exit', stop);

for (let i = 0; i < 60 && !booted; i += 1) await sleep(500);
if (!booted) { console.log('COULD-NOT-RUN: wrangler dev never printed "Ready on", so nothing was measured through the deployed shape'); stop(); process.exit(3); }
await sleep(1500);

try {
  // a staff account, a student account, and one message from the student so there is something to tombstone
  const staff = await post('account', { name: 'staff1', pin: '1234', mode: 'create' });
  const student = await post('account', { name: 'zdel', pin: '4321', mode: 'create' });
  if (!staff.j || !staff.j.token || !student.j || !student.j.token) {
    console.log('COULD-NOT-RUN: the accounts could not be created through this shape :: ' + JSON.stringify({ staff, student }));
    stop(); process.exit(3);
  }
  const S = student.j.token, T = staff.j.token;
  const sent = await post('send', { token: S, text: 'كلام الطالب', room: ROOM });
  if (sent.status !== 200) no('a student can send a message (needed for the tombstone case)', sent); else ok('a student sends a message before the delete');
  /* A GROUP WITH THE STUDENT IN IT, SO CASE 13 IS NOT VACUOUS. The first version of this check asked "is zdel in any
     group" of a room where zdel had never joined one, and a pass that way measures nothing - the same shape as a rule
     and its fixture written by the same hand. The student creates the group and a witness joins it, so the member list
     has two names before the delete and must have one after. */
  const witness = await post('account', { name: 'zwit', pin: '5678', mode: 'create' });
  const W = witness.j && witness.j.token;
  const grp = await post('group/create', { token: S, title: 'فريق' });
  const gid = grp.j && grp.j.group && (grp.j.group.id || grp.j.group.gid);
  if (W && gid) { await post('group/add', { token: S, id: gid, name: 'zwit' }); ok('a group carries the student and a witness before the delete'); }
  else no('could not build the group for case 13', { grp, witness });

  // 1. a student token cannot use the staff door
  let r = await post('account/delete', { token: S, name: 'zdel', confirm: 'zdel' });
  if (r.status === 403 && r.j && r.j.error === 'not_staff') ok('1. a student token gets 403 not_staff'); else no('1. student token must get 403 not_staff', r);

  // 2. an unknown token is 401 no_account
  r = await post('account/delete', { token: 'not-a-token', name: 'zdel', confirm: 'zdel' });
  if (r.status === 401 && r.j && r.j.error === 'no_account') ok('2. an unknown token gets 401 no_account'); else no('2. unknown token must get 401 no_account', r);

  // 3. a staff token with the wrong confirm is 400 confirm_mismatch
  r = await post('account/delete', { token: T, name: 'zdel', confirm: 'other' });
  if (r.status === 400 && r.j && r.j.error === 'confirm_mismatch') ok('3. a wrong confirm gets 400 confirm_mismatch'); else no('3. wrong confirm must get 400 confirm_mismatch', r);

  // 4. an empty name is 400 confirm_mismatch
  r = await post('account/delete', { token: T, name: '', confirm: '' });
  if (r.status === 400 && r.j && r.j.error === 'confirm_mismatch') ok('4. an empty name gets 400 confirm_mismatch'); else no('4. empty name must get 400 confirm_mismatch', r);

  // 5. an account that never existed is success, not 404
  r = await post('account/delete', { token: T, name: 'nobodyhere', confirm: 'nobodyhere' });
  if (r.status === 200 && r.j && r.j.already === true) ok('5. a missing account gets 200 already:true'); else no('5. missing account must get 200 already:true', r);

  // 6. the staff delete itself
  r = await post('account/delete', { token: T, name: 'zdel', confirm: 'zdel' });
  if (r.status === 200 && r.j && r.j.deleted === true) ok('6. a staff delete gets 200 deleted:true'); else no('6. staff delete must get 200 deleted:true', r);

  // 7. the second call is 200 already:true
  r = await post('account/delete', { token: T, name: 'zdel', confirm: 'zdel' });
  if (r.status === 200 && r.j && r.j.already === true) ok('7. the second delete gets 200 already:true'); else no('7. second delete must get 200 already:true', r);

  // 8. the deleted account cannot sign in, and answers exactly as a name that never existed
  /* THE SIGN-IN ROUTE ANSWERS 200 WITH {ok:false,error} BY ITS OWN CONTRACT - the page reads the body, not the status -
     so what is compared here is the ANSWER, which is the thing a person feels: a deleted name and a name that never
     existed must be indistinguishable, or the room tells anyone who asks which of its students have left. */
  const signin = await post('account', { name: 'zdel', pin: '4321' });
  const never = await post('account', { name: 'neverwas', pin: '4321' });
  const same = signin.j && never.j && signin.j.error === 'no_account' && never.j.error === 'no_account' && signin.status === never.status;
  if (same) ok('8. a deleted name signs in exactly as a name that never existed: no_account, same status');
  else no('8. deleted and never-existed must answer identically', { signin, never });

  // 9. every token that pointed at it is revoked
  r = await post('whoami', { token: S });
  if (r.status === 401) ok('9. the deleted account\'s token answers 401'); else no('9. the old token must answer 401', r);

  // 10. the name is still taken during the grace window
  const during = await post('account', { name: 'zdel', pin: '9999', mode: 'create' });
  if (during.status === 200 && during.j && during.j.error === 'taken') ok('10. the name is still taken during the grace window'); else no('10. name must still be taken during the grace window', during);

  // 11. after the grace and a sweep the name is free again
  await sleep(GRACE_MS + SWEEP_MS * 3);
  await post('ping', { device: 'sweeper' });   // any request runs the throttled sweep
  await sleep(800);
  const after = await post('account', { name: 'zdel', pin: '9999', mode: 'create' });
  if (after.status === 200 && after.j && after.j.token) ok('11. the name is free again after the grace and the sweep'); else no('11. name must be free after the grace', after);

  /* 12. THE TOMBSTONE, READ FROM THE SURFACE THE APP ITSELF USES. The room's hello frame carries `history`, which is
     exactly what a phone gets on connect - so the message is inspected the way a student would see it, not through a
     door built for this check. The staff token opens it because staff are accounts like any other. */
  const hello = async (token) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r2 = await fetch(`${BASE}/room/${ROOM}/events?token=${encodeURIComponent(token)}`, { signal: ctl.signal });
      if (!r2.ok || !r2.body) return { status: r2.status, hello: null };
      const reader = r2.body.getReader();
      let buf = '', found = null;
      for (let i = 0; i < 12 && !found; i += 1) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += new TextDecoder().decode(value || new Uint8Array());
        for (const l of buf.split('\n')) {
          if (!l.startsWith('data:')) continue;
          try { const p = JSON.parse(l.slice(5).trim()); if (p && (p.history || p.groups)) found = p; } catch {}
        }
      }
      try { reader.cancel(); } catch {}
      return { status: r2.status, hello: found };
    } catch (e) { return { status: 0, hello: null, error: e && e.message }; } finally { clearTimeout(t); }
  };

  const staffView = await hello(T);
  if (!staffView.hello) {
    console.log('COULD-NOT-RUN: 12-13. the hello frame could not be read (status ' + staffView.status + ') :: ' + (staffView.error || ''));
  } else {
    const hist = staffView.hello.history || [];
    const mine = hist.find((m) => String(m && m.text || '').indexOf('كلام الطالب') >= 0);
    if (mine && mine.text === 'كلام الطالب' && String(mine.from || '').indexOf('محذوف') >= 0)
      ok('12. the message keeps its text and its sender line is حساب محذوف');
    else no('12. the tombstone must keep the text and replace the sender line', mine || hist.slice(-2));

    // 13. the deleted name is out of the group it was in, read by the witness who is still in it
    const wit = W ? await hello(W) : { hello: null };
    const gs = (wit.hello && wit.hello.groups) || [];
    const g13 = gs.find((g) => String(g.id) === String(gid)) || gs[0];
    const members = (g13 && g13.members) || [];
    const hadWitness = members.some((m) => String(m).toLowerCase() === 'zwit');
    const still = members.some((m) => String(m).toLowerCase() === 'zdel');
    if (g13 && hadWitness && !still) ok('13. the group the student was in no longer lists the deleted name, and still lists the witness');
    else no('13. the deleted name must be out of the member list', { members, gid });
  }

  /* 14. THE PURGE LEAVES NOTHING BEHIND, and it is measured on a second name so that case 11's fresh account is not
     disturbed by it. After the grace and a sweep the record is gone: the staff's door answers already:true for a name
     that is no longer there, and a new account of that name starts with no progress - an account that came back
     carrying the old one's notes would mean the purge did not purge. */
  const z2 = await post('account', { name: 'zpurge', pin: '2222', mode: 'create' });
  if (z2.j && z2.j.token) {
    await post('progress', { token: z2.j.token, progress: { lesson: 'done' } });
    await post('account/delete', { token: T, name: 'zpurge', confirm: 'zpurge' });
    await sleep(GRACE_MS + SWEEP_MS * 3);
    await post('ping', { device: 'sweeper2' });
    await sleep(800);
    const again = await post('account/delete', { token: T, name: 'zpurge', confirm: 'zpurge' });
    const fresh = await post('account', { name: 'zpurge', pin: '3333', mode: 'create' });
    const clean = fresh.j && fresh.j.progress && Object.keys(fresh.j.progress || {}).length === 0;
    if (again.status === 200 && again.j && again.j.already === true && fresh.j && fresh.j.token && clean)
      ok('14. after the purge the record is gone: the door answers already:true and a new account of that name starts empty');
    else no('14. the purge must leave nothing', { again, fresh });
  } else no('14. could not create the second name for the purge case', z2);

  console.log(`\n${pass} passed, ${fail} failed`);
} catch (e) {
  console.log('COULD-NOT-RUN: ' + (e && e.message));
  stop(); process.exit(3);
}
stop();
process.exit(fail ? 1 : 0);
