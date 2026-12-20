/* THE MOUNT, PROVED ON THE ROOM'S OWN WORKER. What this asks is not "does the inbox work" - its own lane
   proved that with its own tests - but "does the room's Worker put it where the app expects, and leave
   everything else alone". So the env here is a stub: no database, no Meta secrets, and an ASSETS binding
   that answers a sentence, which is enough to tell a route that reached the inbox from one that did not.
   Run: node check/office-mount.mjs */
import index from '../deploy/src/index.js';

let cases = 0, failed = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${name}${ok ? '' : ' -> ' + detail}`);
  if (ok) cases += 1; else failed += 1;
};

const roomPage = 'THE ROOM PAGE';
const stubRoom = () => ({
  idFromName: (n) => n,
  get: () => ({ fetch: async () => new Response('THE ROOM OBJECT', { status: 200 }) }),
});
const env = { ASSETS: { fetch: async () => new Response(roomPage, { headers: { 'content-type': 'text/html' } }) }, ROOM: stubRoom() };
const hit = async (path, init) => {
  const r = await index.fetch(new Request('https://alhayat-room.example' + path, init), env);
  return { status: r.status, type: r.headers.get('content-type') || '', body: await r.text() };
};

const page = await hit('/maktab/');
check('the inbox page is served under /maktab/', page.status === 200 && /<html/i.test(page.body) && page.body !== roomPage,
  `${page.status} ${page.type} ${page.body.slice(0, 60)}`);
check('and it is the inbox page, not the room page', page.body !== roomPage && /maktab|المكتب|inbox/i.test(page.body),
  page.body.slice(0, 120));

const js = await hit('/maktab/app.js');
check('its scripts are served with the prefix stripped', js.status === 200 && /javascript/i.test(js.type), `${js.status} ${js.type}`);

const api = await hit('/api/bootstrap');
check('the API answers at the origin root, and it is not the room page', api.body !== roomPage, api.body.slice(0, 80));

const webhook = await hit('/webhook');
check('the Meta webhook answers at /webhook', webhook.body !== roomPage, webhook.body.slice(0, 80));

const room = await hit('/');
check('the room page itself is untouched', room.body === roomPage, room.body.slice(0, 60));

const obj = await hit('/room/hayat/events');
check('a room route still goes to the room object', obj.body === 'THE ROOM OBJECT', obj.body.slice(0, 60));

const missing = await hit('/maktab/nothing-here.js');
check('a missing asset under /maktab is the inbox 404, not the room page', missing.status === 404, `${missing.status} ${missing.body.slice(0, 40)}`);

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
