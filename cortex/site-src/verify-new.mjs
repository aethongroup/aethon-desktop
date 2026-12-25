const BASE=process.argv[2];
const j=async u=>{const r=await fetch(u);return r.ok?await r.text():null;};
const app=await j(BASE+'/app.js');
const checks=[
 /* His rule, 2026-12-25: no app picks its language from the device. This used to assert the opposite -
    that navigator.languages was present - so it is now the gate that keeps it out. */
 ['the device language does not decide (no navigator.languages in app.js)', !!app && !app.includes('navigator.languages')],
 ['old hardcoded English fallback gone', !!app && !app.includes("localStorage.getItem('omni.lang') || 'en'")],
];
const langs=['am','sr','ha','bn','ig','la','mr','pa','so','gu'];
let maskOk=0, aethon=[];
for (const l of langs){const t=await j(`${BASE}/i18n/${l}.json`); if(t&&t.includes('XXXX-XXXX-XXXX-XXXX')) maskOk++;}
const all=await j(BASE+'/i18n/ar.json');
checks.push([`code mask intact in ${maskOk}/${langs.length} sampled dictionaries`, maskOk===langs.length]);
// old company name anywhere in the dictionaries that ship
const list=['ar','de','fr','es','ru','zh','ja','hi','tr','it','pt','nl','pl','uk','sr','am','sw','yo','ha','ig'];
let hits=[]; for(const l of list){const t=await j(`${BASE}/i18n/${l}.json`); if(t&&/AETHON/i.test(t)) hits.push(l);}
checks.push([`old company name absent from ${list.length} sampled dictionaries`, hits.length===0]);
checks.push(['Arabic dictionary served non-empty', !!all && all.length>500]);
let bad=0;
for (const [n,ok] of checks){ if(!ok) bad++; console.log((ok?'PASS':'FAIL'),'|',n); }
if(hits.length) console.log('  hits:',hits.join(','));
process.exit(bad?1:0);
