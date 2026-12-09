const fs = require('fs'), vm = require('vm');
function norm(s) {
  return (s || '')
    .replace(/[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u06E0-\u06E4]/g, '')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
const SRC = '/downloads/mishkat/data-src', SITE = '/downloads/mishkat/site';
const en = JSON.parse(fs.readFileSync(SRC + '/adhkar-morning-evening-seen.json', 'utf8').replace(/^\uFEFF/, ''));
console.log('en.json records', en.length, 'first order', en[0].order);
console.log('en key  :', norm(en[0].content).slice(0, 70));
const sb = { window: {} }; sb.window = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(SITE + '/data/adhkar.js', 'utf8'), sb);
const ours = sb.MK_ADHKAR.cats.find(c => c.id === 'both').items[0];
console.log('our key :', norm(ours.t).slice(0, 70));
const a = norm(en[0].content), b = norm(ours.t);
let i = 0; while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
console.log('first diff at', i, '|en:', JSON.stringify(a.slice(i, i + 25)), '|ours:', JSON.stringify(b.slice(i, i + 25)));
console.log('codes en  :', [...a.slice(i, i + 6)].map(c => c.codePointAt(0).toString(16)).join(' '));
console.log('codes ours:', [...b.slice(i, i + 6)].map(c => c.codePointAt(0).toString(16)).join(' '));
console.log('raw en  :', JSON.stringify(en[0].content.slice(0, 60)));
console.log('raw ours:', JSON.stringify(ours.t.slice(0, 60)));
