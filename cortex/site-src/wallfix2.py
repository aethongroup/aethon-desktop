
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
 'az': {'Mountains dusk':'Dağlar toran'},
 'be': {'Victory rays':'Перамога промні'},
 'de': {'Lagoon mesh':'Netz Lagune','Sunset waves':'Abendwogen'},
 'el': {'Arena (red and white)':'Αρένα (κόκκινο άσπρο)'},
 'et': {'Sunrise mesh':'Hommikuvõrk','Hex grid':'Kuuskant võrk','Diagonal stripes':'Diagonaal triibud'},
 'fi': {'Mint mesh':'Minttu','Diagonal stripes':'Diagonaali raidat'},
 'ga': {'Match night pitch':'Cluiche oíche'},
 'hr': {'Hex grid':'Hex mreža'},
 'hy': {'Sunset waves':'Մայրամուտ ալիք','Match night pitch':'Խաղ գիշերով','Victory rays':'Հաղթանակ ճառագայթ'},
 'id': {'Victory rays':'Sinar juara'},
 'jw': {'Victory rays':'Sinar juara'},
 'kk': {'Low poly rose':'Раушан поли','Sunset waves':'Күн батуы толқын'},
 'ky': {'Nebula':'Небула','Deep nebula':'Терең небула'},
 'lt': {'Hex gold':'Hex auksas'},
 'mg': {'Sunrise mesh':'Maraina harato'},
 'mk': {'Diagonal stripes':'Коси ленти'},
 'ml': {'Deep nebula':'ആഴ നെബുല','Diagonal stripes':'ഡയഗണൽ വരകൾ'},
 'ms': {'Mountains dusk':'Gunung senja','Victory rays':'Sinar juara'},
 'nl': {'Sunset waves':'Golven in de avond'},
 'pl': {'Hex grid':'Hex siatka'},
 'sr': {'Diagonal stripes':'Косе пруге'},
 'su': {'Match night pitch':'Lapang wengi'},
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
