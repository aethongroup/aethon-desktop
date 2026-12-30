"""Name the door calls a Python script makes, without changing the script.

Python imports sitecustomize from the first PYTHONPATH entry at interpreter start, so a script run through
tools/release/i18n-run.sh gets this whether or not it knows the file exists. urllib is patched always; requests
only when it is importable, because importing it here would add a dependency to scripts that never had one.

The first version of this file passed a `headers` keyword to urlopen, which urlopen does not accept, so every
door call it touched raised TypeError instead of going out named. The fix is the shape urllib actually has: a
plain URL becomes a Request carrying the headers, and a Request gets the headers added to itself.
"""
import os

DOOR = ('datum-tr.aethongroup.workers.dev',)
UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)'
PRODUCT = os.environ.get('AETHON_PRODUCT')


def _is_door(url):
    """The same rule the Node half uses: the door's host, or a translate path. Kept identical on purpose, because
    two halves of one wrapper that disagree about what the door is would name different sets of calls."""
    try:
        u = str(url)
        return any(host in u for host in DOOR) or '/translate' in u
    except Exception:
        return False


def _missing(headers, product):
    """Only the headers that are not already there. A script that named itself keeps its own name."""
    have = {str(k).lower() for k in (headers or {})}
    add = {}
    if 'user-agent' not in have:
        add['User-Agent'] = UA
    if product and 'x-aethon-product' not in have:
        add['x-aethon-product'] = 'aethon-desktop/' + product.lower()
    return add


if PRODUCT:
    try:
        import urllib.request as _u

        _orig = _u.urlopen

        def urlopen(url, *args, **kwargs):
            try:
                target = url.full_url if hasattr(url, 'full_url') else url
                if _is_door(target):
                    if hasattr(url, 'headers'):
                        for key, value in _missing(url.headers, PRODUCT).items():
                            url.add_header(key, value)
                    else:
                        data = args[0] if args else kwargs.pop('data', None)
                        if args:
                            args = args[1:]
                        url = _u.Request(target, data=data, headers=_missing({}, PRODUCT))
            except Exception:
                pass
            return _orig(url, *args, **kwargs)

        _u.urlopen = urlopen
    except Exception:
        pass

    try:
        import requests  # only if the script already has it

        _req = requests.Session.request

        def request(self, method, url, **kw):
            if _is_door(url):
                headers = dict(kw.get('headers') or {})
                headers.update({k: v for k, v in _missing(headers, PRODUCT).items() if k.lower() not in
                                {h.lower() for h in headers}})
                kw['headers'] = headers
            return _req(self, method, url, **kw)

        requests.Session.request = request
    except Exception:
        pass
