# A planted file: a Python fetcher. urllib names itself as Python-urllib, so the lint exempts it on purpose.
import urllib.request
urllib.request.urlopen('https://aethon-dl.aethongroup.workers.dev/version/cortex/mac').read()
