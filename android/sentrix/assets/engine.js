'use strict';
(function(root){
/* The device speaks the console's node names.
   A workflow is authored once and can be read in two places: the console and this phone. The console's
   catalogue names its nodes logic.set, data.text, review.approval; this engine implemented the same
   operations under short names (set, text, approval), so a graph that came from the console stopped at
   its first step with "not supported on device" even when the device does implement that step.
   ALIAS maps a console name onto the local implementation that means the same thing, with the same
   params. It is a translation, not a second catalogue: a name that is not listed here is still refused,
   because refusing is honest and quietly running a different operation is not. Deliberately absent:
   logic.if and data.math (their params are not this engine's), trigger.webhook/cron (they resolve paths
   this engine does not), and every connector, which needs the server.
   data.template and data.text are both here, and both reach the same `text` branch, because the branch
   implements both operations faithfully: params.template renders {{placeholders}}, and params.op runs
   the console's text tool (upper, lower, trim, length, slice, replace, split, join, slug) with the
   console's params and returns the console's shapes. Before this they were absent, so the app's own
   copy - "On-device steps: ... text template ..." - promised a step the phone then refused with "not
   supported on device" for any graph authored in the console. A user reads that as the app lying. */
const ALIAS={'logic.set':'set','review.approval':'approval','logic.delay':'delay','logic.noop':'log','http.request':'http',
  'data.template':'text','data.text':'text'};
// Every type execute() has a branch for, canonical and alias alike.
const SUPPORTED=new Set(['trigger.manual','set','logic.set','text','math','condition','delay',
  'log','logic.noop','http.request','http','approval','review.approval','data.filter','data.sort','data.aggregate',
  'data.template','data.text']);
 const fresh=()=>({workflows:[],runs:[],approvals:[],outbox:[],remote:{},syncAt:null,audit:[]});
 class LocalEngine {
 constructor(store){this.store=store;this.data=store.load()||fresh();for(const k of Object.keys(fresh()))if(this.data[k]===undefined)this.data[k]=fresh()[k];for(const r of this.data.runs)if(r.status==='running')r.status='interrupted';this.save();}
 save(){this.store.save(this.data);}
 // The audit trail: what this device actually did, offline and after. The run record says how a run
 // ended; this says when it started, when it ended and what was decided, in one ordered list that
 // outlives the run. Capped so it cannot grow without bound.
 // What a param value means when it is a reference. A workflow's params name other nodes' outputs
// ("{{nodes.big.output.items}}") and the payload ("{{trigger.orders}}"), and until now only the text
// node understood that - so every other node received the literal braces. One resolver, used by the
// data nodes below, so the same expression means the same thing wherever it is written.
ref(v,r,scope){
  if(typeof v!=='string')return v;
  const m=/^\{\{\s*([\w.]+)\s*\}\}$/.exec(v.trim());
  if(!m)return v;
  const root=scope||{trigger:r.payload,nodes:Object.fromEntries(Object.entries(r.outputs||{}).map(([k,val])=>[k,{output:val}]))};
  const got=m[1].split('.').reduce((o,k)=>(o==null?undefined:o[k]),root);
  return got;
}
// The types this engine can actually finish on the device. A template's "runs here" claim is derived
// from this list rather than written by hand: a hand-kept flag is how three templates came to promise
// the device could run them when one could.
supports(t){return SUPPORTED.has(String(t));}
log(kind,extra){try{const a=Object.assign({id:this.id(),at:new Date().toISOString(),kind},extra||{});this.data.audit=this.data.audit||[];this.data.audit.unshift(a);if(this.data.audit.length>500)this.data.audit.length=500;this.save();return a;}catch(e){return null;}}
 id(){return Date.now().toString(36)+Math.random().toString(36).slice(2,9);}
 put(w){if(!w.name||!Array.isArray(w.graph?.nodes)||!Array.isArray(w.graph?.edges))throw Error('Name, nodes and edges are required');const ids=new Set(w.graph.nodes.map(n=>n.id));if(ids.size!==w.graph.nodes.length)throw Error('Node IDs must be unique');for(const e of w.graph.edges)if(!ids.has(e.from)||!ids.has(e.to))throw Error('An edge points to a missing node');const old=this.data.workflows.find(x=>x.id===w.id);const item={...w,id:w.id||this.id(),version:(old?.version||0)+1,updatedAt:new Date().toISOString(),dirty:true};this.data.workflows=this.data.workflows.filter(x=>x.id!==item.id);this.data.workflows.unshift(item);this.save();return item;}
 remove(id){this.data.workflows=this.data.workflows.filter(w=>w.id!==id);this.save();}
 async run(id,payload={}){const w=this.data.workflows.find(w=>w.id===id);if(!w)throw Error('Workflow missing');const r={id:this.id(),workflowId:id,name:w.name,graph:JSON.parse(JSON.stringify(w.graph)),payload,status:'running',startedAt:new Date().toISOString(),steps:[],outputs:{},pending:[],completed:[]};this.data.runs.unshift(r);this.save();this.log('run.started',{runId:r.id,workflow:r.name});return this.execute(r);}
 async execute(r){r.status='running';try{const nodes=r.graph.nodes;let remaining=nodes.filter(n=>!r.completed.includes(n.id));while(remaining.length){let moved=false;for(const n of [...remaining]){const incoming=r.graph.edges.filter(e=>e.to===n.id);if(incoming.some(e=>!r.completed.includes(e.from)))continue;moved=true;const input=incoming.length?r.outputs[incoming[incoming.length-1].from]:r.payload;const p=n.params||{};const ty=ALIAS[n.type]||n.type;if(ty==='approval'){const a={id:this.id(),runId:r.id,nodeId:n.id,title:p.title||'Review this run',status:'pending',at:new Date().toISOString(),input};this.data.approvals.unshift(a);r.status='waiting_approval';r.pending=[n.id];this.save();return r;}
 let output=input;
 if(ty==='trigger.manual'){if(p.payload!==undefined&&(!r.payload||!Object.keys(r.payload).length))r.payload=p.payload;output=r.payload;}
 else if(ty==='set')output={...(typeof input==='object'&&input!==null?input:{}),...(p.values||{})};
 else if(ty==='text'){
    if(p.op!==undefined){
      // The console's data.text tool, with its params and its shapes. It reads p.text rather than the
      // previous step's output, exactly as the console does, so a graph that ran there runs here.
      const s0=p.text===undefined||p.text===null?'':String(this.ref(p.text,r));
      switch(String(p.op)){
        case 'upper':output={text:s0.toUpperCase()};break;
        case 'lower':output={text:s0.toLowerCase()};break;
        case 'trim':output={text:s0.trim()};break;
        case 'length':output={length:s0.length};break;
        case 'slice':output={text:s0.slice(Number(p.start||0),p.end===undefined?undefined:Number(p.end))};break;
        case 'replace':output={text:s0.split(String(p.find??'')).join(String(p.with??''))};break;
        case 'split':output={parts:s0.split(String(p.separator??','))};break;
        case 'join':{const parts=this.ref(p.parts,r);if(!Array.isArray(parts))throw Error('Text join needs a list of parts');output={text:parts.join(String(p.separator??','))};break;}
        case 'slug':output={text:s0.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'')};break;
        default:throw Error('Node data.text with op "'+p.op+'" is not supported on device.');
      }
    } else output=String(p.template||'').replace(/\{\{([\w.]+)\}\}/g,(_,key)=>String(key.split('.').reduce((v,k)=>v?.[k],input)??''));
  }
 else if(ty==='math'){const value=p.field?Number(input?.[p.field]):Number(p.value??input);if(!Number.isFinite(value))throw Error('Math needs a number');const by=Number(p.by??0);output=p.op==='multiply'?value*by:p.op==='subtract'?value-by:p.op==='divide'?(by===0?(()=>{throw Error('Cannot divide by zero')})():value/by):value+by;}
 else if(ty==='data.filter'){const items=this.ref(p.items,r);if(!Array.isArray(items))throw Error('data.filter needs a list: pass items, for example {{trigger.orders}}');const c=p.condition||{};const cmp=(l,op,rr)=>{const L=(typeof l==='string'?this.ref(l,r,{item:undefined}):l);switch(op){case'gte':return Number(L)>=Number(rr);case'gt':return Number(L)>Number(rr);case'lte':return Number(L)<=Number(rr);case'lt':return Number(L)<Number(rr);case'ne':return String(L)!==String(rr);case'contains':return String(L).includes(String(rr));default:return String(L)===String(rr);}};output={items:items.filter(it=>cmp(this.ref(c.left,r,{item:it}),c.op,c.right)),count:0};output.count=output.items.length;}
 else if(ty==='data.sort'){const items=this.ref(p.items,r);if(!Array.isArray(items))throw Error('data.sort needs a list');const by=p.by,dir=p.order==='desc'?-1:1;output={items:[...items].sort((a,b)=>{const x=by?a?.[by]:a,y=by?b?.[by]:b;return x<y?-dir:x>y?dir:0;}),count:items.length};}
 else if(ty==='data.aggregate'){const items=this.ref(p.items,r);if(!Array.isArray(items))throw Error('data.aggregate needs a list');const f=p.field;const total=items.reduce((s,it)=>s+(Number(f?it?.[f]:it)||0),0);output={items,total,count:items.length};}
 else if(ty==='condition'){const v=p.field?input?.[p.field]:input;const pass=p.op==='contains'?String(v).includes(String(p.value)):p.op==='greater'?Number(v)>Number(p.value):String(v)===String(p.value);if(!pass){r.steps.push({node:n.id,type:n.type,status:'condition_false',output:v});r.status='stopped';r.finishedAt=new Date().toISOString();this.save();return r;}}
 else if(ty==='delay'){const ms=Math.min(10000,Math.max(0,Number(p.ms)||0));await new Promise(ok=>setTimeout(ok,ms));}
 else if(ty==='log')output=input;
 else if(ty==='http'){if(p.method&&String(p.method).toUpperCase()!=='GET')throw Error('Node http.request with method '+p.method+' needs the server: this device makes GET requests only');if(!/^https:\/\//.test(p.url||''))throw Error('HTTP requires an HTTPS URL');if(typeof navigator!=='undefined'&&!navigator.onLine){r.status='waiting_network';r.pending=[n.id];this.save();return r;}try{const res=await fetch(p.url,{method:'GET',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('HTTP '+res.status);const text=await res.text();try{output=JSON.parse(text);}catch{output=text;}}catch(e){r.status='waiting_network';r.message=e.message;r.pending=[n.id];this.save();return r;}}
 else throw Error('Node '+n.type+' is not supported on device. Use the server for this workflow.');
 r.outputs[n.id]=output;r.completed.push(n.id);r.steps.push({node:n.id,type:n.type,status:'success',output,at:new Date().toISOString()});this.save();remaining=remaining.filter(x=>x.id!==n.id);}
 if(!moved)throw Error('Graph contains a cycle or blocked dependency');}
 r.status='success';r.finishedAt=new Date().toISOString();this.log('run.finished',{runId:r.id,workflow:r.name,status:'success',steps:r.completed.length});}catch(e){r.status='failed';r.message=e.message;r.finishedAt=new Date().toISOString();this.log('run.failed',{runId:r.id,workflow:r.name,message:String(e.message||e)});}this.save();return r;}
 async decide(id,allow){const a=this.data.approvals.find(a=>a.id===id&&a.status==='pending');if(!a)throw Error('Approval not pending');a.status=allow?'approved':'rejected';a.decidedAt=new Date().toISOString();this.log(allow?'approval.approved':'approval.rejected',{runId:a.runId,workflow:(this.data.runs.find(r=>r.id===a.runId)||{}).name||'',title:a.title||''});const r=this.data.runs.find(r=>r.id===a.runId);if(!r)throw Error('Run missing');if(!allow){r.status='rejected';r.finishedAt=new Date().toISOString();this.save();return r;}r.completed.push(a.nodeId);r.outputs[a.nodeId]=a.input;r.steps.push({node:a.nodeId,type:'approval',status:'approved',output:a.input});r.pending=[];this.save();return this.execute(r);}
 async resume(id){const r=this.data.runs.find(r=>r.id===id);if(!r||!['waiting_network','interrupted'].includes(r.status))throw Error('This run cannot be resumed');return this.execute(r);}
 export(){return JSON.stringify({sentrixLocal:1,...this.data},null,2);}
 import(text){const j=JSON.parse(text);if(j.sentrixLocal!==1||!Array.isArray(j.workflows))throw Error('Not a local IDENT backup');for(const w of j.workflows)this.put({...w,id:this.id()});return j.workflows.length;}
 }
 if(typeof module!=='undefined')module.exports=LocalEngine;root.LocalEngine=LocalEngine;
})(typeof window==='undefined'?globalThis:window);
