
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
REPL = {
 'ja': [('Web ビルド', 'ウェブビルド'),
        ('Web OS', 'ウェブOS'),
        ('Web ページ', 'ウェブページ'),
        ('To Do リスト', 'やることリスト'),
        ('Identity サーバー マイルストーンに付属しています。', 'ID サーバーのマイルストーンで提供されます。'),
        ('And\u200b\u200broid', 'Android')],
 'ko': [('Quick Builder: 템플릿을', '빠른 빌더: 템플릿을'),
        ('Single Sign-On', '싱글 사인온')],
 'zh-CN': [('共享cortex://目录live；计划外部集成和开发人员接口。', '共享的 cortex:// 目录已经上线；外部集成和开发者接口在计划中。'),
           ('Deck：一手牌', '牌组：一手牌'),
           ('CORTEX 作为启动器 shell 运行。', 'CORTEX 作为启动器外壳运行。'),
           ('从 Cloud 应用程序登录', '从云端应用登录'),
           ('And\u200b\u200broid', 'Android'),
           ('Web 操作系统', '网页操作系统'),
           ('Web 页面', '网页')],
 'zh-TW': [('共享cortex://目錄live；計劃外部整合和開發人員介面。', '共享的 cortex:// 目錄已經上線；外部整合和開發人員介面在計劃中。'),
           ('Deck：一手牌', '牌組：一手牌'),
           ('CORTEX 作為啟動器 shell 運作。', 'CORTEX 作為啟動器外殼運作。'),
           ('從 Cloud 應用程式登入', '從雲端應用程式登入'),
           ('Web 作業系統', '網頁作業系統'),
           ('Web 頁面', '網頁')],
}
for l, pairs in REPL.items():
    p = '/tmp/merge/public/i18n/%s.json' % l
    d = json.load(open(p)); n = 0
    for k, v in list(d.items()):
        if not isinstance(v, str):
            continue
        nv = v
        for a, b in pairs:
            nv = nv.replace(a, b)
        if nv != v:
            d[k] = nv; n += 1
    open(p, 'w').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('","', '",\n"'))
    print('%-6s strings changed %d' % (l, n))

# tokens that are legitimate in every locale, with the reason
s = open('/tmp/merge/latinreach.py').read()
s = s.replace("    'mfa_encryption_key': 'env var name',",
              """    'mfa_encryption_key': 'env var name',
    'example': 'part of the https://api.example.com placeholder',
    'v': 'part of the /v1/ API path quoted from the server contract',
    'network': "AETHON's Network directory, a feature name",
    'freemium': 'plan name used as a loanword in Korean',""")
open('/tmp/merge/latinreach.py', 'w').write(s)
print('allowlist extended with reasons')
