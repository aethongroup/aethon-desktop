function guide(){const d=$('#detail');if(cur||!d||d.dataset.open)return;d.classList.remove('mut');
 const go=n=>()=>{tab=n;show()};
 const LGS=[['en','English'],['ar','\u0627\u0644\u0639\u0631\u0628\u064A\u0629'],['de','Deutsch'],['fa','\u0641\u0627\u0631\u0633\u06CC'],['ug','\u0626\u06C7\u064A\u063A\u06C7\u0631\u0686\u06D5']];
 const curL=localStorage.getItem('sx-tl')||LANG;
 const lg=el('select',{translate:'no','aria-label':'Language',style:'min-width:10rem',onchange:e=>{const c=e.target.value;if(c==='en'||c==='ar'){localStorage.setItem('sx-lang',c);localStorage.removeItem('sx-tl')}else{localStorage.setItem('sx-lang','en');localStorage.setItem('sx-tl',c)}location.reload()}},...LGS.map(([c,n])=>{const o=el('option',{value:c},n);if(c===curL)o.selected=true;return o}));
 d.replaceChildren(el('div',{class:'row',style:'margin-bottom:8px;align-items:center;gap:8px'},el('span',{class:'mut',translate:'no'},'Language'),lg),el('h2',{},'Welcome to IDENT'),el('div',{class:'mut'},'IDENT runs your automations for you: something happens (a webhook, a schedule), then it does the steps.'),el('h3',{},'Getting started'),el('ol',{style:'line-height:1.8;padding-inline-start:20px'},
  el('li',{},'Start from a ',el('a',{href:'#',onclick:e=>{e.preventDefault();go('Templates')()}},'template'),' or press New for an empty workflow.'),
  el('li',{},'Press Run with sample data. It runs without sending anything real (dry run).'),
  el('li',{},'Open a failed run and read "Why it failed".'),
  el('li',{},'Look up any node in the ',el('a',{href:'#',onclick:e=>{e.preventDefault();go('Nodes')()}},'Nodes'),' tab.'),
  el('li',{},'Switch a workflow on only when you are happy with it.')),el('div',{class:'mut'},'Pick a workflow on the left to see it here.'))}