# Shorten wallpaper captions that cannot fit one line in a 320 thumbnail (71px at 11px).
# Rule from the parent: shorten the string, never the font, never hyphenate, no trailing dot.
# A cp1252 stdout raises UnicodeEncodeError on the Arabic paths and names these tools print, after the
# work is done and before the record is written. Importing the shared guard keeps the run alive and the
# log readable; tools/ci/lint-utf8-stdout.py fails a new tool that prints non-ASCII text without it.
import sys as _sys
for _stream in (_sys.stdout, _sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='backslashreplace')
    except Exception:
        pass
FIX = {
 'ja': {
   'Sunrise mesh': '夜明け',
   'Lagoon mesh': 'ラグーン',
   'Ember mesh': '残り火',
   'Mint mesh': 'ミント',
   'Low poly rose': 'ローポリバラ',
   'Hex grid': '六角グリッド',
   'Match night pitch': 'ナイトピッチ',
   'Arena (red and white)': '赤白アリーナ',
   'Synthwave': 'シンセ',
   'Diagonal stripes': '斜めストライプ',
 },
 'km': {
   'Night mesh': 'សំណាញ់យប់',
   'Low poly blue': 'ប៉ូលីខៀវ',
   'Low poly rose': 'ប៉ូលីកុលាប',
 },
 'lo': {
   'Orchid mesh': 'ຕາຫນ່າງຫວາຍ',
   'Night mesh': 'ຕາຫນ່າງຄືນ',
   'Match night pitch': 'ສະໜາມກາງຄືນ',
 },
 'my': {
   'Low poly rose': 'ပိုလီနှင်းဆီ',
   'Low poly violet': 'ပိုလီခရမ်း',
   'Sunset waves': 'နေဝင်လှိုင်း',
   'Mountains ice': 'ရေခဲတောင်',
   'Victory rays': 'အောင်ပွဲရောင်',
   'Blue rays': 'အပြာရောင်',
   'Deep nebula': 'နက်ဗလာအနက်',
   'Diagonal stripes': 'ထောင့်ဖြတ်အစင်း',
 },
 'th': {
   'Sunrise mesh': 'ตาข่ายรุ่งอรุณ',
   'Low poly rose': 'โพลีกุหลาบ',
   'Hex grid': 'ตารางหกเหลี่ยม',
   'Sunset waves': 'คลื่นยามเย็น',
   'Match night pitch': 'สนามกลางคืน',
 },
 'zh-CN': {'Arena (red and white)': '红白竞技场'},
 'zh-TW': {'Arena (red and white)': '紅白競技場'},
}
import sys
import json
n = 0
for l, m in FIX.items():
    p = 'public/i18n/%s.json' % l
    d = json.load(open(p))
    for k, v in m.items():
        if k not in d:
            print('MISSING', l, k); continue
        d[k] = v; n += 1
    open(p, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print('captions shortened:', n)
