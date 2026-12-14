var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.js
var REPO_DEFAULT = "aethongroup/aethon-desktop";
var CACHE_VERSION = "v34";
var DOC_ORIGIN = "https://datum-dl.pages.dev";
function documentRows(env, refresh) {
  var key = "https://dl.edge-cache/" + CACHE_VERSION + "/document/versions.json";
  return cachedJson(key, refresh, function() {
    return fetch(DOC_ORIGIN + "/versions.json", { headers: { "user-agent": "datum-dl-router" } }).then(function(r) {
      if (!r.ok)
        throw new Error("the download document answered " + r.status + " from " + DOC_ORIGIN);
      return r.json();
    });
  }).then(function(doc) {
    return { ok: true, doc };
  }).catch(function(e) {
    return { ok: false, error: String(e && e.message || e), origin: DOC_ORIGIN };
  });
}
__name(documentRows, "documentRows");
function newestTagFor(env, repo, prefixes, refresh) {
  var chain = Promise.resolve(null);
  prefixes.forEach(function(pre) {
    chain = chain.then(function(best) {
      return tagsFor(env, repo, pre, refresh).then(function(t) {
        if (!t || !t.ok || !t.tags || !t.tags.length)
          return best;
        var sorted = t.tags.slice().sort(function(a, b) {
          return cmpTagsDesc(a, b, pre);
        });
        var candidate = sorted[0];
        if (!candidate)
          return best;
        if (!best)
          return candidate;
        var bestPre = prefixes.filter(function(x) {
          return familyMatch(best, x);
        })[0] || pre;
        return newerAcross(candidate, pre, best, bestPre) ? candidate : best;
      }).catch(function() {
        return best;
      });
    });
  });
  return chain;
}
__name(newestTagFor, "newestTagFor");
function documentIsBehind(newest, rowTag, prefixes) {
  if (!newest || !rowTag || newest === rowTag)
    return false;
  var newPre = prefixes.filter(function(x) {
    return familyMatch(newest, x);
  })[0] || prefixes[0];
  var rowPre = prefixes.filter(function(x) {
    return familyMatch(rowTag, x);
  })[0] || newPre;
  return newerAcross(newest, newPre, rowTag, rowPre);
}
__name(documentIsBehind, "documentIsBehind");
function newerAcross(a, aPre, b, bPre) {
  var x = semverParts(a, aPre), y = semverParts(b, bPre);
  if (!x)
    return false;
  if (!y)
    return true;
  var n = Math.max(x.length, y.length);
  for (var i = 0; i < n; i++) {
    var p = x[i] || 0, q = y[i] || 0;
    if (p !== q)
      return p > q;
  }
  return false;
}
__name(newerAcross, "newerAcross");
function rawRowFromDocument(doc, key, os) {
  var p = doc && doc.products && doc.products[key];
  return p && p.platforms && p.platforms[os] || null;
}
__name(rawRowFromDocument, "rawRowFromDocument");
function unavailableFromDocument(doc, key, os) {
  var p = doc && doc.products && doc.products[key];
  if (!p)
    return null;
  if (p.unavailable && p.unavailable[os])
    return p.unavailable[os];
  var empty = !p.platforms || !Object.keys(p.platforms).length;
  if (p.no_builds && empty) {
    return { state: "withheld", status: "not_available", code: "no_builds", reason: p.no_builds.reason };
  }
  return null;
}
__name(unavailableFromDocument, "unavailableFromDocument");
function rowFromDocument(doc, key, os, repo) {
  var row = rawRowFromDocument(doc, key, os);
  if (!row || !row.tag || !row.file)
    return null;
  if (row.state && row.state !== "build")
    return null;
  var url = githubAssetUrl(repo, row.tag, row.file);
  if (!url)
    return null;
  return {
    product: key,
    os,
    version: row.version,
    tag: row.tag,
    file: row.file,
    url,
    size: row.size,
    sha256: row.sha256,
    published: row.published,
    source: "document"
  };
}
__name(rowFromDocument, "rowFromDocument");
function latestFromDocument(docRead, key, os, repo) {
  if (!docRead || !docRead.ok) {
    return {
      status: 503,
      body: {
        error: "document_unreadable",
        product: key,
        os,
        message: "The download document could not be read (" + (docRead && docRead.error || "no answer") + "), so /latest has no row to hand out. This route reads the row the generation wrote and makes no GitHub call of its own, so there is no older build to offer in its place."
      }
    };
  }
  var row = rowFromDocument(docRead.doc, key, os, repo);
  if (row)
    return { status: 200, row };
  var raw = rawRowFromDocument(docRead.doc, key, os);
  if (raw && raw.state && raw.state !== "build") {
    return {
      status: 404,
      body: {
        error: "row_withheld",
        product: key,
        os,
        state: raw.state,
        message: "The download document states " + key + "/" + os + " as '" + raw.state + "', not a build, so /latest has no file to hand out. The generation withheld the row on purpose and an older build is not offered in its place."
      }
    };
  }
  var un = unavailableFromDocument(docRead.doc, key, os);
  if (un) {
    return {
      status: 404,
      body: {
        error: un.status || "not_available",
        product: key,
        os,
        state: un.state,
        code: un.code,
        kind: un.kind,
        message: un.reason || "The download document records " + key + "/" + os + " as not offered."
      }
    };
  }
  return {
    status: 404,
    body: {
      error: "no_document_row",
      product: key,
      os,
      message: "The download document carries no build row for " + key + "/" + os + ", so /latest has no file to hand out. The row is written by the next generation; this route does not go looking at GitHub at request time and does not offer an older build in its place."
    }
  };
}
__name(latestFromDocument, "latestFromDocument");
var PRODUCTS = {
  forge: { desk: ["forge-desktop-v"], mac: ["forge-mac-v"], android: ["forge-android-v", "forge-v"], web: ["forge-web-v"] },
  // EON's desktop tag carries the macOS image as well as the Linux and Windows ones, and no eon-mac-v
  // family was ever published, so without it the mac route answers "no build published" while a dmg sits
  // on the release.
  eon: { desk: ["eon-desktop-v"], mac: ["eon-mac-v", "eon-desktop-v"], android: ["eon-android-v"], web: ["eon-web-v"] },
  lucid: { desk: ["lucid-desktop-v"], mac: ["lucid-mac-v"], android: ["lucid-android-v"], web: ["lucid-web-v"] },
  // Sentrix is IDENT now, and its Android tags are ident-android-v*. The sentrix-android-v* family
  // stays in the list so an install from before the rename is never orphaned; the newest of the two
  // families wins, so the route follows the rename without a second product.
  // The store build lives under ident-android-store-v* and is deliberately NOT listed: its in-app
  // updater is compiled off (AppGallery review guidelines 3.9), so offering it to an install as an
  // update would hand out a download that can never install.
  ident: { desk: ["ident-v", "sentrix-v"], mac: ["ident-mac-v", "sentrix-mac-v", "ident-v", "sentrix-v"], android: ["ident-android-v", "sentrix-android-v"], web: ["ident-web-v", "sentrix-web-v"] },
  prism: { desk: ["prism-v", "prism-desktop-v"], mac: ["prism-mac-v"], android: ["prism-android-v"], web: ["prism-web-v"] },
  // CORTEX's dmg publishes onto the same cortex-desktop-v<version> tag as the Linux and Windows
  // packages, so the desk prefix answers the mac route too. It read null until the mac job could
  // publish at all, which meant a dmg on a release would still have answered "no build published".
  cortex: { desk: ["cortex-desktop-v", "omniverse-v"], mac: ["cortex-desktop-v", "omniverse-v"], android: ["cortex-android-v"], web: null },
  redline: { repo: "aethongroup/redline-downloads", desk: ["v"], mac: ["v"], android: ["v"], web: null },
  almahdy: { desk: null, mac: null, android: ["almahdy-android-v"], web: null },
  // STASH is Android only, and its 1.0.0 and 1.0.1 assets were deleted from their tags while 1.0.2
  // stayed. Two links in the user's chat point at the deleted ones, so the family gets a route and
  // the replacement we hand out is a route of ours rather than a raw github.com path.
  stash: { desk: null, mac: null, android: ["stash-android-v"], web: null },
  // Nur's Android route existed before its first release so that the moment nur-android-v1.0.0
  // published it answered instead of a 404. Its desktop package publishes as nur-desktop-v* from the
  // shared desktop workflow, which puts Linux, Windows and macOS assets on one tag, so the same
  // prefix answers both the desk and the mac route rather than a second family nobody has.
  nur: { desk: ["nur-desktop-v"], mac: ["nur-desktop-v"], android: ["nur-android-v"], web: null },
  // Al-Hayat is the classroom app at alhayat-789.pages.dev. Its desktop package publishes Linux,
  // Windows and macOS assets on one tag from the shared desktop workflow, so the same prefix
  // answers the desk and the mac route; its Android build publishes separately because the APK is
  // built by its own gradle project rather than by the desktop workflow.
  alhayat: { desk: ["alhayat-desktop-v"], mac: ["alhayat-desktop-v"], android: ["alhayat-android-v"], web: null },
  // ORION builds an Android system and an ISO. It does not build a Windows app: the Simulator is
  // a separate program that runs ORION's installer on Windows, and it used to be listed here as
  // ORION's desktop family, so /version/orion/windows answered "0.3.4" with a file named
  // ORION-Simulator and a client asking "is there a newer ORION" could install a different product.
  // ORION's desktop package publishes from the shared desktop workflow, which puts the Linux, Windows
  // and macOS assets on one tag, so the same prefix answers both families.
  orion: { desk: ["orion-desktop-v"], mac: ["orion-desktop-v"], android: ["orion-android-v"], web: null },
  // Reachable and unadvertised, like cortex-full: the Simulator keeps a route of its own under its
  // own name, so it is never offered as ORION.
  "orion-sim": { desk: ["orion-sim-v"], mac: null, android: null, web: null, hidden: true },
  // CORTEX full is a published Android build that is not the default. It gets a route so the
  // file is reachable and its tag validates, and it is hidden so it never becomes a second
  // button on the download page: reachable and unadvertised.
  "cortex-full": { desk: null, mac: null, android: ["cortex-full-android-v"], web: null, hidden: true },
  // FERRY is the phone-to-phone transfer app, and it is not on the site: the owner's rule is that it
  // does not appear on the company site, so the route is hidden and reachable only by the app's own
  // update check. Two tag families because its first published release is ferry-v<content hash>
  // rather than ferry-android-v<semver>: FERRY versions are content hashes, not versions, and an
  // install in the wild asks with the family it was published under.
  // FERRY publishes an Android APK and a Linux AppImage on the same ferry-v<content hash> tag - read
  // from the tags themselves, not from a release list: ferry-v3ef9d64 and ferry-va456465 each carry
  // FERRY-<hash>-linux-x86_64.AppImage beside their APK. The desk route is therefore real, and the
  // table used to say it was not. Nothing else is published: no Windows, no .deb, no macOS, no web.
  ferry: { desk: ["ferry-v"], mac: null, android: ["ferry-android-v", "ferry-v"], web: null, hidden: true }
};
var ALIASES = { sentrix: "ident" };
function canonical(product) {
  var k = String(product || "").toLowerCase();
  return ALIASES[k] || k;
}
__name(canonical, "canonical");
function productNames() {
  return Object.keys(PRODUCTS).concat(Object.keys(ALIASES));
}
__name(productNames, "productNames");
var PLATFORMS = ["windows", "linux", "linux-deb", "mac", "mac-intel", "android", "web"];
var NO_BUILD_REASON = {
  "cortex:web": "CORTEX's web version is the live site itself, which the desktop package mirrors at build time. There is no separate web package to download, on purpose."
};
function noBuildMessage(product, os) {
  var why = NO_BUILD_REASON[product + ":" + os];
  return product + " has no " + os + " build." + (why ? " " + why : "");
}
__name(noBuildMessage, "noBuildMessage");
var RETIRED = {};
function retiredFor(product, os) {
  var r = RETIRED[product];
  return r && r[os] || null;
}
__name(retiredFor, "retiredFor");
function normOs(os) {
  var v = String(os || "").toLowerCase();
  if (v === "deb" || v === "debian" || v === "ubuntu")
    return "linux-deb";
  if (v === "appimage" || v === "tar" || v === "targz" || v === "tar.gz")
    return "linux";
  if (v === "apk")
    return "android";
  if (v === "exe" || v === "win" || v === "win64")
    return "windows";
  if (v === "macos" || v === "osx" || v === "darwin")
    return "mac";
  if (v === "mac-arm64" || v === "mac-arm" || v === "macos-arm64" || v === "darwin-arm64")
    return "mac";
  if (v === "mac-x64" || v === "mac-intel" || v === "macos-x64" || v === "darwin-x64")
    return "mac-intel";
  return v;
}
__name(normOs, "normOs");
function familyMatch(tag, prefix) {
  var t = String(tag || ""), p = String(prefix || "");
  if (!p || t.indexOf(p) !== 0)
    return false;
  var next = t.charAt(p.length);
  if (!next)
    return true;
  var rest = t.slice(p.length);
  if (/^[0-9a-f]{6,}(-s([0-9a-f]{6,}|none))?$/.test(rest))
    return true;
  if (/[0-9]/.test(next))
    return true;
  if ((next === "-" || next === ".") && /[0-9]/.test(t.charAt(p.length + 1)))
    return true;
  return false;
}
__name(familyMatch, "familyMatch");
function prefixesFor(p, os) {
  if (os === "android")
    return p.android;
  if (os === "mac" || os === "mac-intel") {
    return (p.mac || []).concat(p.desk || []);
  }
  if (os === "web")
    return p.web;
  return p.desk;
}
__name(prefixesFor, "prefixesFor");
function scoreAsset(name, os) {
  var n = String(name || "");
  if (/\.sha256$|\.sha256sum$|\.sig$|\.txt$|\.json$|\.yml$|\.blockmap$/i.test(n))
    return 0;
  if (os === "windows") {
    if (/\.exe$/i.test(n)) {
      if (/setup/i.test(n))
        return 3;
      if (/x64|x86_64|win/i.test(n))
        return 2;
      return 1;
    }
    if (/\.zip$/i.test(n) && /win|windows|x64/i.test(n))
      return 1;
    return 0;
  }
  if (os === "linux")
    return /\.AppImage$/i.test(n) ? 3 : 0;
  if (os === "linux-deb")
    return /\.deb$/i.test(n) ? 3 : 0;
  if (os === "android")
    return /\.apk$/i.test(n) ? 3 : 0;
  if (os === "web")
    return /\.zip$/i.test(n) ? 3 : 0;
  if (os === "mac" || os === "mac-intel") {
    if (/win|windows/i.test(n))
      return 0;
    var dmg = /\.dmg$/i.test(n), zip = /\.zip$/i.test(n);
    if (!dmg && !zip)
      return 0;
    var base = dmg ? 2 : 1;
    var arm = /arm64|aarch64/i.test(n), x64 = /x64|intel|amd64|x86_64/i.test(n);
    if (os === "mac")
      return arm ? base + 1 : x64 ? 0 : base;
    return x64 ? base + 1 : arm ? 0 : base;
  }
  return 0;
}
__name(scoreAsset, "scoreAsset");
function carriesVersion(name) {
  return /\d+\.\d+(\.\d+)*/.test(String(name || ""));
}
__name(carriesVersion, "carriesVersion");
function isFallbackName(name) {
  return /(^|[-_.])universal([-_.]|$)/i.test(String(name || ""));
}
__name(isFallbackName, "isFallbackName");
function bestAsset(assets, os) {
  var best = null, bestScore = 0, bestVersioned = false, bestFallback = false;
  for (var i = 0; i < assets.length; i++) {
    var s = scoreAsset(assets[i], os);
    if (!s)
      continue;
    var v = carriesVersion(assets[i]);
    var f = isFallbackName(assets[i]);
    if (s > bestScore || s === bestScore && bestFallback && !f || s === bestScore && f === bestFallback && v && !bestVersioned) {
      bestScore = s;
      best = assets[i];
      bestVersioned = v;
      bestFallback = f;
    }
  }
  return best;
}
__name(bestAsset, "bestAsset");
function repoFor(product) {
  var p = PRODUCTS[canonical(product)];
  return p && p.repo || REPO_DEFAULT;
}
__name(repoFor, "repoFor");
function boundAsset(repo, tag, asset) {
  if (!repo || !tag || !asset)
    return null;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(repo)))
    return null;
  if (/^[.]+$/.test(String(tag)) || String(tag).indexOf("/") > -1)
    return null;
  if (/^[.]+$/.test(String(asset)) || String(asset).indexOf("/") > -1)
    return null;
  return { repo: String(repo), tag: String(tag), asset: String(asset) };
}
__name(boundAsset, "boundAsset");
function githubAssetUrl(repo, tag, asset) {
  var b = boundAsset(repo, tag, asset);
  if (!b)
    return null;
  var enc = /* @__PURE__ */ __name(function(x) {
    return String(x).split("/").map(encodeURIComponent).join("/");
  }, "enc");
  return "https://github.com/" + b.repo + "/releases/download/" + encodeURIComponent(b.tag) + "/" + enc(b.asset);
}
__name(githubAssetUrl, "githubAssetUrl");
function routerUrl(origin, repo, tag, asset) {
  var b = boundAsset(repo, tag, asset);
  if (!b)
    return null;
  var enc = /* @__PURE__ */ __name(function(x) {
    return String(x).split("/").map(encodeURIComponent).join("/");
  }, "enc");
  return origin + "/gh/" + b.repo + "/" + encodeURIComponent(b.tag) + "/" + enc(b.asset);
}
__name(routerUrl, "routerUrl");
function nameIndex(env, repo, refresh) {
  return releases(env, repo, refresh).then(function(list) {
    if (!Array.isArray(list))
      throw new Error("the release list was not a list");
    var idx = {};
    list.forEach(function(r) {
      (r.assets || []).forEach(function(a) {
        (idx[a] = idx[a] || []).push(r.tag);
      });
    });
    return idx;
  });
}
__name(nameIndex, "nameIndex");
function unboundUrlIn(v) {
  if (typeof v === "string") {
    var m = v.match(/\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(.*)$/);
    if (m) {
      var rest = m[3].split("/");
      if (!rest[0] || rest.length < 2)
        return v;
    }
    if (/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//.test(v)) {
      var tail = v.replace(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//, "").split("/");
      if (!tail[0] || tail.length < 2)
        return v;
    }
    return null;
  }
  if (Array.isArray(v)) {
    for (var i = 0; i < v.length; i++) {
      var hit = unboundUrlIn(v[i]);
      if (hit)
        return hit;
    }
    return null;
  }
  if (v && typeof v === "object") {
    for (var k in v) {
      if (!Object.prototype.hasOwnProperty.call(v, k))
        continue;
      var got = unboundUrlIn(v[k]);
      if (got)
        return got;
    }
  }
  return null;
}
__name(unboundUrlIn, "unboundUrlIn");
function ownRepo(repo) {
  if (repo === REPO_DEFAULT)
    return true;
  return Object.keys(PRODUCTS).some(function(k) {
    return PRODUCTS[k] && PRODUCTS[k].repo === repo;
  });
}
__name(ownRepo, "ownRepo");
async function streamAsset(request, repo, tag, asset) {
  var headers = { "user-agent": "datum-dl-stream" };
  var range = request.headers.get("range");
  if (range)
    headers.range = range;
  var method = request.method === "HEAD" ? "HEAD" : "GET";
  var target = githubAssetUrl(repo, tag, asset);
  var res;
  try {
    res = await fetch(target, { method, headers, redirect: "follow" });
  } catch (e) {
    return fallback(target, "fetch: " + String(e && e.message || e));
  }
  if (res.status !== 200 && res.status !== 206) {
    return fallback(target, "upstream " + res.status);
  }
  var out = new Headers();
  ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified", "content-disposition"].forEach(function(k) {
    var v = res.headers.get(k);
    if (v)
      out.set(k, v);
  });
  out.set("cache-control", "public, max-age=300");
  out.set("x-dl-proxy", "1");
  return new Response(method === "HEAD" ? null : res.body, { status: res.status, headers: out });
}
__name(streamAsset, "streamAsset");
var REDIRECT_CORS = { "access-control-allow-origin": "*" };
function fallback(target, why) {
  return new Response(null, {
    status: 302,
    headers: { ...REDIRECT_CORS, location: target, "cache-control": "public, max-age=60", "x-dl-fallback": String(why).slice(0, 80) }
  });
}
__name(fallback, "fallback");
function statedVersion(body) {
  var m = /\bversion[:\s]+v?(\d+(?:\.\d+)+)/i.exec(String(body || ""));
  return m ? m[1] : "";
}
__name(statedVersion, "statedVersion");
function versionOf(rel, prefix) {
  var fromTag = String(rel.tag || "").slice(String(prefix || "").length);
  var plain = fromTag.replace(/-r\d+$/, "");
  if (/\d+\.\d+/.test(plain))
    return plain;
  if (rel.v && /\d+\.\d+/.test(rel.v))
    return rel.v;
  return fromTag;
}
__name(versionOf, "versionOf");
function rebuildOf(tag) {
  var m = /-r(\d+)$/.exec(String(tag || ""));
  return m ? Number(m[1]) : 0;
}
__name(rebuildOf, "rebuildOf");
function releases(env, repo, refresh, maxPages) {
  var key = "https://dl.edge-cache/" + CACHE_VERSION + "/" + repo + "/releases";
  var cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  return Promise.resolve(refresh || !cache ? null : cache.match(key)).then(function(hit) {
    if (hit)
      return hit.json();
    var headers = { accept: "application/vnd.github+json", "user-agent": "datum-dl-latest" };
    if (env && env.GH_TOKEN)
      headers.authorization = "Bearer " + env.GH_TOKEN;
    var all = [];
    function page(n) {
      return fetch("https://api.github.com/repos/" + repo + "/releases?per_page=100&page=" + n, { headers, signal: AbortSignal.timeout(8e3) }).then(function(res) {
        if (!res.ok)
          throw new Error("release feed answered " + res.status);
        return res.json();
      }).then(function(batch) {
        for (var i = 0; i < batch.length; i++)
          all.push(batch[i]);
        if (batch.length === 100 && n < (maxPages || 10))
          return page(n + 1);
        return null;
      });
    }
    __name(page, "page");
    return page(1).then(function() {
      var list = all.filter(function(r) {
        return !r.draft && !r.prerelease;
      }).map(function(r) {
        var digs = {};
        (r.assets || []).forEach(function(a) {
          if (a && a.name && a.digest && /^sha256:/i.test(a.digest))
            digs[a.name] = String(a.digest).split(":")[1].toLowerCase();
        });
        return {
          tag: r.tag_name,
          /* A web build's tag is a content id and a server id - lucid-web-vd13408c-s8d9f8da - so the
             tag states no version for any reader to find. The release itself does state one, in its own
             body ("lucid web build vd13408c, server v8d9f8da, version 1.10.19"), so the version is read
             there when the list is built and kept as one short field. Keeping the parsed version rather
             than the body is deliberate: this list is cached at the edge and carries up to a thousand
             releases, and a body each would multiply it. Empty when the body states no dotted version,
             and then the answer stays the content id - a release that never had a version does not get
             one invented for it. */
          v: statedVersion(r.body),
          url: r.html_url,
          assets: (r.assets || []).map(function(a) {
            return a.name;
          }),
          digests: digs,
          at: Date.parse(r.published_at || r.created_at) || 0
        };
      }).sort(function(a, b) {
        return b.at - a.at;
      });
      var body = new Response(JSON.stringify(list), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
      if (cache)
        return cache.put(key, body.clone()).catch(function() {
        }).then(function() {
          return list;
        });
      return list;
    });
  });
}
__name(releases, "releases");
function semverParts(tag, prefix) {
  var m = String(tag).slice(String(prefix).length).match(/\d+(?:\.\d+)*/);
  return m ? m[0].split(".").map(Number) : null;
}
__name(semverParts, "semverParts");
function cmpTagsDesc(a, b, prefix) {
  var x = semverParts(a, prefix), y = semverParts(b, prefix);
  if (x && y) {
    var n = Math.max(x.length, y.length);
    for (var i = 0; i < n; i++) {
      var p1 = x[i] || 0, q1 = y[i] || 0;
      if (p1 !== q1)
        return q1 - p1;
    }
    return rebuildOf(b) - rebuildOf(a);
  }
  return a < b ? 1 : a > b ? -1 : 0;
}
__name(cmpTagsDesc, "cmpTagsDesc");
function ghHeaders(env) {
  var h = { accept: "application/vnd.github+json", "user-agent": "datum-dl-latest" };
  if (env && env.GH_TOKEN)
    h.authorization = "Bearer " + env.GH_TOKEN;
  return h;
}
__name(ghHeaders, "ghHeaders");
function edgeCache() {
  return typeof caches !== "undefined" && caches.default ? caches.default : null;
}
__name(edgeCache, "edgeCache");
function cachedJson(key, refresh, produce) {
  var cache = edgeCache();
  return Promise.resolve(refresh || !cache ? null : cache.match(key)).then(function(hit) {
    if (hit)
      return hit.json();
    return produce().then(function(out) {
      var body = new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } });
      if (cache)
        return cache.put(key, body.clone()).catch(function() {
        }).then(function() {
          return out;
        });
      return out;
    });
  });
}
__name(cachedJson, "cachedJson");
function fillChain(env, repo, prefixes, want, list, known, budget, refresh, unpublished) {
  if (!want || !want.length)
    return Promise.resolve();
  var used = 0;
  var have = /* @__PURE__ */ __name(function(pre) {
    return want.every(function(os) {
      for (var i = 0; i < list.length; i++) {
        if (familyMatch(list[i].tag, pre) && bestAsset(list[i].assets, os))
          return true;
      }
      return false;
    });
  }, "have");
  var chain = Promise.resolve();
  prefixes.forEach(function(pre) {
    chain = chain.then(function() {
      if (have(pre))
        return null;
      return tagsFor(env, repo, pre, refresh).then(function(t) {
        if (!t || !t.ok)
          return null;
        var seq = Promise.resolve();
        (t.tags || []).forEach(function(tag) {
          seq = seq.then(function() {
            if (have(pre) || used >= budget)
              return null;
            if (known[tag])
              return null;
            used++;
            return releaseByTag(env, repo, tag, refresh).then(function(g) {
              if (g && g.ok && g.rel.unpublished) {
                if (unpublished)
                  unpublished.push({ tag: g.rel.tag, kind: g.rel.unpublished });
              } else if (g && g.ok && !known[g.rel.tag]) {
                known[g.rel.tag] = true;
                list.push(g.rel);
              }
              return null;
            });
          });
        });
        return seq;
      });
    });
  });
  return chain.then(function() {
    list.sort(function(a, b) {
      return b.at - a.at;
    });
  });
}
__name(fillChain, "fillChain");
function tagsFor(env, repo, prefix, refresh) {
  var key = "https://dl.edge-cache/" + CACHE_VERSION + "/tags/" + repo + "/" + prefix;
  return cachedJson(key, refresh, function() {
    return fetch("https://api.github.com/repos/" + repo + "/git/matching-refs/tags/" + encodeURIComponent(prefix), { headers: ghHeaders(env), signal: AbortSignal.timeout(8e3) }).then(function(res) {
      if (!res.ok)
        throw new Error("matching-refs " + prefix + " answered " + res.status);
      return res.json();
    }).then(function(refs) {
      var tags = (refs || []).map(function(r) {
        return String(r && r.ref || "").replace("refs/tags/", "");
      }).filter(function(t) {
        return familyMatch(t, prefix);
      });
      tags.sort(function(a, b) {
        return cmpTagsDesc(a, b, prefix);
      });
      return { ok: true, tags };
    }).catch(function(e) {
      return { ok: false, message: String(e && e.message || e) };
    });
  });
}
__name(tagsFor, "tagsFor");
function releaseByTag(env, repo, tag, refresh) {
  var key = "https://dl.edge-cache/" + CACHE_VERSION + "/rel/" + repo + "/" + tag;
  return cachedJson(key, refresh, function() {
    return fetch("https://api.github.com/repos/" + repo + "/releases/tags/" + encodeURIComponent(tag), { headers: ghHeaders(env), signal: AbortSignal.timeout(8e3) }).then(function(res) {
      if (!res.ok)
        throw new Error("release " + tag + " answered " + res.status);
      return res.json();
    }).then(function(r) {
      var digs = {};
      (r.assets || []).forEach(function(a) {
        if (a && a.name && a.digest && /^sha256:/i.test(a.digest))
          digs[a.name] = String(a.digest).split(":")[1].toLowerCase();
      });
      var state = r.draft ? "draft" : r.prerelease ? "prerelease" : null;
      return { ok: true, rel: { tag: r.tag_name, url: r.html_url, assets: (r.assets || []).map(function(a) {
        return a.name;
      }), digests: digs, at: Date.parse(r.published_at || r.created_at) || 0, unpublished: state } };
    }).catch(function(e) {
      return { ok: false, message: String(e && e.message || e) };
    });
  });
}
__name(releaseByTag, "releaseByTag");
function candidateList(env, repo, prefixes, refresh, memo, want) {
  var uniq = [];
  (prefixes || []).forEach(function(x) {
    if (uniq.indexOf(x) === -1)
      uniq.push(x);
  });
  var BUDGET = 12;
  var feedP;
  if (memo && memo[repo]) {
    feedP = memo[repo];
  } else {
    feedP = releases(env, repo, refresh).then(
      function(l) {
        return { ok: true, list: l };
      },
      function(e) {
        return { ok: false, message: String(e && e.message || e) };
      }
    );
    if (memo)
      memo[repo] = feedP;
  }
  return feedP.then(function(feed) {
    var list = feed.ok ? feed.list.slice() : [];
    var known = {}, counts = {}, present = {};
    list.forEach(function(r) {
      known[r.tag] = true;
    });
    uniq.forEach(function(pre) {
      for (var i = 0; i < list.length; i++) {
        if (familyMatch(list[i].tag, pre)) {
          present[pre] = true;
          counts[pre] = 1;
          break;
        }
      }
    });
    var needRefs = uniq.filter(function(pre) {
      return !present[pre];
    });
    return Promise.all(needRefs.map(function(pre) {
      return tagsFor(env, repo, pre, refresh).then(function(r) {
        return { prefix: pre, r };
      });
    })).then(function(refs) {
      var failures = [], unpublished = [], tagCount = 0, need = [];
      refs.forEach(function(x) {
        if (!x.r || !x.r.ok) {
          failures.push({ prefix: x.prefix, message: x.r && x.r.message || "lookup failed" });
          return;
        }
        counts[x.prefix] = x.r.tags.length;
        tagCount += x.r.tags.length;
        var newest = x.r.tags[0];
        if (!newest || known[newest])
          return;
        if (need.length >= BUDGET) {
          failures.push({ prefix: x.prefix, tag: newest, message: "lookup budget exhausted" });
          return;
        }
        need.push(newest);
      });
      return Promise.all(need.map(function(t) {
        return releaseByTag(env, repo, t, refresh);
      })).then(function(got) {
        got.forEach(function(g) {
          if (g && g.ok && g.rel.unpublished) {
            if (!unpublished.some(function(u) {
              return u.tag === g.rel.tag;
            }))
              unpublished.push({ tag: g.rel.tag, kind: g.rel.unpublished });
          } else if (g && g.ok && !known[g.rel.tag]) {
            known[g.rel.tag] = true;
            list.push(g.rel);
          } else if (g && !g.ok)
            failures.push({ tag: "", message: g.message });
        });
        list.sort(function(a, b) {
          return b.at - a.at;
        });
        return fillChain(env, repo, uniq, want, list, known, BUDGET - need.length, refresh, unpublished).then(function() {
          return { list, feedError: feed.ok ? null : feed.message, failures, unpublished, tagCount, counts, prefixes: uniq };
        });
      });
    });
  });
}
__name(candidateList, "candidateList");
function newestRelease(env, repo, prefixes, refresh, memo) {
  var feedP;
  if (memo && memo[repo])
    feedP = memo[repo];
  else {
    feedP = releases(env, repo, refresh, 1).then(
      function(l) {
        return { ok: true, list: l };
      },
      function(e) {
        return { ok: false, message: String(e && e.message || e) };
      }
    );
    if (memo)
      memo[repo] = feedP;
  }
  return feedP.then(function(feed) {
    var list = feed.ok ? feed.list : [];
    var failures = feed.ok ? [] : [{ prefix: (prefixes || []).join(","), message: feed.message }];
    var counts = {};
    (prefixes || []).forEach(function(pre) {
      counts[pre] = list.filter(function(r) {
        return familyMatch(r.tag, pre);
      }).length;
    });
    var onPage = Object.keys(counts).some(function(k) {
      return counts[k] > 0;
    });
    if (!feed.ok || onPage) {
      return {
        ok: feed.ok,
        list,
        failures,
        unpublished: [],
        counts,
        tagCount: Object.keys(counts).reduce(function(n, k) {
          return n + counts[k];
        }, 0),
        feedError: feed.ok ? null : feed.message
      };
    }
    return Promise.all((prefixes || []).map(function(pre) {
      return tagsFor(env, repo, pre, refresh).then(function(r) {
        return { prefix: pre, r };
      });
    })).then(function(refs) {
      var bad = [];
      var tags = 0;
      refs.forEach(function(x) {
        if (!x.r || !x.r.ok) {
          bad.push({ prefix: x.prefix, message: x.r && x.r.message || "lookup failed" });
          return;
        }
        counts[x.prefix] = x.r.tags.length;
        tags += x.r.tags.length;
      });
      var withTags = refs.filter(function(x) {
        return x.r && x.r.ok && x.r.tags.length;
      })[0];
      var newest = withTags ? withTags.r.tags[0] : null;
      return (newest ? releaseByTag(env, repo, newest, refresh) : Promise.resolve(null)).then(function(got) {
        var unpublished = got && got.ok && got.rel && got.rel.unpublished ? [{ tag: got.rel.tag, kind: got.rel.unpublished }] : [];
        return {
          ok: true,
          list,
          failures: bad,
          unpublished,
          counts,
          tagCount: tags,
          feedError: null
        };
      });
    });
  });
}
__name(newestRelease, "newestRelease");
function resolve(list, prefixes, os, lookBackTag) {
  var newest = null, newestPrefix = null;
  for (var i = 0; i < list.length && !newest; i++) {
    for (var j = 0; j < prefixes.length; j++) {
      if (familyMatch(list[i].tag, prefixes[j])) {
        newest = list[i];
        newestPrefix = prefixes[j];
        break;
      }
    }
  }
  if (!newest)
    return { rel: null, prefix: null, asset: null, sawTag: null };
  var asset = bestAsset(newest.assets, os);
  if (asset)
    return { rel: newest, prefix: newestPrefix, asset };
  if (lookBackTag && lookBackTag !== newest.tag) {
    for (var k = 0; k < list.length; k++) {
      if (list[k].tag !== lookBackTag)
        continue;
      var back = bestAsset(list[k].assets, os);
      if (back) {
        var backPrefix = prefixes.filter(function(p) {
          return familyMatch(list[k].tag, p);
        })[0] || newestPrefix;
        return { rel: list[k], prefix: backPrefix, asset: back, lookedBack: true };
      }
      break;
    }
  }
  return { rel: null, prefix: null, asset: null, sawTag: { rel: newest, prefix: newestPrefix } };
}
__name(resolve, "resolve");
function hashSource(assets, asset, os, digests) {
  var src = hashSourceFile(assets, asset, os);
  if (src)
    return src;
  var d = digests && digests[asset];
  return d ? { name: "github asset digest", kind: "digest", hash: d } : null;
}
__name(hashSource, "hashSource");
function hashSourceFile(assets, asset, os) {
  var lower = /* @__PURE__ */ __name(function(s) {
    return String(s).toLowerCase();
  }, "lower");
  var exact = assets.find(function(n) {
    return lower(n) === lower(asset) + ".sha256";
  });
  if (exact)
    return { name: exact, kind: "sidecar" };
  var stem = lower(asset).replace(/\.[^.]+$/, "");
  var near = assets.find(function(n) {
    return /\.sha256$/i.test(n) && lower(n).indexOf(stem) === 0;
  });
  if (near)
    return { name: near, kind: "sidecar" };
  var hint = os === "windows" ? /win/i : os === "mac" || os === "mac-intel" ? /mac/i : os === "android" ? /android/i : os === "linux" || os === "linux-deb" ? /linux/i : null;
  if (hint) {
    var hinted = assets.find(function(n) {
      return /\.sha256$/i.test(n) && hint.test(n);
    });
    if (hinted)
      return { name: hinted, kind: "sidecar" };
  }
  var sums = assets.find(function(n) {
    return /^(sha256sums?\.txt|sha256sums|checksums\.txt)$/i.test(n);
  });
  if (sums)
    return { name: sums, kind: "sums" };
  var any = assets.find(function(n) {
    return /\.sha256$/i.test(n);
  });
  return any ? { name: any, kind: "sidecar" } : null;
}
__name(hashSourceFile, "hashSourceFile");
function pickLine(text, asset) {
  var want = String(asset).toLowerCase();
  var lines = String(text).split(/\r?\n/).map(function(l) {
    return l.trim();
  }).filter(function(l) {
    return l && !/^#/.test(l);
  });
  for (var i = 0; i < lines.length; i++) {
    var m = lines[i].match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (!m)
      continue;
    var name = m[2].trim().split("/").pop();
    if (name.toLowerCase() === want)
      return m[1].toLowerCase();
  }
  if (lines.length === 1) {
    var one = lines[0].match(/^([0-9a-fA-F]{64})/);
    if (one)
      return one[1].toLowerCase();
  }
  return null;
}
__name(pickLine, "pickLine");
function textOut(body, status) {
  return new Response(body, {
    status: status || 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
      "access-control-allow-origin": "*"
    }
  });
}
__name(textOut, "textOut");
async function hashLine(env, product, os, refresh) {
  var key = canonical(product);
  var p = PRODUCTS[key];
  if (!p)
    return jsonOut({ error: "unknown_product", product, products: productNames() }, 404);
  var retired = retiredFor(key, os);
  if (retired)
    return jsonOut({ error: "no_asset", product, os, retired: true, message: retired }, 404);
  var prefixes = prefixesFor(p, os);
  if (!prefixes)
    return jsonOut({ error: "not_available", product, os, message: noBuildMessage(key, os) }, 404);
  var repo = repoFor(product);
  var c = await candidateList(env, repo, prefixes, refresh, null, [os]);
  if (c.failures.length && !c.list.length) {
    return jsonOut({
      error: "feed_unreadable",
      product,
      os,
      message: "the release feed could not be read just now (" + c.failures.map(function(f) {
        return f.message;
      }).join("; ") + "), so there is no hash to answer with. This is not a statement that nothing is published."
    }, 503);
  }
  var r = resolve(c.list, prefixes, os);
  if (!r.rel || !r.asset)
    return jsonOut({ error: "no_asset", product, os, tag: r.rel ? r.rel.tag : null }, 404);
  var hs = hashSource(r.rel.assets, r.asset, os, r.rel.digests);
  if (!hs) {
    return jsonOut({ error: "no_hash", product, os, tag: r.rel.tag, file: r.asset, message: "this release publishes no hash file at all" }, 404);
  }
  if (hs.kind === "digest")
    return textOut(hs.hash + "  " + r.asset + "\n", 200);
  var upstream = "https://github.com/" + repo + "/releases/download/" + encodeURIComponent(r.rel.tag) + "/" + hs.name.split("/").map(encodeURIComponent).join("/");
  var res;
  try {
    res = await fetch(upstream, { headers: { "user-agent": "datum-dl-hash" }, redirect: "follow" });
  } catch (e) {
    return jsonOut({ error: "hash_fetch_failed", tag: r.rel.tag, source: hs.name, message: String(e && e.message || e) }, 502);
  }
  if (!res.ok)
    return jsonOut({ error: "hash_fetch_failed", tag: r.rel.tag, source: hs.name, status: res.status }, 502);
  var text = await res.text();
  var hash = pickLine(text, r.asset);
  if (!hash) {
    return jsonOut({ error: "no_hash_line", product, os, tag: r.rel.tag, file: r.asset, source: hs.name, message: "the hash file has no line for this file" }, 404);
  }
  return textOut(hash + "  " + r.asset + "\n", 200);
}
__name(hashLine, "hashLine");
async function hashHex(env, product, os, refresh) {
  var r = await hashLine(env, product, os, refresh);
  if (!r || r.status !== 200)
    return null;
  var t = await r.text();
  var m = String(t).match(/^([0-9a-fA-F]{64})\b/);
  return m ? m[1].toLowerCase() : null;
}
__name(hashHex, "hashHex");
function jsonOut(obj, status) {
  return new Response(JSON.stringify(obj, null, 2), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Every answer this builds is build metadata: which version a product offers, which assets a
      // release carries. Five minutes of edge cache is what made the router lag a published build, so
      // the version answer now ages out in one minute. An updater that asks after a publish sees it.
      "cache-control": "public, max-age=60",
      "access-control-allow-origin": "*"
    }
  });
}
__name(jsonOut, "jsonOut");
function missingOut(product, os, repo, prefixes, c, r) {
  if (c.failures.length && !c.list.length) {
    return jsonOut({ error: "lookup_failed", product, os, repo, prefixes, failures: c.failures }, 502);
  }
  var listed = /* @__PURE__ */ __name(function() {
    return prefixes.some(function(pre) {
      return c.list.some(function(r2) {
        return familyMatch(r2.tag, pre);
      });
    });
  }, "listed");
  if (c.unpublished && c.unpublished.length && !listed()) {
    var u = c.unpublished[0];
    return jsonOut({
      error: "not_available",
      product,
      os,
      repo,
      prefixes,
      unpublished: c.unpublished,
      message: product + " has no published " + os + " build: its newest tag " + u.tag + " is a " + u.kind + ", and this route publishes neither drafts nor prereleases"
    }, 404);
  }
  if (c.feedError) {
    return jsonOut({
      error: "lookup_failed",
      product,
      os,
      repo,
      prefixes,
      failures: c.failures,
      feed_error: c.feedError
    }, 502);
  }
  var anyTags = c.tagCount > 0 || prefixes.some(function(pre) {
    return (c.counts && c.counts[pre]) > 0;
  });
  if (!c.failures.length && !anyTags) {
    return jsonOut({ error: "no_release", product, os, repo, prefixes, message: "no tag with these prefixes exists in " + repo }, 404);
  }
  if (r && r.sawTag) {
    var checked = r.sawTag.rel;
    var checkedVersion = versionOf(checked, r.sawTag.prefix) || checked.tag;
    return jsonOut({
      error: "no_asset",
      product,
      os,
      repo,
      tag: checked.tag,
      version: checkedVersion,
      assets: checked.assets,
      message: product + " " + checkedVersion + " carries no " + os + " asset: the newest release of the family (" + checked.tag + ") has none, and this route does not page back through older releases to find one. A release that carries it fills this row."
    }, 404);
  }
  return jsonOut({ error: "lookup_failed", product, os, repo, prefixes, failures: c.failures, feed_error: c.feedError }, 502);
}
__name(missingOut, "missingOut");
function rowFor(origin, repo, prod, pl, c) {
  var retired = retiredFor(prod, pl);
  if (retired)
    return { error: "no_asset", retired: true, message: retired };
  var prefixes = prefixesFor(PRODUCTS[prod], pl);
  if (!prefixes)
    return null;
  if (c.feedError || c.failures.length) {
    return { error: "lookup_failed", failures: c.failures, feed_error: c.feedError || null };
  }
  var haveTag = prefixes.some(function(pre) {
    return c.list.some(function(r2) {
      return familyMatch(r2.tag, pre);
    });
  });
  if (!haveTag && c.unpublished && c.unpublished.length) {
    return {
      error: "not_available",
      unpublished: c.unpublished,
      message: prod + " has no published " + pl + " build: its newest tag " + c.unpublished[0].tag + " is a " + c.unpublished[0].kind
    };
  }
  if (!haveTag)
    return { error: "no_release" };
  var r = resolve(c.list, prefixes, pl);
  if (!r.rel)
    return { error: "no_asset", tag: r.sawTag ? r.sawTag.rel.tag : null };
  if (!r.asset)
    return { error: "no_asset", tag: r.rel.tag };
  var url = githubAssetUrl(repo, r.rel.tag, r.asset);
  if (!url)
    return { error: "unbound_asset", tag: r.rel.tag || null, file: r.asset || null, message: "the release this file was chosen in has no tag, so there is no link to publish" };
  return {
    version: versionOf(r.rel, r.prefix),
    tag: r.rel.tag,
    file: r.asset,
    url
  };
}
__name(rowFor, "rowFor");
function lgKey(scope, id) {
  return "https://dl.edge-cache/" + CACHE_VERSION + "/lastgood/" + scope + "/" + encodeURIComponent(id);
}
__name(lgKey, "lgKey");
function writeLastGood(env, scope, id, body) {
  var c = edgeCache();
  if (!c) {
    noteLastGoodMiss(env, scope, id, "no cache binding");
    return Promise.resolve();
  }
  var copy = Object.assign({}, body, { saved_at: (/* @__PURE__ */ new Date()).toISOString() });
  return c.put(lgKey(scope, id), new Response(JSON.stringify(copy), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800" } })).catch(function(e) {
    noteLastGoodMiss(env, scope, id, String(e && e.message || e));
  });
}
__name(writeLastGood, "writeLastGood");
function noteLastGoodMiss(env, scope, id, why) {
  try {
    console.warn("last-known-good write failed: scope=" + scope + " id=" + id + " why=" + String(why).slice(0, 120));
  } catch (e) {
  }
  try {
    var a = env && env.DL_ANALYTICS;
    if (a && typeof a.writeDataPoint === "function") {
      a.writeDataPoint({ indexes: ["/lastgood"], blobs: ["/lastgood", scope, String(id).slice(0, 60), String(why).slice(0, 120)] });
    }
  } catch (e) {
  }
}
__name(noteLastGoodMiss, "noteLastGoodMiss");
function readLastGood(scope, id) {
  var c = edgeCache();
  if (!c)
    return Promise.resolve(null);
  return c.match(lgKey(scope, id)).then(function(hit) {
    return hit ? hit.json() : null;
  }).catch(function() {
    return null;
  });
}
__name(readLastGood, "readLastGood");
function staleJson(body, why) {
  var unbound = unboundUrlIn(body);
  if (unbound) {
    return jsonOut({
      error: "ambiguous_asset_name",
      url: unbound,
      message: "The last complete answer names a file without the release that carries it (" + unbound + "), and a file name is not a selection: two releases can carry the same name with different bytes. This worker will not guess which one was meant, so this answer is refused rather than served stale. Name the tag."
    }, 409);
  }
  var out = Object.assign({}, body, { stale: true, stale_reason: why });
  var r = jsonOut(out, 200);
  r.headers.set("cache-control", "public, max-age=30");
  r.headers.set("x-dl-stale", "1");
  return r;
}
__name(staleJson, "staleJson");
function describe(product, os, env, origin, refresh, memo, light) {
  var key = canonical(product);
  var p = PRODUCTS[key];
  if (!p)
    return Promise.resolve(jsonOut({ error: "unknown_product", product, products: productNames() }, 404));
  var retired = retiredFor(key, os);
  if (retired) {
    return Promise.resolve(jsonOut({ error: "no_asset", product, os, retired: true, message: retired }, 404));
  }
  var prefixes = prefixesFor(p, os);
  if (!prefixes) {
    return Promise.resolve(jsonOut({ error: "not_available", product, os, message: noBuildMessage(key, os) }, 404));
  }
  var repo = repoFor(key);
  if (light)
    return walkAnswer(env, repo, product, os, prefixes, refresh, memo, true, origin);
  return documentRows(env, refresh).then(function(read) {
    var row = read.ok ? rowFromDocument(read.doc, key, os, repo) : null;
    if (!row) {
      var why = read.ok ? "walk_document_missing" : "walk_document_unreadable";
      return walkAnswer(env, repo, product, os, prefixes, refresh, memo, false, origin, why);
    }
    return newestTagFor(env, repo, prefixes, refresh).then(function(newest) {
      var behind = !!(newest && newest !== row.tag && documentIsBehind(newest, row.tag, prefixes));
      if (!behind)
        return jsonOut(row, 200);
      var observedPrefix = prefixes.filter(function(pre) {
        return familyMatch(newest, pre);
      })[0] || prefixes[0];
      var out = Object.assign({}, row, {
        document_behind: true,
        observed_tag: newest,
        observed_version: versionOf({ tag: newest }, observedPrefix) || null,
        observed_note: "the release list carries " + newest + ", which this feed does not serve yet. An updater is only told about builds it can download, so this answer is the row the feed serves; the newer tag is named as observed, not served."
      });
      return jsonOut(out, 200);
    });
  });
}
__name(describe, "describe");
function walkAnswer(env, repo, product, os, prefixes, refresh, memo, light, origin, why, lookBackTag) {
  return newestRelease(env, repo, prefixes, refresh, memo || null).then(async function(c) {
    var r = resolve(c.list, prefixes, os, lookBackTag || null);
    if (!r.rel)
      return missingOut(product, os, repo, prefixes, c, r);
    if (!r.asset)
      return jsonOut({ error: "no_asset", product, os, tag: r.rel.tag, repo, assets: r.rel.assets }, 404);
    var hs = hashSource(r.rel.assets, r.asset, os, r.rel.digests);
    var hex = hs ? hs.kind === "digest" ? hs.hash : light ? null : await hashHex(env, product, os, refresh) : null;
    return jsonOut({
      product,
      os,
      version: versionOf(r.rel, r.prefix),
      tag: r.rel.tag,
      repo,
      file: r.asset,
      // The tag and file come from the releases API through releases(), cached at the edge for 60s;
      // ?refresh=1 bypasses that cache and re-reads the list. What this row adds is the address of the
      // bytes, which is the release asset, so the download costs GitHub's bandwidth and not this
      // Worker's.
      url: githubAssetUrl(repo, r.rel.tag, r.asset),
      sha256: hex,
      sha256_url: hs ? origin + "/sha256/" + product + "/" + os : null,
      sha256_source: hs ? hs.kind : "none",
      sha256_asset: hs ? hs.name : null,
      published_at: new Date(r.rel.at).toISOString(),
      assets: r.rel.assets,
      source: why || "walk"
    }, 200);
  }).catch(function(e) {
    return jsonOut({ error: "lookup_failed", product, os, repo, message: String(e && e.message || e) }, 502);
  });
}
__name(walkAnswer, "walkAnswer");
function hasTaggedAsset(row) {
  return !!(row && typeof row.tag === "string" && row.tag.trim() && typeof row.file === "string" && row.file.trim());
}
__name(hasTaggedAsset, "hasTaggedAsset");
function sniffOs(request) {
  var ua = request.headers.get("user-agent") || "";
  if (/android/i.test(ua))
    return "android";
  if (/iphone|ipad|ipod/i.test(ua))
    return "ios";
  if (/windows/i.test(ua))
    return "windows";
  if (/macintosh|mac os/i.test(ua))
    return "mac";
  if (/linux|cros/i.test(ua))
    return "linux";
  return "";
}
__name(sniffOs, "sniffOs");
async function artifacts(request, env, runId, file) {
  if (!env || !env.ARTIFACTS) {
    return new Response("no artifact store is bound to this worker\n", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
    });
  }
  const key = runId + "/" + file;
  const isSha = /\.sha256$/.test(file);
  if (request.method === "GET" || request.method === "HEAD") {
    const head = await env.ARTIFACTS.head(key);
    if (!head)
      return new Response("no artifact at " + key + "\n", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    const h = new Headers();
    h.set("content-type", isSha ? "text/plain; charset=utf-8" : head.httpMetadata && head.httpMetadata.contentType || "application/octet-stream");
    if (head.size)
      h.set("content-length", String(head.size));
    h.set("accept-ranges", "bytes");
    h.set("etag", head.etag);
    h.set("content-disposition", 'attachment; filename="' + file.replace(/[^A-Za-z0-9._+-]/g, "") + '"');
    h.set("cache-control", "public, max-age=31536000, immutable");
    if (request.method === "HEAD")
      return new Response(null, { status: 200, headers: h });
    const range = request.headers.get("range");
    const obj = await env.ARTIFACTS.get(key, range ? { range } : void 0);
    if (!obj)
      return new Response("no artifact at " + key + "\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    if (range && obj.range) {
      const off = obj.range.offset || 0;
      const len = obj.range.length != null ? obj.range.length : head.size - off;
      h.set("content-length", String(len));
      h.set("content-range", "bytes " + off + "-" + (off + len - 1) + "/" + head.size);
      return new Response(obj.body, { status: 206, headers: h });
    }
    return new Response(obj.body, { status: 200, headers: h });
  }
  if (request.method === "PUT") {
    const auth = request.headers.get("authorization") || "";
    const want = "Bearer " + String(env.ARTIFACT_TOKEN || "");
    if (!env.ARTIFACT_TOKEN || auth !== want) {
      return new Response("an upload needs a bearer token\n", {
        status: 401,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    }
    const body = await request.arrayBuffer();
    if (!body || !body.byteLength)
      return new Response("an upload carries no bytes\n", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
    const put = await env.ARTIFACTS.put(key, body, {
      onlyIf: { etagDoesNotMatch: "*" },
      httpMetadata: { contentType: isSha ? "text/plain; charset=utf-8" : request.headers.get("content-type") || "application/octet-stream" }
    });
    if (!put)
      return new Response("an artifact already exists at " + key + ", and keys are immutable\n", {
        status: 409,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    return new Response(JSON.stringify({ key, size: body.byteLength, etag: put.etag }) + "\n", {
      status: 201,
      headers: { "content-type": "application/json", "cache-control": "no-store" }
    });
  }
  return new Response("use GET, HEAD or PUT\n", {
    status: 405,
    headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD, PUT" }
  });
}
__name(artifacts, "artifacts");
async function handle(request, env) {
  var url = new URL(request.url);
  var refresh = url.searchParams.get("refresh") === "1";
  var origin = url.origin;
  var path = url.pathname.replace(/^\/dl\/(?=(?:version|sha256)\/)/, "/");
  var am = url.pathname.match(/^\/artifacts\/([A-Za-z0-9._-]{1,80})\/([A-Za-z0-9._+-]{1,160})$/);
  if (am)
    return artifacts(request, env, am[1], am[2]);
  var vm = path.match(/^\/version\/([a-z0-9-]+)\/?([a-z0-9-]*)$/);
  if (vm) {
    var product = vm[1].toLowerCase();
    var os = normOs(vm[2]);
    if (os && PLATFORMS.indexOf(os) === -1) {
      return jsonOut({ error: "unknown_os", product, os, platforms: PLATFORMS, message: "There is no " + os + " build. The platforms this worker answers for are " + PLATFORMS.join(", ") + "." }, 404);
    }
    if (!os) {
      var p = PRODUCTS[product];
      if (!p)
        return jsonOut({ error: "unknown_product", product, products: productNames() }, 404);
      var read = await documentRows(env, refresh);
      if (!read.ok) {
        return jsonOut({
          error: "document_unreadable",
          product,
          repo: repoFor(product),
          message: "the download document could not be read (" + read.error + "), so this is not an answer about what " + product + " has. Retry."
        }, 503);
      }
      var docOut = {}, absent = [];
      PLATFORMS.forEach(function(pl) {
        var row2 = rowFromDocument(read.doc, product, pl, repoFor(product));
        if (row2)
          docOut[pl] = row2;
        else
          absent.push(pl);
      });
      var staleAt = Date.parse(String(read.doc.staleAfter || ""));
      if (Number.isFinite(staleAt) && Date.now() > staleAt) {
        return jsonOut({
          error: "document_stale",
          product,
          repo: repoFor(product),
          generated: read.doc.generated || null,
          staleAfter: read.doc.staleAfter || null,
          platforms: docOut,
          message: "the download document was generated at " + (read.doc.generated || "an unknown time") + " and is past its own staleAfter, so it is not an answer about the newest build. Retry."
        }, 503);
      }
      var docBody = {
        product,
        repo: repoFor(product),
        generated: read.doc.generated || null,
        platforms: docOut,
        absent,
        source: "versions.json"
      };
      await writeLastGood(env, "product", product, docBody);
      return jsonOut(docBody, 200);
    }
    var one = await describe(product, os, env, origin, refresh);
    var oneJson = null;
    try {
      oneJson = await one.clone().json();
    } catch (e) {
      oneJson = null;
    }
    if (oneJson && oneJson.error === "lookup_failed") {
      return jsonOut({
        error: "could_not_check",
        product,
        os,
        repo: repoFor(product),
        message: "the release feed could not be read, so this is not an answer about what " + product + " has for " + os + ". An update check that guessed here would tell an app it is current when it may not be; retry.",
        detail: oneJson
      }, 503);
    }
    if (one.ok && oneJson && oneJson.version)
      await writeLastGood(env, "os", product + "/" + os, oneJson);
    return one;
  }
  var dvm = path.match(/^\/dl\/versions(?:\.json)?\/?$/);
  if (dvm) {
    var allProducts = Object.keys(PRODUCTS);
    var table = {};
    var lists = {};
    var problems = [];
    var diag = [];
    var feedMemo = {};
    for (var pi = 0; pi < allProducts.length; pi++) {
      var prod = allProducts[pi];
      var cfg = PRODUCTS[prod];
      if (cfg.hidden)
        continue;
      var allPre = [];
      ["desk", "mac", "android", "web"].forEach(function(k) {
        (cfg[k] || []).forEach(function(x) {
          if (allPre.indexOf(x) === -1)
            allPre.push(x);
        });
      });
      if (!allPre.length) {
        table[prod] = null;
        continue;
      }
      var c = await candidateList(env, repoFor(prod), allPre, refresh, feedMemo, null);
      lists[prod] = c.list;
      if (c.failures.length)
        problems.push({ product: prod, failures: c.failures });
      if (url.searchParams.get("debug")) {
        diag.push({ product: prod, listLen: c.list.length, tagCount: c.tagCount, counts: c.counts, failures: c.failures, feedError: c.feedError, prefixes: allPre });
      }
      var row = {};
      for (var pli = 0; pli < PLATFORMS.length; pli++) {
        row[PLATFORMS[pli]] = rowFor(origin, repoFor(prod), prod, PLATFORMS[pli], c);
      }
      table[prod] = row;
    }
    var payload = { generated: (/* @__PURE__ */ new Date()).toISOString(), ok: problems.length === 0, products: table };
    if (url.searchParams.get("debug")) {
      var stranded = [];
      var seen = {};
      var prefixOwner = /* @__PURE__ */ __name(function(tag2) {
        var best = null, bestLen = -1;
        Object.keys(PRODUCTS).forEach(function(p3) {
          ["desk", "mac", "android", "web"].forEach(function(k3) {
            (PRODUCTS[p3][k3] || []).forEach(function(pre3) {
              if (familyMatch(tag2, pre3) && pre3.length > bestLen) {
                bestLen = pre3.length;
                best = p3;
              }
            });
          });
        });
        return best;
      }, "prefixOwner");
      for (var si = 0; si < allProducts.length; si++) {
        var sp = allProducts[si];
        var cfg2 = PRODUCTS[sp];
        var pre2 = [];
        ["desk", "mac", "android", "web"].forEach(function(k) {
          (cfg2[k] || []).forEach(function(x) {
            if (pre2.indexOf(x) === -1)
              pre2.push(x);
          });
        });
        var ships = [];
        PLATFORMS.forEach(function(pl) {
          if (table[sp] && table[sp][pl] && table[sp][pl].version)
            ships.push(pl);
        });
        var rels = lists[sp] || [];
        for (var ri = 0; ri < rels.length; ri++) {
          var rel = rels[ri];
          if (!familyMatch(rel.tag, sp))
            continue;
          var routed = false;
          for (var pi2 = 0; pi2 < pre2.length; pi2++) {
            if (String(rel.tag).indexOf(pre2[pi2]) === 0) {
              routed = true;
              break;
            }
          }
          if (routed)
            continue;
          var owner2 = prefixOwner(rel.tag);
          if (owner2 && owner2 !== sp)
            continue;
          for (var pli2 = 0; pli2 < ships.length; pli2++) {
            var a2 = bestAsset(rel.assets, ships[pli2]);
            if (!a2)
              continue;
            var key = sp + "|" + rel.tag + "|" + ships[pli2];
            if (seen[key])
              continue;
            seen[key] = true;
            stranded.push({ product: sp, tag: rel.tag, platform: ships[pli2], file: a2, why: "tag matches none of this product's prefixes" });
          }
        }
      }
      payload.stranded_tags = stranded;
      if (stranded.length)
        payload.ok = false;
      var strandedRetired = [];
      Object.keys(RETIRED).forEach(function(rp) {
        var rels2 = lists[rp] || [];
        var newest = null;
        for (var k2 = 0; k2 < rels2.length; k2++) {
          var r2 = rels2[k2];
          var any = false;
          for (var pj = 0; pj < PLATFORMS.length; pj++) {
            if (bestAsset(r2.assets, PLATFORMS[pj])) {
              any = true;
              break;
            }
          }
          if (!any) {
            var rkeys = Object.keys(RETIRED[rp]);
            for (var rk = 0; rk < rkeys.length; rk++) {
              if (bestAsset(r2.assets, rkeys[rk])) {
                any = true;
                break;
              }
            }
          }
          if (any) {
            newest = r2;
            break;
          }
        }
        if (!newest)
          return;
        Object.keys(RETIRED[rp]).forEach(function(rpl) {
          var a3 = bestAsset(newest.assets, rpl);
          if (a3)
            strandedRetired.push({ product: rp, platform: rpl, tag: newest.tag, file: a3, message: RETIRED[rp][rpl] });
        });
      });
      payload.stranded_retired = strandedRetired;
      if (strandedRetired.length)
        payload.ok = false;
    }
    if (problems.length)
      payload.lookup_failures = problems;
    if (diag.length)
      payload.diag = diag;
    if (problems.length) {
      var tableLast = await readLastGood("table", "all");
      if (tableLast) {
        var staleTable = staleJson(tableLast, "the release feed could not be read for " + problems.map(function(p4) {
          return p4.product;
        }).join(", ") + ", so this is the last complete versions table");
        staleTable.headers.set("cache-control", refresh ? "no-store" : "public, max-age=30");
        return staleTable;
      }
    } else {
      await writeLastGood(env, "table", "all", payload);
    }
    var dvOut = jsonOut(payload, problems.length ? 502 : 200);
    dvOut.headers.set("cache-control", refresh ? "no-store" : "public, max-age=60");
    return dvOut;
  }
  var hm = path.match(/^\/sha256\/([a-z0-9-]+)\/?([a-z0-9-]*)$/);
  if (hm) {
    var hp = hm[1].toLowerCase();
    var ho = normOs(hm[2]) || sniffOs(request);
    if (PLATFORMS.indexOf(ho) === -1) {
      return jsonOut({ error: "unknown_os", product: hp, os: ho, platforms: PLATFORMS }, 404);
    }
    var hr = await hashLine(env, hp, ho, refresh);
    try {
      if (hr && hr.headers)
        hr.headers.set("cache-control", refresh ? "no-store" : "public, max-age=60");
    } catch (e) {
    }
    return hr;
  }
  var lm = path.match(/^\/latest\/([a-z0-9-]+)\/?([a-z0-9-]*)$/) || url.pathname.match(/^\/dl\/([a-z0-9-]+)\/?([a-z0-9-]*)$/);
  if (lm) {
    var product2 = lm[1].toLowerCase();
    var os2 = normOs(lm[2]) || sniffOs(request);
    if (os2 === "ios") {
      return jsonOut({ error: "not_available", product: product2, os: "ios", message: "No iOS build. Products: " + productNames().join(", ") }, 404);
    }
    if (!os2) {
      return jsonOut({ error: "os_required", product: product2, products: productNames(), os: PLATFORMS }, 400);
    }
    if (PLATFORMS.indexOf(os2) === -1) {
      return jsonOut({ error: "unknown_os", product: product2, os: os2, platforms: PLATFORMS }, 404);
    }
    var isLatest = /^\/latest\//.test(path);
    var reader = "router";
    var resolved;
    if (isLatest) {
      var latest = latestFromDocument(await documentRows(env, refresh), canonical(product2), os2, repoFor(product2));
      if (latest.row) {
        resolved = jsonOut(latest.row, 200);
        reader = "document";
      } else {
        return jsonOut(latest.body, latest.status);
      }
    } else {
      resolved = await describe(product2, os2, env, origin, refresh);
    }
    if (!isLatest && resolved.status !== 200) {
      var whyCode = null;
      try {
        whyCode = (await resolved.clone().json()).error || null;
      } catch (e) {
        whyCode = null;
      }
      var transient = whyCode === "lookup_failed" || resolved.status === 403 || resolved.status >= 500;
      if (!transient)
        return resolved;
      var latestLast = await readLastGood("os", product2 + "/" + os2);
      var canUseLast = hasTaggedAsset(latestLast);
      console.warn("dl_lookup_failed", product2, os2, resolved.status, canUseLast ? "stale" : "cold");
      if (canUseLast) {
        var staleTarget = routerUrl(url.origin, repoFor(product2), latestLast.tag, latestLast.file);
        return new Response(null, { status: 302, headers: { ...REDIRECT_CORS, location: staleTarget + (url.search || ""), "cache-control": "public, max-age=30", "x-dl-stale": "1" } });
      }
      return resolved;
    }
    var body = await resolved.json();
    if (!hasTaggedAsset(body)) {
      return jsonOut({ error: "unbound_asset", product: product2, os: os2, message: "Download selection has no release tag and filename; no redirect issued." }, 502);
    }
    if (body && body.version)
      await writeLastGood(env, "os", product2 + "/" + os2, body);
    var latestTarget = routerUrl(url.origin, repoFor(product2), body.tag, body.file);
    var rowCache = "public, max-age=60";
    try {
      var fromRow = resolved.headers.get("cache-control");
      if (fromRow)
        rowCache = fromRow;
    } catch (e) {
    }
    var routerHost = /\.workers\.dev$/.test(url.hostname);
    var headers = { ...REDIRECT_CORS, location: latestTarget + (url.search || ""), "cache-control": refresh || routerHost ? "no-store" : rowCache, "x-dl-source": reader };
    return new Response(null, { status: 302, headers });
  }
  if (path === "/" || path === "") {
    return new Response(null, { status: 302, headers: { ...REDIRECT_CORS, location: "https://datum-dl.pages.dev/", "cache-control": "public, max-age=3600" } });
  }
  var nm = path.match(/^\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/([^/]+)$/);
  if (nm) {
    var nrepo = nm[1] + "/" + nm[2];
    var nfile = decodeURIComponent(nm[3]);
    if (!ownRepo(nrepo)) {
      return jsonOut({ error: "bad_path", message: "Use /gh/<owner>/<repo>/<tag>/<file>. This worker carries no " + nrepo + "." }, 404);
    }
    var idx = null;
    try {
      idx = await nameIndex(env, nrepo, refresh);
    } catch (e) {
      idx = null;
    }
    if (!idx) {
      return jsonOut({
        error: "ambiguous_asset_name",
        file: nfile,
        message: "The release list for " + nrepo + " could not be read, so which release carries " + nfile + " is unknown. This worker will not guess: name the tag, /gh/" + nrepo + "/<tag>/" + nfile
      }, 409);
    }
    var carries = idx[nfile] || [];
    return jsonOut({
      error: carries.length > 1 ? "ambiguous_asset_name" : "asset_needs_tag",
      file: nfile,
      tags: carries,
      message: carries.length > 1 ? nfile + " is carried by " + carries.length + " releases (" + carries.join(", ") + ") with different bytes, so the name alone does not say which file you meant. Name the tag: /gh/" + nrepo + "/<tag>/" + nfile : "A file name is not a release. Name the tag: /gh/" + nrepo + "/<tag>/" + nfile
    }, 409);
  }
  var m = path.match(/^\/gh\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/([^/]+)\/(.+)$/);
  if (!m) {
    return jsonOut({
      error: "bad_path",
      message: "Use /gh/<owner>/<repo>/<tag>/<file>, /latest/<product>/<os>, /version/<product>/<os> or /sha256/<product>/<os>.",
      products: productNames(),
      os: PLATFORMS
    }, 404);
  }
  var owner = m[1], repo2 = m[2], tag = m[3], asset = m[4];
  var full = owner + "/" + repo2;
  if (ownRepo(full)) {
    return streamAsset(request, full, tag, asset);
  }
  var target = githubAssetUrl(full, tag, asset);
  return new Response(null, {
    status: 302,
    headers: { ...REDIRECT_CORS, location: target, "cache-control": "public, max-age=300", "x-dl-redirect": "1" }
  });
}
__name(handle, "handle");
var SAMPLE = 50;
function countRequest(env, request, res, started) {
  var a = env && env.DL_ANALYTICS;
  if (!a || typeof a.writeDataPoint !== "function")
    return;
  var u = new URL(request.url);
  var seg = u.pathname.split("/").filter(Boolean);
  var first = "/" + (seg[0] || "");
  var known = { "/dl": 1, "/latest": 1, "/version": 1, "/gh": 1, "/sha256": 1, "/releases": 1 };
  var route = known[first] ? first : seg.length ? "/other" : "/root";
  if (route !== "/other" && Math.random() * SAMPLE >= 1)
    return;
  var cf = request.cf || {};
  a.writeDataPoint({
    indexes: [route],
    blobs: [
      route,
      String(seg[1] || "").slice(0, 40),
      String(seg[2] || "").slice(0, 20),
      String(request.headers.get("user-agent") || "").slice(0, 120),
      String(cf.country || request.headers.get("cf-ipcountry") || "").slice(0, 4),
      String(request.method || "GET"),
      String(res && res.status),
      String(cf.asn || "").slice(0, 12),
      String(cf.colo || "").slice(0, 8),
      // The caller's address, in blob10, added 2026-12-09 at the account owner's instruction. ASN and
      // colo place a caller to a network; only the address names it. Without this the question "is the
      // /latest traffic ours or somebody else's" could only be answered by inference - and inference
      // is what produced a wrong answer once already. It is a personal identifier: it exists to
      // attribute traffic to a caller and for nothing else, and the dataset keeps a week.
      String(request.headers.get("cf-connecting-ip") || "").slice(0, 45)
    ],
    doubles: [route === "/other" ? 1 : SAMPLE, Date.now() - started]
  });
}
__name(countRequest, "countRequest");
var CDN_CACHE_ROUTES = /^\/(?:dl\/)?(?:version|sha256)\//;
var CDN_CACHE_DOC = /^\/(?:dl\/)?versions(?:\.json)?$/;
function cdnCache(path, res, method) {
  try {
    if (!res || method !== "GET" && method !== "HEAD")
      return res;
    if (res.status !== 200)
      return res;
    if (!CDN_CACHE_ROUTES.test(path) && !CDN_CACHE_DOC.test(path))
      return res;
    if (res.headers.get("x-dl-stale"))
      return res;
    if (/no-store/.test(res.headers.get("cache-control") || ""))
      return res;
    var h = new Headers(res.headers);
    h.set("Cloudflare-CDN-Cache-Control", "public, s-maxage=60");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) {
    return res;
  }
}
__name(cdnCache, "cdnCache");
var worker_default = {
  async fetch(request, env) {
    var started = Date.now();
    var res = await handle(request, env);
    try {
      res = cdnCache(new URL(request.url).pathname, res, request.method);
    } catch (e) {
    }
    try {
      countRequest(env, request, res, started);
    } catch (e) {
    }
    return res;
  }
};
export {
  boundAsset,
  cdnCache,
  worker_default as default,
  familyMatch,
  githubAssetUrl,
  routerUrl,
  staleJson,
  unboundUrlIn
};
//# sourceMappingURL=worker.js.map
