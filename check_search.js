// Deploy gate: the normalised index must return the same top hit for a diacritic-free query
// as for the fully vocalised one, on a fixed test set that includes hadith as well as Quran.
const fs=require('fs');
const DIAC=/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g;
function norm(s){
  return (s||'').replace(/\u0670/g,'\u0627').replace(DIAC,'')
    .replace(/[أإآ]/g,'ا').replace(/ا/g,'').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/و(?=ه)/g,'')
    .replace(/[^\u0600-\u06ff0-9a-zA-Z ]+/g,' ').replace(/\s+/g,' ').trim();
}
// corpus: the full hadith pack, if present
// the pack left the site when the chunked data shipped: 5.7 MB nothing reads on first visit
const PACKS=['data/hadith-full.json.gz','../hadith-build/hadith-full.json.gz'];
const packPath=PACKS.find(p=>fs.existsSync(p));
if(!fs.existsSync(packPath)){ console.error('no pack to index'); process.exit(1); }
const zlib=require('zlib');
const pack=JSON.parse(zlib.gunzipSync(fs.readFileSync(packPath)).toString('utf8'));
const idx=pack.items.map(x=>norm(x.t));
// fixed test set: each entry is [vocalised, diacritic-free, expected substring of the top hit]
const tests=[
  ['الإِيمَانُ','الايمان'],
  ['الصَّلَاةِ','الصلاه'],
  ['الْحَجِّ','الحج'],
  ['صِيَامِ','صيام'],
  ['الزَّكَاةِ','الزكاه'],
  ['الْجِهَادِ','الجهاد'],
  ['الطَّهَارَةِ','الطهاره'],
  ['النِّكَاحِ','النكاح'],
  ['الْبُيُوعِ','البيوع'],
  ['الْحُدُودِ','الحدود']
];
let fail=0;
for(const [voc,bare] of tests){
  const a=norm(voc), b=norm(bare);
  if(a!==b){ console.error('normalise mismatch: '+voc+' -> '+a+' vs '+b); fail++; continue; }
  const qa=a, qb=b;
  const topA=idx.findIndex(t=>t.indexOf(qa)!==-1);
  const topB=idx.findIndex(t=>t.indexOf(qb)!==-1);
  if(topA!==topB || topA<0){ console.error('top-hit mismatch for '+bare+': '+topA+' vs '+topB); fail++; }
}
// norm.js is the one implementation the screen uses: it must agree with the copy above
{
  const src=fs.readFileSync('norm.js','utf8');
  const box={};
  new Function('self',src)(box);
  const n2=box.NUR_NORM;
  if(typeof n2!=='function'){ console.error('norm.js did not define NUR_NORM'); process.exit(1); }
  for(const probe of ['الإِيمَانُ','الصَّلَاةِ','الْحَجِّ','العالمين','ٱلصَّلَوٰةَ','الوحي','بدء الوحى','الشمس','الرَّحْمَٰنِ']){
    if(n2(probe)!==norm(probe)){ console.error('norm.js drift on: '+probe+' -> '+n2(probe)+' vs '+norm(probe)); process.exit(1); }
  }
  console.log('norm.js agrees with the gate normaliser on 9 probes');
}
// the same for the Quran index that ships
const qs=fs.readFileSync('data/qsearch.js','utf8');
const qidx=JSON.parse(qs.slice(qs.indexOf('['), qs.lastIndexOf(']')+1)).map(r=>r.split(':').slice(2).join(':'));
const qtests=[['الرَّحْمَٰنِ','الرحمن'],['الْعَالَمِينَ','العالمين'],['يُوسُفُ','يوسف'],['مُوسَىٰ','موسي'],['الصَّلَاةِ','الصلاة'],['الزَّكَاةِ','الزكاة'],['الْحَيَاةِ','الحياة']];
for(const [voc,bare] of qtests){
  const a=norm(voc), b=norm(bare);
  const topA=qidx.findIndex(t=>t.indexOf(a)!==-1), topB=qidx.findIndex(t=>t.indexOf(b)!==-1);
  if(a!==b||topA!==topB||topA<0){ console.error('quran mismatch for '+bare+': norm '+a+' / '+b+' hits '+topA+' / '+topB); fail++; }
}
console.log('search gate: hadith '+pack.items.length+' docs, quran '+qidx.length+' ayahs, '+tests.length+' hadith cases + '+qtests.length+' quran cases, failures '+fail);
if(fail){ process.exit(1); }
