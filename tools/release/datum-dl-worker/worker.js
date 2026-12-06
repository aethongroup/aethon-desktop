const REPO = 'aethongroup/aethon-desktop';
// Public host advertised in /version responses. Fixed on purpose: the worker is
// also called through a service binding from the old aethon-dl hostname, where
// request origin is not a real public URL.
const PUBLIC_ORIGIN = 'https://datum-dl.aethongroup.workers.dev';
const CACHE_KEY = 'https://datum-dl.edge-cache/v22/releases';
// Per-product release tag prefixes in the aethon-desktop repo.
const PRODUCTS = {
  forge:   { desk: 'forge-desktop-v',   mac: 'forge-mac-v',   android: 'forge-v',          web: 'forge-web-v' },
  eon:     { desk: 'eon-desktop-v',     mac: 'eon-mac-v',     android: 'eon-android-v',    web: 'eon-web-v' },
  lucid:   { desk: 'lucid-desktop-v',   mac: 'lucid-mac-v',   android: 'lucid-android-v',  web: 'lucid-web-v' },
  sentrix: { desk: 'sentrix-v',         mac: 'sentrix-v',            android: 'sentrix-android-v', web: 'sentrix-web-v' },
  prism:   { desk: 'prism-v',           mac: 'prism-mac-v',   android: 'prism-android-v',  web: 'prism-web-v' },
  cortex:  { desk: 'cortex-desktop-v',  mac: null,            android: 'cortex-android-v', web: null },
};
const OS_ASSET = {
  windows: { test: (n) => /(Setup|x64).*\.exe$/i.test(n) },
  linux: { test: (n) => /\.AppImage$/i.test(n) },
  'linux-deb': { test: (n) => /\.deb$/i.test(n) },
  mac: { test: (n) => /arm64.*\.dmg$/i.test(n), fallback: (n) => /\.dmg$/i.test(n) && !/x64|intel/i.test(n) },
  'mac-intel': { test: (n) => /(x64|intel).*\.dmg$/i.test(n), fallback: (n) => /\.dmg$/i.test(n) && !/arm64/i.test(n) },
  android: { test: (n) => /\.apk$/i.test(n) },
  web: { test: (n) => /\.zip$/i.test(n) },
};

async function releases(env, refresh) {
  /* ?refresh=1 skips the read and repopulates below. Without it, a release published a minute ago is
     invisible for up to 600s, and a run that checks the route right after publishing is checking a
     cache and calling it the site. This is also what tools/release/verify-published.mjs warms with. */
  const hit = refresh ? null : await caches.default.match(CACHE_KEY);
  if (hit) return hit.json();
  /* One page of 60 is not the whole repo. Every payload tag we cut pushes an older product release
     out of the window, and when cortex's and forge's tags fell out their routes started answering
     "no published release" - a 404 that looked like the product was gone rather than the feed being
     short. Page until GitHub returns a short page, with a cap so a runaway feed cannot hang a request. */
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'datum-dl-latest', ...(env && env.GH_TOKEN ? { authorization: 'Bearer ' + env.GH_TOKEN } : {}) };
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=100&page=' + page, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error('release feed answered ' + res.status);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) break;
  }
  // The GitHub feed is not reliably ordered by date, so sort newest-first ourselves.
  const list = all
    .filter((r) => !r.draft && !r.prerelease)
    .map((r) => ({ tag: r.tag_name, url: r.html_url, assets: r.assets.map((a) => a.name), at: Date.parse(r.published_at || r.created_at) || 0 }))
    .sort((a, b) => b.at - a.at);
  await caches.default.put(CACHE_KEY, new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } }));
  return list;
}

function latestResponse(product, os, env, refresh) {
  return releases(env, refresh).then((list) => {
    const p = PRODUCTS[product];
    const want = OS_ASSET[os];
    if (!p || !want) return null;
    const prefix = os === 'android' ? p.android : (os === 'mac' || os === 'mac-intel' ? p.mac : p.desk);
    if (!prefix) return null;
    const fits = (r) => r.tag.startsWith(prefix) && (r.assets.some((n) => want.test(n)) || (want.fallback && r.assets.some(want.fallback)));
    const rel = list.find(fits) || list.find((r) => r.tag.startsWith(prefix));
    if (!rel) return null;
    const asset = rel.assets.find((n) => want.test(n)) || (want.fallback ? rel.assets.find((n) => want.fallback(n)) : null);
    /* No asset for this os in the release that owns the prefix: say so. Redirecting to the release
       page answered 302 for a download that does not exist, which reads as success to every client
       that follows redirects. Same shape as /version's no_asset so both endpoints agree. */
    if (!asset) return jsonOut({ error: 'not_available', product, os, tag: rel.tag }, 404);
    const loc = '/gh/' + REPO + '/' + encodeURIComponent(rel.tag) + '/' + asset.split('/').map(encodeURIComponent).join('/');
    return new Response(null, { status: 302, headers: { location: loc, 'cache-control': 'public, max-age=300' } });
  }).catch(() => null);
}

function prefixFor(p, os) {
  if (os === 'android') return p.android;
  if (os === 'mac' || os === 'mac-intel') return p.mac;
  if (os === 'web') return p.web;
  return p.desk;
}

