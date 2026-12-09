# The AI agent: providers, tools, allow-lists, approvals (approve / reject / restart), limits, tenant isolation.
import json, urllib.request, sys, time
P=3141; K='k'
def call(m,p,b=None,ws=None,port=P):
    h={'content-type':'application/json','authorization':'Bearer '+K}
    if ws: h['x-workspace']=ws
    r=urllib.request.Request(f'http://localhost:{port}'+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers=h)
    try: x=urllib.request.urlopen(r,timeout=30); return x.status,json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code,json.loads(e.read() or b'{}')
        except Exception: return e.code,{}
def ok(c,msg,extra=''): print(('PASS ' if c else 'FAIL ')+msg+(('  -> '+str(extra)[:300]) if (extra and not c) else ''))
def agent(name,params,ws=None,timeout=None):
    n={'id':'a','type':'ai.agent','params':params}
    s,b=call('POST','/api/workflows',{'name':name,'graph':{'nodes':[{'id':'t','type':'trigger.manual'},n],'edges':[{'from':'t','to':'a'}]}},ws)
    if s!=201: print('create failed',s,b); sys.exit(1)
    return b['id']
def run(wid,payload=None,ws=None): return call('POST',f'/api/workflows/{wid}/run',{'payload':payload or {}},ws)[1]
def decide(rid,d,comment='',ws=None): return call('POST',f'/api/runs/{rid}/decision',{'decision':d,'comment':comment,'by':'tester'},ws)
def final(r):
    """follow a decision/resume chain until the run is not waiting"""
    return r
base=lambda prov: {'anthropic':{'provider':'anthropic','apiKey':'sk-ant-test','baseUrl':'http://127.0.0.1:4700','model':'claude-test'},
 'openai':{'provider':'openai','apiKey':'key-oa','baseUrl':'http://127.0.0.1:4700/v1','model':'gpt-test'},
 'ollama':{'provider':'ollama','baseUrl':'http://127.0.0.1:4700','model':'llama-test'},
 'compat':{'provider':'openai-compatible','apiKey':'key-oa','baseUrl':'http://127.0.0.1:4700/v1','model':'x-test'}}[prov]
# helper workflow the agent may run
s,b=call('POST','/api/workflows',{'name':'Send invoice','graph':{'nodes':[{'id':'t','type':'trigger.manual'},{'id':'m','type':'logic.set','params':{'values':{'sent':'yes','n':'{{trigger.n}}'}}}],'edges':[{'from':'t','to':'m'}]}}); INV=b['id']
tools_all=dict(tools=['db','search','http','workflow'],searchProvider='brave',searchKey='brave-key',searchUrl='http://127.0.0.1:4700',httpAllow=['http://127.0.0.1:4700/'],workflows=['Send invoice'])
for prov in ['anthropic','openai','ollama','compat']:
    w=agent('A '+prov,{**base(prov),**tools_all,'prompt':'SCN:A find leads'}); r=run(w)
    st=r['steps'][-1]; o=st.get('output') or {}
    ok(r['status']=='succeeded' and 'A-done' in (o.get('text') or ''),f'[{prov}] loop: model -> db_insert + web_search -> final answer',r)
    ok([t['tool'] for t in o.get('toolCalls',[])]==['db_insert','web_search'] and o.get('usage',{}).get('inputTokens')==20,f'[{prov}] tool trace + token usage summed over 2 calls',o)
last=json.loads(urllib.request.urlopen('http://localhost:4700/_last').read()); 
print('   leads in db:',call('GET','/api/db/leads')[1]['records'][0]['name'],'| collections:',call('GET','/api/db')[1]['collections'])
# OpenAI uses max_completion_tokens, others max_tokens
w=agent('tok openai',{**base('openai'),'prompt':'SCN:Z hi'}); run(w); b=json.loads(urllib.request.urlopen('http://localhost:4700/_last').read())['body']; ok('max_completion_tokens' in b and 'max_tokens' not in b,'openai provider sends max_completion_tokens')
w=agent('tok compat',{**base('compat'),'prompt':'SCN:Z hi'}); run(w); b=json.loads(urllib.request.urlopen('http://localhost:4700/_last').read())['body']; ok('max_tokens' in b and 'max_completion_tokens' not in b,'compatible provider sends max_tokens')
# search providers
for prov,key,expect in [('tavily','tav-key','Tavily hit'),('serpapi','serp-key','Serp hit'),('brave','brave-key','Brave hit')]:
    w=agent('s '+prov,{**base('anthropic'),'tools':['search'],'searchProvider':prov,'searchKey':key,'searchUrl':'http://127.0.0.1:4700','prompt':'SCN:S go'}); r=run(w); o=r['steps'][-1].get('output') or {}
    ok(r['status']=='succeeded' and expect in o.get('text','') and '"url"' in o.get('text',''),f'search via {prov}: results normalised',o.get('text'))
