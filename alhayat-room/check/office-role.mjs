/* THE OFFICE GATE, PROVED AT THE PLACE IT IS DECIDED. The role that opens the staff view is set in the
   Worker's Durable Object, so the proof has to run that object rather than read the app - an app that
   believes it is staff is exactly the failure this gate exists to prevent.
   Run: node check/office-role.mjs */
import { Room } from '../deploy/src/room.js';

let cases = 0, failed = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ' -> ' + detail}`);
  if (ok) cases += 1; else failed += 1;
};

/* the smallest ctx the object uses: one key-value store, and a waitUntil that does nothing */
const ctx = () => {
  const store = new Map();
  return { storage: { get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); } },
           waitUntil: () => {}, blockConcurrencyWhile: async (f) => f() };
};
const post = (path, body) => new Request('https://room.example/room/hayat/' + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
const get = (path) => new Request('https://room.example/room/hayat/' + path);

const create = async (env, name, pin = '1234') => {
  const r = new Room(ctx(), env);
  const out = await (await r.account(post('account', { name, pin, mode: 'create' }))).json();
  return { room: r, out };
};

/* 1. nobody is staff unless the server says so */
{
  const { out } = await create({}, 'سارة');
  check('a fresh account with no AH_STAFF is a student', out.role === 'student' && out.office === false, JSON.stringify(out));
}
/* 2. a name in AH_STAFF is the role AH_STAFF gives it */
{
  const { room, out } = await create({ AH_STAFF: 'سارة=teacher' }, 'سارة');
  const login = await (await room.account(post('account', { name: 'سارة', pin: '1234', mode: 'login' }))).json();
  check('a name named teacher in AH_STAFF logs in as teacher', login.role === 'teacher', JSON.stringify(login));
  check('the office is still off while AH_MAKTAB is unset', login.office === false, JSON.stringify(login));
  check('create already answers with the role', out.role === 'teacher', JSON.stringify(out));
}
/* 3. the flag is what opens the view, and only the flag */
{
  const { room } = await create({ AH_STAFF: 'سارة=teacher', AH_MAKTAB: '1' }, 'سارة');
  const login = await (await room.account(post('account', { name: 'سارة', pin: '1234', mode: 'login' }))).json();
  check('AH_MAKTAB=1 opens the office for a teacher', login.office === true, JSON.stringify(login));
}
/* 4. a name that is not named is a student, whatever else is set */
{
  const { room } = await create({ AH_STAFF: 'سارة=teacher', AH_MAKTAB: '1' }, 'منة');
  const login = await (await room.account(post('account', { name: 'منة', pin: '1234', mode: 'login' }))).json();
  check('a name not in AH_STAFF is a student even with the office served', login.role === 'student' && login.office === true, JSON.stringify(login));
}
/* 5. an admin is an admin, and a role word that is not one is not a role */
{
  const { room } = await create({ AH_STAFF: 'أ. محمد=admin,خالد=owner' }, 'أ. محمد');
  const login = await (await room.account(post('account', { name: 'أ. محمد', pin: '1234', mode: 'login' }))).json();
  check('admin is a role', login.role === 'admin', JSON.stringify(login));
  const { room: r2 } = await create({ AH_STAFF: 'خالد=owner' }, 'خالد');
  const l2 = await (await r2.account(post('account', { name: 'خالد', pin: '1234', mode: 'login' }))).json();
  check('a word that is not admin or teacher is a student', l2.role === 'student', JSON.stringify(l2));
}
/* 6. the boot path asks the same object: a stored token learns its role from /progress */
{
  const { room, out } = await create({ AH_STAFF: 'سارة=teacher', AH_MAKTAB: '1' }, 'سارة');
  const me = await (await room.progress(get('progress?token=' + encodeURIComponent(out.token)))).json();
  check('the boot path answers with the role and the flag', me.ok === true && me.role === 'teacher' && me.office === true, JSON.stringify(me));
  const bad = await (await room.progress(get('progress?token=not-a-token'))).json();
  check('a token nobody issued gets no role', bad.ok === false && bad.role === null, JSON.stringify(bad));
}

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
