import json,os
H=os.path.dirname(os.path.abspath(__file__))
U=json.load(open(os.path.join(H,'res_U.json'))); G=json.load(open(os.path.join(H,'res_G.json')))
print('payloads that executed JS  - without guard: %d %s'%(len(U['fired']),sorted(U['fired'])))
print('payloads that executed JS  - with guard   : %d %s'%(len(G['fired']),sorted(G['fired'])))
ub,gb=U['benign'],G['benign']
same=[a==b for a,b in zip(ub['benign'],gb['benign'])]
print('benign markup identical with/without guard: %d/%d'%(sum(same),len(same)))
print('contexts that differ (expected: only svgOnclick):',{k:(ub['contexts'][k],gb['contexts'][k]) for k in ub['contexts'] if ub['contexts'][k]!=gb['contexts'][k]})
