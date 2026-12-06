# "Create with AI" (validated, self-correcting), the operator overview, webhook flood protection and the strict CSP.
import json, urllib.request, re, time
P=3191
def call(m,p,b=None,tok=None,ws=None,raw=False):
    h={'content-type':'application/json'}
    if tok: h['authorization']='Bearer '+tok
    if ws: h['x-workspace']=ws
    r=urllib.request.Request(f'http://localhost:{P}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
    try:
        x=urllib.request.urlopen(r,timeout=60); body=x.read()
        return (x.status,dict(x.headers),body.decode()) if raw else (x.status,json.loads(body or b'{}'))
    except urllib.error.HTTPError as e:
        body=e.read()
        if raw: return e.code,dict(e.headers),body.decode()
        try: return e.code,json.loads(body or b'{}')
        except Exception: return e.code,{}
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:260]) if (extra!='' and not c) else ''))
K='k'; LLM='http://127.0.0.1:4700'
A=call('POST','/api/setup',{'name':'Root','email':'root@sentrix.test','password':'rootpassword1'},tok=K)[1]['token']
gen=lambda prompt,tok=A,**kw:call('POST','/api/workflows/generate',{'prompt':prompt,'baseUrl':LLM,'model':'claude-test',**kw},tok=tok)
s,r=gen('GEN:ok when an order arrives tell the team on Slack'); ok(s==400 and 'ANTHROPIC_KEY' in r['error'],'no key yet: tells you which secret to add',(s,r))
call('PUT','/api/secrets/ANTHROPIC_KEY',{'value':'sk-ant-test'},tok=A)
n0=len(call('GET','/api/workflows',tok=A)[1]['workflows'])
s,r=gen('GEN:ok when an order arrives tell the team on Slack'); wf=r.get('workflow',{})
ok(s==201 and r['attempts']==1 and r['needs']==['SLACK_URL'] and r['usage']['inputTokens' if 'inputTokens' in r['usage'] else 'in']==100,'plain description -> valid workflow in one try, lists the secrets it needs',r)
full=call('GET','/api/workflows/'+wf['id'],tok=A)[1]; nodes=full['graph']['nodes']
ok(len(nodes)==3 and not full.get('active') and all(isinstance(n.get('x'),int) and isinstance(n.get('y'),int) for n in nodes),'created OFF, with canvas positions',full.get('active'))
s,r=gen('GEN:retry something that the first draft gets wrong'); ok(s==201 and r['attempts']==2,'invalid first draft: validator errors go back to the model, second draft is valid',r)
s,r=gen('GEN:fenced an answer wrapped in chatty text and a code fence'); ok(s==201 and r['attempts']==1,'JSON inside a ```json fence with chatter around it is understood',r)
s,r=gen('GEN:notjson the model first answers with plain text'); ok(s==201 and r['attempts']==2,'a non-JSON first answer is corrected on the next try',r)
s,r=gen('GEN:key the model pastes a real looking token'); g=call('GET','/api/workflows/'+r['workflow']['id'],tok=A)[1]
ok(s==201 and r['warnings'] and 'xoxb-' not in json.dumps(g) and '{{secrets.API_KEY}}' in json.dumps(g),'a real-looking key from the model is replaced by a secret placeholder',r)
cnt=len(call('GET','/api/workflows',tok=A)[1]['workflows'])
s,r=gen('GEN:bad the model keeps inventing a node type'); ok(s==422 and isinstance(r.get('details'),list) and r['details'] and all(isinstance(x,str) for x in r['details']) and len(call('GET','/api/workflows',tok=A)[1]['workflows'])==cnt,'three invalid drafts -> 422 with the errors, nothing is created',(s,r))
ok(gen('short')[0]==400 and gen('GEN:ok '+'x'*2100)[0]==400,'prompt length is checked')
ok(gen('GEN:ok something',provider='nope')[0]==400 and gen('GEN:ok something',provider='openai')[0]==400,'provider and model are checked')
aud=[e['action'] for e in call('GET','/api/audit?limit=60',tok=A)[1]['entries']]; ok('workflow.generated' in aud,'generation is in the audit log')
# roles
call('POST','/api/users',{'name':'View','email':'view@x.com','password':'viewpassword1','role':'viewer'},tok=A); V=call('POST','/api/login',{'email':'view@x.com','password':'viewpassword1'})[1]['token']
ok(gen('GEN:ok viewers may not generate',tok=V)[0]==403,'viewers cannot generate')
# rate limit (10 per 10 minutes per workspace)
codes=[gen('GEN:ok keep going')[0] for _ in range(12)]; ok(429 in codes,'generation is rate limited per workspace: '+str(codes[-4:]))
# operator overview
s,r=call('GET','/api/platform',tok=A); ok(s==200 and r['totals']['workspaces']>=1 and r['workspaces'][0]['name']=='Main' and {'seats','workflows','plan','runsThisMonth'}<=set(r['workspaces'][0]),'platform admin sees every workspace with usage',r)
call('POST','/api/workspaces',{'name':'Customer One'},tok=A); ok(any(w['name']=='Customer One' for w in call('GET','/api/platform',tok=A)[1]['workspaces']),'new workspaces show up')
ok(call('GET','/api/platform',tok=V)[0]==403,'regular users cannot see the platform overview')
# CSP
s,h,body=call('GET','/',raw=True); csp=h.get('content-security-policy',''); nonces=re.findall(r'<script nonce="([^"]+)"',body)
ok("script-src 'nonce-" in csp and "object-src 'none'" in csp and "frame-ancestors 'self'" in csp and nonces and set(nonces)=={re.search(r"nonce-([^']+)'",csp).group(1)} and '<script>' not in body,'every inline script carries the per-request nonce, the CSP blocks everything else')
s,h2,body2=call('GET','/',raw=True); ok(re.search(r"nonce-([^']+)'",h2['content-security-policy']).group(1)!=re.search(r"nonce-([^']+)'",csp).group(1),'the nonce changes on every request')
# webhook flood protection (the runner starts this server with SENTRIX_HOOK_RATE=10)
w=call('POST','/api/workflows',{'name':'flood','graph':{'nodes':[{'id':'h','type':'trigger.webhook','params':{'path':'/p'}},{'id':'m','type':'logic.set','params':{'values':{'x':'1'}}}],'edges':[{'from':'h','to':'m'}]}},tok=A)[1]['id']; call('POST',f'/api/workflows/{w}/activate',{},tok=A)
res=[]
for _ in range(30):
    rq=urllib.request.Request(f'http://localhost:{P}/hooks/{w}/p',method='POST',data=b'{}',headers={'content-type':'application/json'})
    try: res.append((urllib.request.urlopen(rq).status,None))
    except urllib.error.HTTPError as e: res.append((e.code,e.headers.get('retry-after')))
codes=[c for c,_ in res]; ok(codes[0]==202 and 429 in codes and all(r==('60') for c,r in res if c==429) and codes.count(202)<=10,'webhook flood: first calls pass, the rest get 429 + Retry-After',codes)
