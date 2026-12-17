import {spawn} from 'child_process';
const B='http://localhost:8811';const PORT=9933;
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/ud_sy'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},120000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:'+PORT+'/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,500))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0;const pend={};const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result)}};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Page.navigate',{url:B+'/?demo=1'});
await new Promise(r=>setTimeout(r,4500));
const q=async(e,aw)=>{const r=await send('Runtime.evaluate',{returnByValue:true,awaitPromise:!!aw,timeout:110000,expression:e});return (r.result&&r.result.value)!==undefined?r.result.value:JSON.stringify(r)};
await q("try{S.me.su=1;S.me.photo=1;S.me.perm={sell:1,cust:1,tot:1,work:1,daily:1,stock:1};render()}catch(e){}");
const JS=`(function(){
 function mk(rows){let out=[],y=20;rows.forEach(function(ws){let x=20;ws.forEach(function(w){out.push(['5','1','1','1','1','1',x,y,Math.max(30,w.length*13),30,'90',w].join('\\t'));x+=Math.max(30,w.length*13)+20});y+=62});return out.join('\\n')}
 var cases=[
  ['١ رقم في أول السطر',['2','أسمنت أسود','4200']],
  ['٢ رقم في وسط السطر',['طوب أحمر','3','2200']],
  ['٣ كله أرقام عربية',['٤','أسمنت أبيض','٤٢٠٠']],
  ['٤ لاتيني وعربي مخلوط',['5','طوب','٢٢٠٠']],
  ['٥ سطر من غير أرقام',['محمد سعيد']],
  ['٦ اسم فيه رقم',['علي٢','1','900']],
  ['٧ فارسي وعشري وألفي',['۲٫۵','أسمنت','۴٬۲۰۰']],
  ['٨ أرقام ملزوقة في الاسم',['أسمنت٦','2','4200']]
 ];
 var out=[];
 cases.forEach(function(c){
  var tsv=mk([['حسين عبدالله'],c[1]]);
  var g='';try{g=ocrRowsG(tsv,'paper')}catch(e){g='ERR '+e.message}
  var txt=c[1].join(' ');
  var pl='';try{pl=ocrRows(txt,'paper')}catch(e){pl='ERR '+e.message}
  out.push({case:c[0],line:txt,norm:digN(txt),nums:lineNums(txt),item:lineItem(txt),tsv:g,plain:pl});
 });
 var late=[];
 return new Promise(function(res){
  var i=0;
  function step(){
   if(i>=cases.length){res(JSON.stringify({rows:out,parse:late})) ;return}
   var c=cases[i];var tsv=mk([['حسين عبدالله'],c[1]]);
   ocrParseG(tsv,null,'paper',null).then(function(r){late.push({case:c[0],out:r});i++;step()},function(e){late.push({case:c[0],err:String(e)});i++;step()});
  }
  step();
 });
})()`;
const r=await q(JS,true);
console.log('RESULT',typeof r=='string'?r:JSON.stringify(r));
process.exit(0);
