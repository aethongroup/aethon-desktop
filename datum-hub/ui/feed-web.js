// The catalogue's data, for any build that is not the Electron one: the web app and the phone app
// both read the same registry and the same releases, work the builds out with the same feed-core,
// and keep the last good answer for when the network is not there.
(function (root) {
  var REGISTRY_URL = 'https://raw.githubusercontent.com/aethongroup/aethon-desktop/main/datum-hub/fleet.json';
  var API = 'https://api.github.com/repos';
  var MAX_PAGES = 6;
  var MEM_TTL = 60 * 1000;
  var KEY_CACHE = 'hub.feed.v1';
  var KEY_HTTP = 'hub.http.v1';
  var KEY_INSTALLED = 'hub.installed.v1';
  var mem = null;

  function readJSON(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* full or blocked */ }
  }

  // Conditional requests: a 304 costs nothing against GitHub's hourly limit, so the hub can refresh
  // on every open without spending the quota.
  function getJson(url) {
    var http = readJSON(KEY_HTTP, {});
    var hit = http[url];
    var headers = { Accept: 'application/vnd.github+json' };
    if (hit && hit.etag) headers['If-None-Match'] = hit.etag;
    return fetch(url, { headers: headers }).then(function (res) {
      if (res.status === 304 && hit) return hit.body;
      if ((res.status === 403 || res.status === 429) && hit) return hit.body;
      if (!res.ok) throw new Error('HTTP ' + res.status + ' from ' + url);
      return res.json().then(function (body) {
        http[url] = { etag: res.headers.get('etag'), body: body };
        writeJSON(KEY_HTTP, http);
        return body;
      });
    });
  }

  function loadFeed(force) {
    if (!force && mem && Date.now() - mem.at < MEM_TTL) return Promise.resolve({ ok: true, data: mem.data });
    return getJson(REGISTRY_URL).then(function (reg) {
      if (!reg || !reg.products || !reg.products.length) throw new Error('the registry could not be read');
      var errors = [];
      var byRepo = {};
      return (reg.sources || []).reduce(function (chain, repo) {
        return chain.then(function () {
          var list = [];
          function page(n) {
            if (n > MAX_PAGES) return Promise.resolve();
            return getJson(API + '/' + repo + '/releases?per_page=100&page=' + n).then(function (data) {
              if (!Array.isArray(data) || !data.length) return;
              data.forEach(function (r) { r.repo = repo; list.push(r); });
              if (data.length < 100) return;
              return page(n + 1);
            }).catch(function (e) { errors.push({ source: repo, message: String(e.message || e) }); });
          }
          return page(1).then(function () { byRepo[repo] = list; });
        });
      }, Promise.resolve()).then(function () {
        var computed = root.FeedCore.computeProducts(reg, byRepo);
        var split = root.FeedCore.splitUnplaced(reg, computed.all, computed.placed);
        var data = {
          products: computed.products, unplaced: split.unplaced, excluded: split.excluded,
          errors: errors, registryFrom: 'remote', fetchedAt: new Date().toISOString(),
          hub: { version: null, newest: null, tag: null }
        };
        mem = { at: Date.now(), data: data };
        writeJSON(KEY_CACHE, data);
        return { ok: true, data: data };
      });
    }).catch(function (e) {
      var cached = readJSON(KEY_CACHE, null);
      if (cached) return { ok: true, data: cached, stale: true };
      return { ok: false, error: String(e.message || e) };
    });
  }

  root.HubFeed = {
    loadFeed: loadFeed,
    installed: function () { return readJSON(KEY_INSTALLED, {}); },
    remember: function (id, rec) {
      var map = readJSON(KEY_INSTALLED, {});
      map[id] = rec;
      writeJSON(KEY_INSTALLED, map);
    },
    lastFeed: function () { return mem && mem.data; }
  };
})(window);