// /version/<product>/<os> -> what the newest published build is, for in-app update checks.
function versionResponse(product, os, env, origin, refresh) {
  return releases(env, refresh).then((list) => {
    const p = PRODUCTS[product];
    const want = OS_ASSET[os];
    if (!p || !want) return jsonOut({ error: 'unknown_product_or_os', product, os }, 404);
    const prefix = prefixFor(p, os);
    if (!prefix) return jsonOut({ error: 'not_available', product, os }, 404);
    const fits = (r) => r.tag.startsWith(prefix) && (r.assets.some((n) => want.test(n)) || (want.fallback && r.assets.some(want.fallback)));
    const rel = list.find(fits) || list.find((r) => r.tag.startsWith(prefix));
    if (!rel) return jsonOut({ error: 'no_release', product, os }, 404);
    const asset = rel.assets.find((n) => want.test(n)) || (want.fallback ? rel.assets.find((n) => want.fallback(n)) : null);
    if (!asset) return jsonOut({ error: 'no_asset', product, os, tag: rel.tag }, 404);
    const sha = rel.assets.find((n) => n.toLowerCase() === (asset + '.sha256').toLowerCase())
      || rel.assets.find((n) => /\.sha256$/i.test(n) && asset && n.toLowerCase().startsWith(asset.toLowerCase().replace(/\.[^.]+$/, '')))
      || rel.assets.find((n) => /\.sha256$/i.test(n)) || null;
    const fileUrl = origin + '/gh/' + REPO + '/' + encodeURIComponent(rel.tag) + '/' + asset.split('/').map(encodeURIComponent).join('/');
    const shaUrl = sha ? origin + '/gh/' + REPO + '/' + encodeURIComponent(rel.tag) + '/' + sha.split('/').map(encodeURIComponent).join('/') : null;
    return jsonOut({
      product,
      os,
      version: rel.tag.slice(prefix.length),
      tag: rel.tag,
      file: asset,
      url: fileUrl,
      sha256: shaUrl,
      assets: rel.assets,
    }, 200);
  }).catch((e) => jsonOut({ error: 'feed', message: String(e && e.message) }, 502));
}

function jsonOut(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=300',
      'access-control-allow-origin': '*',
    },
  });
}

/* A refresh answer must not be stored by the edge on its way out either, or the next plain read is
   answered from the refresh's own cache entry. */
function noStore(r) {
  const h = new Headers(r.headers);
  h.set('cache-control', 'no-store');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const refresh = url.searchParams.get('refresh') === '1';
    const vm = url.pathname.match(/^\/version\/([a-z0-9-]+)\/?([a-z-]+)?$/);
    if (vm) {
      const r = await versionResponse(vm[1].toLowerCase(), (vm[2] || '').toLowerCase(), env, PUBLIC_ORIGIN, refresh);
      return refresh ? noStore(r) : r;
    }
    const lm = url.pathname.match(/^\/latest\/([a-z0-9-]+)\/?([a-z-]+)?$/);
    if (lm) {
      const product = lm[1].toLowerCase();
      let os = (lm[2] || '').toLowerCase();
      if (!os) {
        const ua = request.headers.get('user-agent') || '';
        os = /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) ? 'ios' : /windows/i.test(ua) ? 'windows' : /macintosh|mac os/i.test(ua) ? 'mac' : /linux|cros/i.test(ua) ? 'linux' : '';
      }
      if (os === 'ios' || !os) {
        return new Response(product + ': no iOS app. Products: ' + Object.keys(PRODUCTS).join(', ') + '. OS: windows, mac, mac-intel, linux, linux-deb, android.', { status: 200, headers: { 'content-type': 'text/plain' } });
      }
      const r = await latestResponse(product, os, env, refresh);
      if (r) return refresh ? noStore(r) : r;
      try { const dbg = await releases(env, refresh).then(l=>l.length+' releases, first tags: '+l.slice(0,6).map(r=>r.tag).join(', ')); return new Response('no published ' + product + ' release for ' + os + ' | ' + dbg, { status: 404 }); } catch(e2) { return new Response('no published ' + product + ' release for ' + os + ' | feed error: ' + e2.message, { status: 404 }); }
    }
    const m = url.pathname.match(/^\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/([^/]+)\/(.+)$/);
    if (!m) {
      return new Response('DATUM downloads. Path: /gh/<owner>/<repo>/<tag>/<file>, /latest/<product>/<os> or /version/<product>/<os>. Add ?refresh=1 to bypass the 600s release cache.', { status: 404 });
    }
    const [, owner, repo, tag, asset] = m;
    const upstream = 'https://github.com/' + owner + '/' + repo + '/releases/download/' + encodeURIComponent(tag) + '/' + asset.split('/').map(encodeURIComponent).join('/');
    const headers = new Headers();
    for (const h of ['range', 'if-range', 'if-modified-since', 'if-none-match', 'user-agent', 'accept']) {
      const v = request.headers.get(h);
      if (v) headers.set(h, v);
    }
    const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
    let resp;
    try {
      resp = await fetch(upstream, { method, headers, redirect: 'follow' });
    } catch (e) {
      return new Response('Upstream fetch failed', { status: 502 });
    }
    const out = new Headers();
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
      const v = resp.headers.get(h);
      if (v) out.set(h, v);
    }
    if (!out.get('accept-ranges')) out.set('accept-ranges', 'bytes');
    out.set('cache-control', 'no-store');
    const fname = asset.split('/').pop();
    out.set('content-disposition', resp.headers.get('content-disposition') || ('attachment; filename="' + fname + '"'));
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: out });
  }
}
