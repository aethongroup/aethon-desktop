// Proves the sheet's four exits without a browser: OK resolves true, Cancel false, Escape false, backdrop
// false, and each exit removes the node and the key listener. A stub document is enough because the
// question here is the promise, not the pixels.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
// The tree is read from this file's own location, not the directory it happens to be run from: run from the
// repository root it could not find app.js and reported ENOENT instead of a verdict.
const HERE = dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(join(HERE, '..', 'app.js'),'utf8');
const m = src.match(/function askConfirm\(m\)\{[\s\S]*?\n\}/);
const t = src.match(/function askText\(title, value\)\{[\s\S]*?\n\}/);
if(!m) { console.log('FAIL: askConfirm not found'); process.exit(1); }
if(!t) { console.log('FAIL: askText not found'); process.exit(1); }
const listeners=[];
const body={children:[],appendChild(n){this.children.push(n);n.parentNode=this;},removeChild(n){this.children=this.children.filter(x=>x!==n);}};
function mk(tag){return {tag,style:{},attrs:{},children:[],parentNode:null,
  set className(v){this._c=v},get className(){return this._c},
  setAttribute(k,v){this.attrs[k]=v},addEventListener(t,f){(this._l=this._l||{})[t]=f},
  appendChild(n){this.children.push(n);n.parentNode=this},focus(){}};}
global.document={createElement:mk,body,
  addEventListener(t,f){listeners.push({t,f})},
  removeEventListener(t,f){const i=listeners.findIndex(x=>x.f===f);if(i>=0)listeners.splice(i,1);}};
global.window={};
const trText=(s)=>s;
const askConfirm = new Function('trText','document','window','return ('+m[0]+')')(trText,global.document,global.window);
const askText = new Function('trText','document','window','return ('+t[0]+')')(trText,global.document,global.window);

let pass=0, fail=0;
function check(name, got, want){ if(got===want){console.log('PASS: '+name);pass++;} else {console.log('FAIL: '+name+' got '+got+' want '+want);fail++;} }

async function run(kind){
  const p=askConfirm('Delete {name}?');
  const wrap=body.children[body.children.length-1];
  const row=wrap.children[0].children[1];
  const [no,yes]=row.children;
  if(kind==='ok') yes.onclick();
  if(kind==='cancel') no.onclick();
  if(kind==='escape') listeners.find(x=>x.t==='keydown').f({key:'Escape',preventDefault(){}});
  if(kind==='backdrop') wrap._l.click({target:wrap});
  if(kind==='inner') wrap._l.click({target:row});
  return p;
}
check('OK resolves true', await run('ok'), true);
check('Cancel resolves false', await run('cancel'), false);
check('Escape resolves false', await run('escape'), false);
check('a click on the backdrop resolves false', await run('backdrop'), false);
// a click inside the card must not close it: the promise stays pending
let settled=false; const pend=run('inner').then(()=>{settled=true;});
await new Promise(r=>setTimeout(r,30));
check('a click inside the card leaves it open', settled, false);
// every exit removes its node and its listener
check('nodes cleaned up', body.children.length, 1);
// the dialog left open above still owns one listener; nothing else may be left behind
check('only the open dialog holds a keydown listener', listeners.filter(x=>x.t==='keydown').length, 1);
body.children[body.children.length-1].children[0].children[1].children[1].onclick();
await new Promise(r=>setTimeout(r,10));
check('and closing it removes the last one', listeners.filter(x=>x.t==='keydown').length, 0);
// the message goes through the translator
const p2=askConfirm('Delete {name}?');
check('the message is on the card', body.children[body.children.length-1].children[0].children[0].textContent, 'Delete {name}?');
body.children[body.children.length-1].children[0].children[1].children[0].onclick();
await new Promise(r=>setTimeout(r,10));
// the field: Enter and OK resolve the text, Cancel and Escape resolve null, and the field is filled with the
// current name so renaming starts from it
async function field(kind){
  const p=askText('rename', 'Old name');
  const wrap=body.children[body.children.length-1];
  const card=wrap.children[0];
  const input=card.children[1];
  const [no,yes]=card.children[2].children;
  const startedWith = input.value;
  // the newest keydown listener belongs to this dialog: an earlier dialog in this file is still open on
  // purpose, so taking the first one would deliver the key to the wrong handler
  const newest = () => listeners.filter(x=>x.t==='keydown').pop().f;
  if(kind==='ok'){ input.value='New name'; yes.onclick(); }
  if(kind==='enter'){ input.value='New name'; newest()({key:'Enter',target:input,preventDefault(){}}); }
  if(kind==='cancel'){ no.onclick(); }
  if(kind==='escape'){ newest()({key:'Escape',preventDefault(){}}); }
  return {v: await p, startedWith};
}
const f1 = await field('ok'); check('the field starts on the current name', f1.startedWith, 'Old name');
check('OK resolves what was typed', f1.v, 'New name');
check('Enter resolves what was typed', (await field('enter')).v, 'New name');
check('Cancel resolves null', (await field('cancel')).v, null);
check('Escape resolves null', (await field('escape')).v, null);
check('the field cleans up after itself', listeners.filter(x=>x.t==='keydown').length, 0);

console.log(fail?('FAIL: '+fail+' of '+(pass+fail)):('PASS: all '+(pass+fail)+' cases'));
process.exit(fail?1:0);
