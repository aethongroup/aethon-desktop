// Deploy gate: no Latin script in any Arabic field we render on a hadith card.
const fs=require('fs');
let bad=[];
function load(file,key){
  const t=fs.readFileSync(file,'utf8');
  const i=t.indexOf('=');
  return JSON.parse(t.slice(i+1).replace(/;\s*$/,''))[key];
}
const items=load('data/hadith.js','items');
const meta=load('data/hadith.js','collections');
const LAT=/[A-Za-z]/;
for(const c of meta){ if(LAT.test(c.ar)) bad.push('collection ar: '+c.ar); }
let n=0, missing=0;
for(const it of items){
  n++;
  if(it.grade && it.grade.ar && LAT.test(it.grade.ar)) bad.push(it.id+' grade.ar: '+it.grade.ar);
  if(it.bookAr && LAT.test(it.bookAr)) bad.push(it.id+' bookAr: '+it.bookAr);
  if(it.bookAr && it.bookAr.indexOf('\u0649')>-1) bad.push(it.id+' bookAr keeps alef maqsura: '+it.bookAr);
  const ACC=new Set(['bukhari','muslim','abudawud','tirmidhi','ibnmajah']);
  if(!it.bookAr && it.book){ missing++; if(ACC.has(it.col)) bad.push(it.id+' accepted collection but no Arabic book name'); }
}
console.log('hadith items '+n+' | latin leaks '+bad.length+' | book names still English (line hidden in Arabic) '+missing);
if(bad.length){ console.error(bad.slice(0,10).join('\n')); process.exit(1); }
