/* After a manual run: put the run in the list, refresh the sidebar's last-run line, and bring the result
   into view. Before this, pressing Run rendered the run below Recent runs and Version history and refreshed
   neither the list nor the sidebar, so the page looked unchanged and the evidence was a scroll away. */
function afterRun(r,out,graph){
  try{
    const rb=$('#runs');
    if(rb){
      const n=Array.isArray(r.steps)?r.steps.length:(r.steps||0);
      const row=el('div',{class:'row wf',onclick:async()=>showRun(await api('GET','/api/runs/'+r.id),out,graph)},el('span',{class:'pill '+r.status},r.status),r.source||'manual',el('span',{class:'mut'},new Date(r.startedAt||Date.now()).toLocaleString()+' \xB7 '+n+' steps'));
      const keep=rb.textContent==='No runs yet.'?[]:[...rb.children];
      rb.replaceChildren(row,...keep);
    }
    loadList();
    out.scrollIntoView({block:'start'});
  }catch(e){}
}
async function open(id){cur=id;loadList();const w=await api('GET','/api/workflows/'+id);const{runs}=await api('GET','/api/runs?workflowId='+id+'&limit=15');const D=$('#detail');D.className='card';D.replaceChildren();
 const EDW=el('div'),ED={get:null};const pl=el('textarea',{style:'min-height:60px'});pl.value=(()=>{try{return localStorage.getItem('sx-pl-'+id)||'{}'}catch{return'{}'}})();const msg=el('div',{class:'mut'});const out=el('div');
 const say=(t,bad)=>{msg.textContent=T(t);msg.style.color=bad?'var(--bad)':'var(--ok)'};ED.get=visualEditor(w.graph,EDW,say);
 const act=(label,fn,g)=>el('button',{class:g?'g':'',onclick:async()=>{try{await fn()}catch(e){say(e.message,1)}}},label);
 D.append(el('div',{class:'row',style:'justify-content:space-between'},el('h2',{},w.name+' (v'+w.version+')'),el('div',{class:'row'},
  act(w.active?'Deactivate':'Activate',async()=>{await api('POST',\`/api/workflows/\${id}/\${w.active?'deactivate':'activate'}\`);open(id)},1),
  act(w.archived?'Unarchive':'Archive',async()=>{await api('POST',\`/api/workflows/\${id}/\${w.archived?'unarchive':'archive'}\`);if(!w.archived)say('Archived and switched off. Find it under Archived.');await loadList();open(id)},1),act('Duplicate',async()=>{const c=await api('POST',\`/api/workflows/\${id}/duplicate\`);cur=c.id;await loadList();open(c.id)},1),act('Export',async()=>{const f=await api('GET',\`/api/workflows/\${id}/export\`);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(f,null,2)],{type:'application/json'}));a.download=w.name.replace(/[^\\w\\-]+/g,'_')+'.ident.json';document.body.append(a);a.click();a.remove();say('Exported (keep the file private if it has raw keys inside)')},1),
  act('Delete',async()=>{if(confirm('Delete this workflow and keep its runs?')){await api('DELETE','/api/workflows/'+id);cur=null;D.textContent=T('Deleted.');loadList()}},1))),
  el('div',{class:'mut'},'Webhook URLs: '+w.graph.nodes.filter(n=>n.type==='trigger.webhook').map(n=>location.origin+'/hooks/'+id+n.params.path).join(', ')||'none'),tagsBox(w,id,say),hookBox(w,id,out),el('h3',{style:'margin-top:12px'},'Editor'),EDW,el('div',{class:'row',style:'margin-top:6px'},act('Save as new version',async()=>{const u=await api('PUT','/api/workflows/'+id,{graph:ED.get()});say('Saved, now v'+u.version);open(id)})),
  el('h3',{style:'margin-top:12px'},'Run now (trigger payload)'),pl,el('div',{class:'row',style:'margin-top:6px'},act('Run',async()=>{const r=await api('POST',\`/api/workflows/\${id}/run\`,{payload:payloadOf(pl,id)});say('Run '+r.status);showRun(r,out,w.graph);afterRun(r,out,w.graph)}),act('Dry run',async()=>{const r=await api('POST',\`/api/workflows/\${id}/run\`,{payload:payloadOf(pl,id),dryRun:true});say('Dry run '+r.status+': nothing was sent');showRun(r,out,w.graph)},1),act('Fill sample data',async()=>{pl.value=JSON.stringify(samplePayload(w.graph),null,2);say('Sample built from the {{trigger...}} fields this workflow uses. Edit it as you like.')},1),act('Format',async()=>{pl.value=JSON.stringify(payloadOf(pl,id),null,2)},1)),msg,
  out,versionsBox(w,id,say,()=>open(id)),alertBox(w,id,say),el('h3',{style:'margin-top:12px'},'Recent runs'),el('div',{id:'runs'},runs.length?runs.map(r=>el('div',{class:'row wf',onclick:async()=>showRun(await api('GET','/api/runs/'+r.id),out,w.graph)},el('span',{class:'pill '+r.status},r.status),r.source,el('span',{class:'mut'},new Date(r.startedAt).toLocaleString()+' \xB7 '+r.steps+' steps'))):'No runs yet.'))}