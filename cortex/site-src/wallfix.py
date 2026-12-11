
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
import sys
import json
FIX = {
 'de': {'Sunrise mesh':'Morgennetz','Orchid mesh':'Netz Orchidee','Sunset waves':'Abendwellen','Victory rays':'Siegeslicht'},
 'nl': {'Sunset waves':'Avondgolven','Match night pitch':'Nachtveld'},
 'ru': {'Low poly blue':'Лоу-поли синий','Low poly rose':'Лоу-поли розовый','Low poly violet':'Лоу-поли лиловый',
        'Hex grid':'Гекс-сетка','Hex gold':'Гекс золото','Diagonal stripes':'Диагональ'},
 'pl': {'Low poly rose':'Róża low-poly','Hex gold':'Złoto heks'},
 'cs': {'Hex grid':'Hex mřížka','Hex gold':'Hex zlato'},
 'bg': {'Hex grid':'Хекс мрежа'},
 'be': {'Hex grid':'Хекс сетка','Hex gold':'Хекс золата','Diagonal stripes':'Дыяганаль'},
 'uk': {'Hex grid':'Гекс-сітка'},
 'tr': {'Mountains dusk':'Akşam dağları'},
 'sv': {'Sunset waves':'Kvällsvågor'},
 'fi': {'Sunrise mesh':'Aamun verkko','Orchid mesh':'Orkidea','Sunset waves':'Illan aallot'},
 'et': {'Sunset waves':'Õhtulained'},
 'is': {'Sunset waves':'Kvöldsöldur','Match night pitch':'Næturvöllur'},
 'af': {'Sunset waves':'Aandgolwe','Victory rays':'Oorwinning strale'},
 'el': {'Lagoon mesh':'Πλέγμα λιμνών','Low poly rose':'Χαμηλό πολυ ροζ','Sunset waves':'Κύματα δύσης'},
 'ga': {'Hex grid':'Greille heicse'},
 'ka': {'Low poly violet':'დაბალი პოლი იისფერი','Diagonal stripes':'დიაგონალ ზოლები'},
 'kk': {'Diagonal stripes':'Диагональ жолақтар'},
 'ky': {'Diagonal stripes':'Диагонал тилкелер'},
 'mk': {'Low poly violet':'Ниско поли виолетово','Hex grid':'Хекс мрежа'},
 'ml': {'Sunset waves':'അസ്തമയ തിരമാലകൾ','Victory rays':'വിജയ രശ്മികൾ'},
 'haw': {'City night':'Pō kaona','City neon':'Kaona neon'},
 'mg': {'Mountains dusk':'Havoana takariva','Mountains ice':'Havoana ranomandry'},
 'mi': {'Match night pitch':'Pō tākaro'},
 'ny': {'Victory rays':'Kuwala chigonjetso','Diagonal stripes':'Mizere ya diagonal'},
 'hy': {'Low poly violet':'Պոլի մանուշակ','Victory rays':'Հաղթանակի ճառագայթ','Blue rays':'Կապույտ ճառագայթ',
        'Nebula':'Նեբուլա','Deep nebula':'Խորը նեբուլա'},
}
total = 0
for l, M in FIX.items():
    p = '/tmp/merge/public/i18n/%s.json' % l
    d = json.load(open(p))
    n = 0; miss = []
    for k, v in M.items():
        if k in d:
            d[k] = v; n += 1
        else:
            miss.append(k)
    open(p, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
    total += n
    print('%-4s changed %d%s' % (l, n, ('  MISSING ' + str(miss)) if miss else ''))
print('total labels changed:', total)
