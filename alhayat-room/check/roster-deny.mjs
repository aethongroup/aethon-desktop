/* THE DENY LIST STILL REFUSES, now that the roster no longer decides.
   Measured 2026-12-25: the room's roster refused a student who had made an account in the app ("ask the office to add
   you"), which contradicts one room with no invitation. The roster stopped deciding. The reason the roster was reached
   for was four test messages in a class room on 22 and 23 December, so the list that actually stops those - AH_ROOM_DENY
   and the built-in names - has to still stop them, or the fix closed one door and opened the other.
   Run: node alhayat-room/check/roster-deny.mjs */
import { Room } from '../deploy/src/room.js';

let cases = 0, failed = 0;
const check = (n, ok, d) => { console.log(`${ok ? 'PASS' : 'FAIL'} roster-deny: ${n}${ok ? '' : ' -> ' + JSON.stringify(d)}`); ok ? cases++ : failed++; };

const rosterOf = async (env) => Room.prototype.roster.call({ env });

let r = await rosterOf({ AH_ROOM_ROSTER: 'amira,omar', AH_STAFF: 'staff=1' });
check('a student with an account is in the room, roster or not', r.allowed('sara') === true, r.why('sara'));
check('a named student is still in the room', r.allowed('amira') === true, r.why('amira'));
check('the room says no reason for a student it admits', r.why('sara') === '', r.why('sara'));
check('a built-in test account is still refused', r.allowed('aethonpass') === false && r.why('aethonpass') === 'test_account', r.why('aethonpass'));
check('the proof script account is still refused', r.allowed('proof-0230') === false, r.why('proof-0230'));

r = await rosterOf({ AH_ROOM_ROSTER: 'amira', AH_ROOM_DENY: 'gate-account' });
check('AH_ROOM_DENY still refuses a name it lists', r.allowed('gate-account') === false && r.why('gate-account') === 'test_account', r.why('gate-account'));
check('and the same room admits an ordinary student', r.allowed('student-7') === true, r.why('student-7'));

r = await rosterOf({});
check('a room with no roster set admits an account made in the app', r.allowed('new-student') === true, r.why('new-student'));
check('an empty name is still refused', r.allowed('') === false && r.allowed(null) === false, {});

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
