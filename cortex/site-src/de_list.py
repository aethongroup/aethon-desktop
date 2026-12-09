import json,re
d=json.load(open('public/i18n/de.json'))
pat=re.compile(r'\b(Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihres|Ihnen)\b')
rows=[(k,v) for k,v in d.items() if pat.search(v)]
print(len(rows))
for k,v in rows: print('KEY:',k,'\nVAL:',v,'\n')
