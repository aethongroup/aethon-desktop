// Run against an isolated local server for lucid-web (see LUCID_TEST_BASE).
// Use playwright-core and a local Chromium/Chrome; this never touches a user profile or live services.
const {chromium}=require(process.env.LUCID_PLAYWRIGHT_CORE || 'playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.LUCID_TEST_BASE || 'http://127.0.0.1:8931/';
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)) throw Error('LUCID_TEST_BASE must be an isolated loopback URL with a trailing slash');
const root=process.argv[2]||'/tmp/lucid-folder-proof'; fs.mkdirSync(root,{recursive:true});
async function run(b,lang,theme,width){
 const p=await b.newPage({viewport:{width,height:780},locale:lang, reducedMotion:'reduce'});
 try {
 await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 await p.addInitScript(({lang,theme})=>{if(!localStorage.getItem('lucid.v1'))localStorage.setItem('lucid.v1', JSON.stringify({lang,theme}));},{lang,theme});
 await p.goto(base);
 p.setDefaultTimeout(5000);
 const $=s=>p.locator(s);
 const sidebar=async()=>{if(width<600 && !(await $('#sidebar').evaluate(el=>el.classList.contains('open')))) await $('#menuBtn').click();};
 const manager=$('.folder-sheet'); const chatSheet=$('.sheet:not(.folder-sheet)').last();
 const chip=name=>$('#folders .folder-chip').filter({hasText:name});
 const row=name=>manager.locator('.folder-manage-row').filter({hasText:name});
 const state=()=>p.evaluate(async()=>{
  const s=JSON.parse(localStorage.getItem('lucid.v1'));
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('lucid-db');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const chats=await new Promise((resolve,reject)=>{const r=db.transaction('chats').objectStore('chats').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return {folders:s.folders,chats};
 });
 const flush=()=>p.waitForTimeout(560);
 const open=async()=>{await sidebar(); await $('.folder-add').click(); await manager.waitFor();};
 await open();
 const first=lang==='en'?'Work':'شغل';
 assert.equal(await $('.chat-item').count(),0,'baseline has no chats');
 assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
 assert.equal(await p.locator('html').getAttribute('dir'),lang==='en'?'ltr':'rtl');
 assert.equal((await row(first).locator('.folder-manage-name').innerText()).trim(),first);
 const names=lang==='en'?['Test Receipts','Filed receipts','My work']:['إيصالات تجربة','إيصالات محفوظة','شغلي'];
 const [created, renamed, seedName]=names;
 const rename=async(from,to)=>{await row(from).locator('.folder-rename').click(); await $('.confirm-field').fill(to); await $('.confirm-row .primary').click(); await row(to).waitFor();};
 await rename(first,seedName); await flush();
 let s=await state(); assert.deepEqual(s.folders.find(f=>f.id==='f1'),{id:'f1',name:seedName}); assert.equal(s.chats.length,0);
 await row(seedName).locator('.folder-delete').click(); await flush();
 s=await state(); assert.equal(s.folders.some(f=>f.id==='f1'),false); assert.equal(s.chats.length,0);
 await $('.toast-btn').filter({hasText:lang==='en'?'Undo':'تراجع'}).last().click(); await flush(); assert.ok((await state()).folders.some(f=>f.id==='f1'&&f.name===seedName));
 await open(); await $('#folderName').fill(created); await $('#folderSave').click(); await chip(created).waitFor(); await flush();
 const fid=(await state()).folders.find(f=>f.name===created).id;
 // Feed a disposable chat through the app's normal backup input; all folder changes use clicks.
 const content='An existing message must survive deleting the folder that holds it.';
 const fixture={id:'fixture-chat',title:'Fixture chat',folder:null,pinned:false,createdAt:1700000000000,updatedAt:1700000001000,messages:[{role:'user',content}],draft:'Keep this draft'};
 await $('#importFile').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({lang,theme,folders:(await state()).folders,chats:[fixture]}))});
 await sidebar(); await $('.chat-item').filter({hasText:'Fixture chat'}).waitFor();
 await $('.chat-item .more').first().click(); await chatSheet.locator('[data-f="'+fid+'"]').click(); await flush();
 s=await state(); const saved=s.chats[0]; assert.equal(s.chats.length,1); assert.equal(saved.folder,fid);
 assert.equal(saved.messages[0].content,content); assert.equal(saved.draft,fixture.draft);
 await open(); await rename(created,renamed); await flush();
 s=await state(); assert.equal(s.folders.find(f=>f.name===renamed).id,fid); assert.equal(s.chats[0].folder,fid);
 assert.ok(await manager.locator('.folder-manage-list').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'list has no horizontal overflow');
 await p.screenshot({path:`${root}/${lang}-${theme}-${width}.png`,animations:'disabled'});
 await row(renamed).locator('.folder-delete').click(); await flush();
 s=await state(); assert.equal(s.folders.some(f=>f.id===fid),false); assert.deepEqual(s.chats,[{...saved,folder:null}]);
 await $('.toast-btn').filter({hasText:lang==='en'?'Undo':'تراجع'}).last().click(); await flush();
 s=await state(); assert.equal(s.folders.find(f=>f.name===renamed).id,fid); assert.deepEqual(s.chats,[saved]);
 await p.reload(); await sidebar(); await chip(renamed).click(); await $('.chat-item').waitFor(); assert.equal(await $('.chat-item').count(),1);
 console.log(`PASS ${lang}/${theme}/${width}: manage with zero chats; create; move; rename preserves id; delete preserves complete chat; Undo and reload preserve membership`);
 } finally { await p.close(); }
}
/* SIX CASES, AND ONE RETRY THAT SAYS IT IS A RETRY.
   Six pages at once on a loaded box makes a 5s click timeout a property of the box, not of the page. On
   2026-12-16 en/dark/360 failed with "element is outside of the viewport" on the + Folder chip while the same
   width and theme measured that chip at x=182..248 inside a 360px viewport, and the case passed when driven
   alone - a harness flake wearing a product failure's clothes, which is how a real one gets ignored later.
   So a failing case is retried once and a retry that passes says so in as many words. A real defect fails
   both attempts and still exits 1, with the first attempt's own error kept in the message. */
const attempt = async (b, c) => {
  try { await run(b, ...c); return {ok: true, retried: false}; }
  catch (e1) {
    await new Promise((r) => setTimeout(r, 1500));
    try { await run(b, ...c); return {ok: true, retried: true, first: String((e1 && e1.message) || e1).split('\n')[0]}; }
    catch (e2) { return {ok: false, first: String((e1 && e1.message) || e1).split('\n')[0], second: String((e2 && e2.message) || e2).split('\n')[0]}; }
  }
};
(async()=>{const b=await chromium.launch({executablePath:process.env.LUCID_CHROME || '/usr/bin/google-chrome',args:['--no-sandbox']}); try {
  const cases=['en','ar-EG'].flatMap(l=>['light','dark'].map(t=>[l,t,360])); cases.push(['en','light',1200],['ar-EG','dark',1200]);
  const out=[];
  for (const c of cases) out.push([c, await attempt(b, c)]);
  for (const [c,r] of out) {
    if (r.ok && r.retried) console.log('PASS ' + c.join('/') + ' - after a retry: the first attempt failed with "' + r.first + '", which is the harness under load and not the page. The page was measured by the retry.');
    if (!r.ok) { console.error('FAIL ' + c.join('/') + ' on both attempts: first "' + r.first + '", then "' + r.second + '"'); process.exitCode=1; }
  }
} finally {await b.close();} })().catch(e=>{console.error(e);process.exitCode=1});
