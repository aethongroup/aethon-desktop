import http.server, json, urllib.parse, threading
LOG={'hooks':[], 'last':{}}
def marker(msgs):
    for m in msgs:
        if m.get('role')=='user':
            c=m['content']; c=c if isinstance(c,str) else ''.join(b.get('text','') for b in c if b.get('type')=='text')
            if 'SCN:' in c: return c.split('SCN:')[1][0], c
    return 'A',''
def plan(scn, rounds):
    A=lambda n,a:{'name':n,'args':a}
    if scn=='A': return [A('db_insert',{'collection':'leads','data':{'name':'Ali','note':'hot'}}),A('web_search',{'query':'sentrix automation','count':2})] if rounds==0 else None
    if scn=='S': return [A('web_search',{'query':'sentrix automation','count':2})] if rounds==0 else None
    if scn=='B': return [A('run_workflow',{'workflow':'Send invoice','payload':{'n':7}})] if rounds==0 else None
    if scn=='C': return [A('http_request',{'method':'GET','url':'http://127.0.0.1:4700/data'}),A('http_request',{'method':'GET','url':'http://evil.example/x'})] if rounds==0 else None
    if scn=='D': return [A('db_find',{'collection':'leads'})]
    if scn=='E': return [A('http_request',{'method':'POST','url':'http://127.0.0.1:4700/hook','body':{'amount':99}})] if rounds==0 else None
    if scn=='F': return [A('db_insert',{'collection':'steps','data':{'s':1}}),A('run_workflow',{'workflow':'Send invoice','payload':{'n':8}}),A('db_insert',{'collection':'steps','data':{'s':3}})] if rounds==0 else None
    if scn=='G': return [A('db_delete',{'collection':'leads','id':'nope'})] if rounds==0 else None
    return None

VALID={'name':'Order to Slack','description':'Posts new orders to Slack.','graph':{'nodes':[{'id':'hook','type':'trigger.webhook','params':{'path':'/order'}},{'id':'fmt','type':'logic.set','params':{'values':{'msg':'New order {{trigger.body.id}}'}}},{'id':'slack','type':'slack.webhook','params':{'url':'{{secrets.SLACK_URL}}','text':'{{nodes.fmt.output.msg}}'}}],'edges':[{'from':'hook','to':'fmt'},{'from':'fmt','to':'slack'}]}}
def gen_reply(msgs):
    scn,_=marker_gen(msgs); n=len([m for m in msgs if m['role']=='assistant']); last=msgs[-1]['content'] if isinstance(msgs[-1]['content'],str) else ''
    bad=json.loads(json.dumps(VALID)); bad['graph']['nodes'][2]['type']='slack.post'
    keyed=json.loads(json.dumps(VALID)); keyed['graph']['nodes'][2]['params']['url']='xoxb-1234567890-abcdefghij'
    if scn=='ok': return json.dumps(VALID)
    if scn=='fenced': return 'Here you go!\n```json\n'+json.dumps(VALID)+'\n```\nEnjoy.'
    if scn=='key': return json.dumps(keyed)
    if scn=='retry': return json.dumps(bad) if n==0 else (json.dumps(VALID) if 'problems' in last else 'no feedback seen')
    if scn=='notjson': return 'Sure, I can help with that!' if n==0 else json.dumps(VALID)
    return json.dumps(bad)
def marker_gen(msgs):
    for m in msgs:
        if m.get('role')=='user' and isinstance(m['content'],str) and 'GEN:' in m['content']: return m['content'].split('GEN:')[1].split()[0],m['content']
    return 'ok',''

