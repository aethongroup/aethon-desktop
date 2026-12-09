const fs = require('fs'), vm = require('vm');
function norm(s) {
  return (s || '')
    .replace(/[\u0617-\u061A\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u06E0-\u06E4]/g, '')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627')
    .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
const SITE = '/downloads/mishkat/site';
const sb = { window: {} }; sb.window = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(SITE + '/data/adhkar.js', 'utf8'), sb);
const it = sb.MK_ADHKAR.cats.find(c => c.id === 'both').items[1];
console.log('ensrc:', it.ensrc, '| enq:', it.enq);
console.log('entry norm head:', norm(it.t).slice(0, 120));
console.log('entry len', norm(it.t).length);
vm.runInContext(fs.readFileSync(SITE + '/data/q/q-002.js', 'utf8'), sb);
const v = sb.MK_Q[2].ayahs.find(x => x.a === 255);
console.log('2:255 norm head:', norm(v.ar).slice(0, 120));
console.log('2:255 len', norm(v.ar).length);
const head = norm(v.ar).split(' ').slice(0, 6).join(' ');
console.log('head6:', head, '| found at', norm(it.t).indexOf(head));
console.log('contains whole?', norm(it.t).indexOf(norm(v.ar)));
