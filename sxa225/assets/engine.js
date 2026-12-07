'use strict';
(function(root){
 const fresh=()=>({workflows:[],runs:[],approvals:[],outbox:[],remote:{},syncAt:null});
 class LocalEngine {
 constructor(store){this.store=store;this.data=store.load()||fresh();for(const k of Object.keys(fresh()))if(this.data[k]===undefined)this.data[k]=fresh()[k];for(const r of this.data.runs)if(r.status==='running')r.status='interrupted';this.save();}
 save(){this.store.save(this.data);}
 id(){return Date.now().toString(36)+Math.random().toString(36).slice(2,9);}
 put(w){if(!w.name||!Array.isArray(w.graph?.nodes)||!Array.isArray(w.graph?.edges))throw Error('Name, nodes and edges are required');const ids=new Set(w.graph.nodes.map(n=>n.id));if(ids.size!==w.graph.nodes.length)throw Error('Node IDs must be unique');for(const e of w.graph.edges)if(!ids.has(e.from)||!ids.has(e.to))throw Error('An edge points to a missing node');const old=this.data.workflows.find(x=>x.id===w.id);const item={...w,id:w.id||this.id(),version:(old?.version||0)+1,updatedAt:new Date().toISOString(),dirty:true};this.data.workflows=this.data.workflows.filter(x=>x.id!==item.id);this.data.workflows.unshift(item);this.save();return item;}
 remove(id){this.data.workflows=this.data.workflows.filter(w=>w.id!==id);this.save();}
 async run(id,payload={}){const w=this.data.workflows.find(w=>w.id===id);if(!w)throw Error('Workflow missing');const r={id:this.id(),workflowId:id,name:w.name,graph:JSON.parse(JSON.stringify(w.graph)),payload,status:'running',startedAt:new Date().toISOString(),steps:[],outputs:{},pending:[],completed:[]};this.data.runs.unshift(r);this.save();return this.execute(r);}
 async execute(r){r.status='running';try{const nodes=r.graph.nodes;let remaining=nodes.filter(n=>!r.completed.includes(n.id));while(remaining.length){let moved=false;for(const n of [...remaining]){const incoming=r.graph.edges.filter(e=>e.to===n.id);if(incoming.some(e=>!r.completed.includes(e.from)))continue;moved=true;const input=incoming.length?r.outputs[incoming[incoming.length-1].from]:r.payload;const p=n.params||{};if(n.type==='approval'){const a={id:this.id(),runId:r.id,nodeId:n.id,title:p.title||'Review this run',status:'pending',at:new Date().toISOString(),input};this.data.approvals.unshift(a);r.status='waiting_approval';r.pending=[n.id];this.save();return r;}
 let output=input;
 if(n.type==='trigger.manual')output=r.payload;
 else if(n.type==='set')output={...(typeof input==='object'&&input!==null?input:{}),...(p.values||{})};
 else if(n.type==='text')output=String(p.template||'').replace(/\{\{([\w.]+)\}\}/g,(_,key)=>String(key.split('.').reduce((v,k)=>v?.[k],input)??''));
 else if(n.type==='math'){const value=p.field?Number(input?.[p.field]):Number(p.value??input);if(!Number.isFinite(value))throw Error('Math needs a number');const by=Number(p.by??0);output=p.op==='multiply'?value*by:p.op==='subtract'?value-by:p.op==='divide'?(by===0?(()=>{throw Error('Cannot divide by zero')})():value/by):value+by;}
 else if(n.type==='condition'){const v=p.field?input?.[p.field]:input;const pass=p.op==='contains'?String(v).includes(String(p.value)):p.op==='greater'?Number(v)>Number(p.value):String(v)===String(p.value);if(!pass){r.steps.push({node:n.id,type:n.type,status:'condition_false',output:v});r.status='stopped';r.finishedAt=new Date().toISOString();this.save();return r;}}
 else if(n.type==='delay'){const ms=Math.min(10000,Math.max(0,Number(p.ms)||0));await new Promise(ok=>setTimeout(ok,ms));}
 else if(n.type==='log')output=input;
 else if(n.type==='http'){if(!/^https:\/\//.test(p.url||''))throw Error('HTTP requires an HTTPS URL');if(typeof navigator!=='undefined'&&!navigator.onLine){r.status='waiting_network';r.pending=[n.id];this.save();return r;}try{const res=await fetch(p.url,{method:'GET',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('HTTP '+res.status);const text=await res.text();try{output=JSON.parse(text);}catch{output=text;}}catch(e){r.status='waiting_network';r.message=e.message;r.pending=[n.id];this.save();return r;}}
 else throw Error('Node '+n.type+' is not supported on device. Use the server for this workflow.');
 r.outputs[n.id]=output;r.completed.push(n.id);r.steps.push({node:n.id,type:n.type,status:'success',output,at:new Date().toISOString()});this.save();remaining=remaining.filter(x=>x.id!==n.id);}
 if(!moved)throw Error('Graph contains a cycle or blocked dependency');}
 r.status='success';r.finishedAt=new Date().toISOString();}catch(e){r.status='failed';r.message=e.message;r.finishedAt=new Date().toISOString();}this.save();return r;}
 async decide(id,allow){const a=this.data.approvals.find(a=>a.id===id&&a.status==='pending');if(!a)throw Error('Approval not pending');a.status=allow?'approved':'rejected';a.decidedAt=new Date().toISOString();const r=this.data.runs.find(r=>r.id===a.runId);if(!r)throw Error('Run missing');if(!allow){r.status='rejected';r.finishedAt=new Date().toISOString();this.save();return r;}r.completed.push(a.nodeId);r.outputs[a.nodeId]=a.input;r.steps.push({node:a.nodeId,type:'approval',status:'approved',output:a.input});r.pending=[];this.save();return this.execute(r);}
 async resume(id){const r=this.data.runs.find(r=>r.id===id);if(!r||!['waiting_network','interrupted'].includes(r.status))throw Error('This run cannot be resumed');return this.execute(r);}
 export(){return JSON.stringify({sentrixLocal:1,...this.data},null,2);}
 import(text){const j=JSON.parse(text);if(j.sentrixLocal!==1||!Array.isArray(j.workflows))throw Error('Not a local Sentrix backup');for(const w of j.workflows)this.put({...w,id:this.id()});return j.workflows.length;}
 }
 if(typeof module!=='undefined')module.exports=LocalEngine;root.LocalEngine=LocalEngine;
})(typeof window==='undefined'?globalThis:window);
