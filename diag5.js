const fs = require('fs'), vm = require('vm');
function norm(s) {
  return (s || '').replace(/[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u06E0-\u06E4]/g, '')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
    .replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
function norm2(s) { return norm(s).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(); }
function skel(s) { return norm2(s).replace(/[\u0627\u0648\u064A]/g, '').replace(/\s+/g, ' ').trim(); }
const SITE = '/downloads/mishkat/site';
const sb = { window: {} }; sb.window = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(SITE + '/data/adhkar.js', 'utf8'), sb);
const it = sb.MK_ADHKAR.cats.find(c => c.id === 'both').items[1];
vm.runInContext(fs.readFileSync(SITE + '/data/q/q-002.js', 'utf8'), sb);
const v = sb.MK_Q[2].ayahs.find(x => x.a === 255);
const A = skel(it.t), B = skel(v.ar);
console.log('entry skel len', A.length, 'ayah skel len', B.length);
console.log('indexOf whole:', A.indexOf(B));
let i = 0; while (i < Math.min(A.length, B.length) && A[i] === B[i]) i++;
console.log('common prefix', i);
const seg = B.slice(0, 60);
console.log('ayah head seg:', seg);
console.log('found head seg at:', A.indexOf(seg));
console.log('A around:', A.slice(0, 90));