class H(http.server.BaseHTTPRequestHandler):
    def log_message(s,*a): pass
    def out(s,code,obj): b=json.dumps(obj).encode(); s.send_response(code); s.send_header('content-type','application/json'); s.send_header('content-length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def body(s): n=int(s.headers.get('content-length',0)); return json.loads(s.rfile.read(n) or b'{}') if n else {}
    def do_GET(s):
        u=urllib.parse.urlparse(s.path); q={k:v[0] for k,v in urllib.parse.parse_qs(u.query).items()}
        if u.path=='/invoices.json': return s.out(200,[{'status':'overdue','email':'a@b.com','number':'INV-1','name':'Ann','amount':50},{'status':'paid','email':'c@d.com','number':'INV-2','name':'Cy','amount':20},{'status':'overdue','email':'e@f.com','number':'INV-3','name':'Eli','amount':70}])
        if u.path=='/rss.xml':
            x=b'<?xml version="1.0"?><rss version="2.0"><channel><title>t</title><item><title>One</title><link>https://x/1</link></item><item><title>Two</title><link>https://x/2</link></item></channel></rss>'; s.send_response(200); s.send_header('content-type','application/rss+xml'); s.send_header('content-length',str(len(x))); s.end_headers(); s.wfile.write(x); return
        if u.path=='/data': return s.out(200,{'hello':'world'})
        if u.path=='/_hooks': return s.out(200,LOG['hooks'])
        if u.path=='/_last': return s.out(200,LOG['last'])
        if u.path=='/res/v1/web/search':
            if s.headers.get('x-subscription-token')!='brave-key': return s.out(401,{})
            return s.out(200,{'web':{'results':[{'title':'Brave hit %s'%q.get('q'),'url':'https://b.example/1','description':'brave snippet'}]*int(q.get('count',1))}})
        if u.path=='/search.json':
            if q.get('api_key')!='serp-key': return s.out(401,{})
            return s.out(200,{'organic_results':[{'title':'Serp hit','link':'https://s.example/1','snippet':'serp snippet'}]})
        s.out(404,{})
    def do_POST(s):
        b=s.body()
        if s.path=='/hook': LOG['hooks'].append(b); return s.out(200,{'received':True})
        if s.path=='/search':
            if s.headers.get('authorization')!='Bearer tav-key': return s.out(401,{})
            return s.out(200,{'results':[{'title':'Tavily hit','url':'https://t.example/1','content':'tavily content'}]})
        anth = s.path=='/v1/messages'
        if not (anth or s.path=='/v1/chat/completions'): return s.out(404,{})
        LOG['last']={'path':s.path,'headers':dict(s.headers),'body':b}
        if anth and s.headers.get('x-api-key')!='sk-ant-test': return s.out(401,{'error':{'message':'bad key'}})
        msgs=b['messages']
        system=b.get('system') if anth else (msgs[0]['content'] if msgs and msgs[0]['role']=='system' else '')
        if 'You design Sentrix workflows' in (system or ''):
            txt=gen_reply([m for m in msgs if m['role']!='system'])
            if anth: return s.out(200,{'content':[{'type':'text','text':txt}],'stop_reason':'end_turn','usage':{'input_tokens':100,'output_tokens':50}})
            return s.out(200,{'choices':[{'message':{'role':'assistant','content':txt}}],'usage':{'prompt_tokens':100,'completion_tokens':50}})
        scn,_=marker(msgs); names=[t['name'] if anth else t['function']['name'] for t in b.get('tools',[])]
        asst=[m for m in msgs if m['role']=='assistant']; rounds=len(asst)
        # protocol check: every tool call of the previous assistant message needs a result
        if asst:
            last=asst[-1]; after=msgs[msgs.index(last)+1:]
            if anth:
                ids=[x['id'] for x in last['content'] if x.get('type')=='tool_use']; got=[x['tool_use_id'] for m in after for x in (m['content'] if isinstance(m['content'],list) else []) if x.get('type')=='tool_result']
            else:
                ids=[c['id'] for c in last.get('tool_calls',[])]; got=[m['tool_call_id'] for m in after if m['role']=='tool']
            if sorted(ids)!=sorted(got): return s.out(400,{'error':{'message':'missing tool results: %s vs %s'%(ids,got)}})
        calls=plan(scn,rounds)
        if calls:
            for c in calls:
                if c['name'] not in names: return s.out(400,{'error':{'message':'tool %s not offered (offered %s)'%(c['name'],names)}})
            if anth: return s.out(200,{'content':[{'type':'text','text':'working'}]+[{'type':'tool_use','id':'tu_%d_%d'%(rounds,i),'name':c['name'],'input':c['args']} for i,c in enumerate(calls)],'stop_reason':'tool_use','usage':{'input_tokens':10,'output_tokens':5}})
            return s.out(200,{'choices':[{'message':{'role':'assistant','content':None,'tool_calls':[{'id':'call_%d_%d'%(rounds,i),'type':'function','function':{'name':c['name'],'arguments':json.dumps(c['args'])}} for i,c in enumerate(calls)]}}],'usage':{'prompt_tokens':10,'completion_tokens':5}})
        # final answer: echo what the tools returned
        res=[]
        for m in msgs[len(msgs)-1:]:
            if anth: res=[x['content'] for x in m['content'] if isinstance(m['content'],list) and x.get('type')=='tool_result']
        if not anth: res=[m['content'] for m in msgs if m['role']=='tool'][-6:]
        txt='%s-done: %s'%(scn,' || '.join(res))[:1500]
        if anth: return s.out(200,{'content':[{'type':'text','text':txt}],'stop_reason':'end_turn','usage':{'input_tokens':10,'output_tokens':5}})
        return s.out(200,{'choices':[{'message':{'role':'assistant','content':txt}}],'usage':{'prompt_tokens':10,'completion_tokens':5}})
http.server.ThreadingHTTPServer(('127.0.0.1',4700),H).serve_forever()