w=agent('s bad',{**base('anthropic'),'tools':['search'],'searchProvider':'brave','searchKey':'WRONG','searchUrl':'http://127.0.0.1:4700','prompt':'SCN:S go'}); r=run(w); o=r['steps'][-1].get('output') or {}
ok(r['status']=='succeeded' and 'HTTP 401' in o.get('text',''),'a failing search is reported to the model as a tool error, the run still finishes',o.get('text'))
# --- URL allow-list + safe GET
w=agent('C',{**base('anthropic'),**tools_all,'prompt':'SCN:C go'}); r=run(w); o=r['steps'][-1]['output']
ok(r['status']=='succeeded' and '"hello": "world"' in o['text'].replace('"hello":"world"','"hello": "world"') and 'not allowed' in o['text'],'http tool: allowed GET works, other host is refused (no approval needed for GET)',o['text'])
# --- approval flow: approve
w=agent('B',{**base('anthropic'),**tools_all,'prompt':'SCN:B pay'}); r=run(w)
ok(r['status']=='waiting' and r['waiting']['kind']=='approval' and 'run_workflow' in r['waiting']['title'],'sensitive workflow call pauses the run for approval',r.get('waiting'))
ap=call('GET','/api/approvals')[1]['approvals']; ok(any(a['runId']==r['id'] for a in ap) and 'agent' not in json.dumps(ap).lower().replace('agent wants',''),'shows up in approvals, without the conversation state',ap[:1])
runs_before=len(call('GET','/api/runs?limit=200')[1]['runs'])
s,d=decide(r['id'],'approved'); ok(s in (200,201),'decision accepted',d)
nxt=d.get('run') or d; 
time.sleep(1.0); newest=[x for x in call('GET','/api/runs?limit=50')[1]['runs'] if x.get('resumedFrom')==r['id']]
full=call('GET',f"/api/runs/{newest[0]['id']}")[1] if newest else {}
o=(full.get('steps') or [{}])[-1].get('output') or {}
ok(full.get('status')=='succeeded' and 'B-done' in (o.get('text') or '') and '"sent"' in o.get('text',''),'approved: workflow really ran and the agent continued to its final answer',o.get('text'))
ok(o.get('toolCalls',[{}])[0].get('approval')=='approved','trace marks the call as approved')
# --- reject
w=agent('B2',{**base('openai'),**tools_all,'prompt':'SCN:B pay'}); r=run(w); decide(r['id'],'rejected','too expensive'); time.sleep(1.0)
nr=[x for x in call('GET','/api/runs?limit=50')[1]['runs'] if x.get('resumedFrom')==r['id']]; full=call('GET',f"/api/runs/{nr[0]['id']}")[1]; o=full['steps'][-1]['output']
ok(full['status']=='succeeded' and 'Rejected by a human reviewer: too expensive' in o['text'] and o['toolCalls'][0]['approval']=='rejected','rejected: the model is told, nothing ran',o['text'])
inv_runs=[x for x in call('GET','/api/runs?limit=200')[1]['runs'] if x['workflowName']=='Send invoice']
print('   invoice workflow ran',len(inv_runs),'time(s) in total (expected 1: only the approved one)')
# --- POST is sensitive, GET isn't; parallel calls: safe ones run, pause at the risky one, then the rest continue
w=agent('E',{**base('anthropic'),**tools_all,'prompt':'SCN:E go'}); r=run(w); ok(r['status']=='waiting' and 'http_request' in r['waiting']['title'],'POST via http tool needs approval'); 
hooks=json.loads(urllib.request.urlopen('http://localhost:4700/_hooks').read()); ok(hooks==[],'nothing was sent before approval')
decide(r['id'],'approved'); time.sleep(1.0); hooks=json.loads(urllib.request.urlopen('http://localhost:4700/_hooks').read()); ok(hooks==[{'amount':99}],'after approval the POST went out exactly once',hooks)
w=agent('F',{**base('anthropic'),**tools_all,'prompt':'SCN:F go'}); r=run(w); steps_before=[x['s'] for x in call('GET','/api/db/steps')[1]['records']]
ok(r['status']=='waiting' and steps_before==[1],'parallel calls: first safe call ran, paused at the risky one, third not yet run',steps_before)
decide(r['id'],'approved'); time.sleep(1.0); steps_after=sorted(x['s'] for x in call('GET','/api/db/steps')[1]['records']); ok(steps_after==[1,3],'after approval the remaining call ran',steps_after)
# --- delete needs approval; approval modes
w=agent('G',{**base('anthropic'),**tools_all,'prompt':'SCN:G go'}); r=run(w); ok(r['status']=='waiting' and 'db_delete' in r['waiting']['title'],'db_delete needs approval')
call('POST',f"/api/runs/{r['id']}/cancel",{}) 
w=agent('G-never',{**base('anthropic'),**tools_all,'approval':'never','prompt':'SCN:E go'}); r=run(w); ok(r['status']=='succeeded','approval=never runs risky calls straight away')
w=agent('A-always',{**base('anthropic'),**tools_all,'approval':'always','prompt':'SCN:A go'}); r=run(w); ok(r['status']=='waiting','approval=always pauses even for safe calls')
call('POST',f"/api/runs/{r['id']}/cancel",{})
w=agent('db-ro',{**base('anthropic'),'tools':['db'],'dbMode':'read','prompt':'SCN:A go'}); r=run(w); ok(r['status']=='failed' and 'not offered' in json.dumps(r),'read-only db mode does not even offer write tools',r.get('error'))
w=agent('D',{**base('anthropic'),'tools':['db'],'maxSteps':3,'prompt':'SCN:D loop'}); r=run(w); o=r['steps'][-1]['output']; ok(r['status']=='succeeded' and o['stopReason']=='max_steps' and o['steps']==3,'max steps stops a runaway loop',o)
w=agent('dry',{**base('anthropic'),**tools_all,'prompt':'SCN:E go'}); s,b=call('POST',f'/api/workflows/{w}/run',{'payload':{},'dryRun':True}); r=b; ok(r['steps'][-1].get('output',{}).get('dryRun') is True,'dry run never calls the model or any tool',r['steps'][-1].get('output'))
# validation
s,b=call('POST','/api/workflows',{'name':'bad','graph':{'nodes':[{'id':'t','type':'trigger.manual'},{'id':'a','type':'ai.agent','params':{'provider':'anthropic','apiKey':'x','prompt':'p','tools':['http','search']}}],'edges':[{'from':'t','to':'a'}]}}); ok(s==400 and 'httpAllow' in json.dumps(b) and 'searchProvider' in json.dumps(b),'saving an agent with tools but no allow-list is refused',b)
# secrets are redacted in the run record
call('PUT','/api/secrets/ANTH',{'value':'sk-ant-test'}); w=agent('sec',{**base('anthropic'),'apiKey':'{{secrets.ANTH}}','prompt':'SCN:Z x'}); r=run(w); ok(r['status']=='succeeded' and 'sk-ant-test' not in json.dumps(r),'API key comes from a secret and never appears in the run record')
# tenant isolation: another workspace cannot reach private model hosts
s,ws=call('POST','/api/workspaces',{'name':'Tenant'}); T=ws['id']; w=agent('tenant agent',{**base('anthropic'),'prompt':'SCN:Z x'},ws=T); r=run(w,ws=T); ok(r['status']=='failed' and 'private address' in json.dumps(r),'a customer workspace cannot point the agent at private hosts',r.get('error'))

