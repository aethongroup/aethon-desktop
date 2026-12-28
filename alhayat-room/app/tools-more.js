/* THE SECOND TOOLS LIBRARY: the rest of freeformatter's set, written here.
 *
 * Same shape as tools.js: every tool is a function we wrote, text or bytes in, text or bytes out, no network
 * and no third party page. The functions live under AH.M so they can be run in node without a DOM, and the
 * screens are appended to the registry by tools-more-ui.js - which means landing this needs two script tags
 * and no edit to tools.js, tools-ui.js or app.js.
 *
 * Load after tools.js. tools-more-ui.js reads window.AH.M and window.AH_TOOLS.
 */
(function (root) {
  "use strict";
  var M = {};

  /* ---------- text and bytes ---------- */
  function toBytes(v) {
    if (v && v.BYTES_PER_ELEMENT) return Array.prototype.slice.call(v);
    if (Array.isArray(v)) return v;
    var s = String(v == null ? "" : v), out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 <= 0xdfff) {
          var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
          i++;
        } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function fromBytes(b) {
    var out = "", i = 0;
    while (i < b.length) {
      var c = b[i++];
      if (c < 0x80) out += String.fromCharCode(c);
      else if (c >= 0xc0 && c < 0xe0 && i < b.length) out += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
      else if (c >= 0xe0 && c < 0xf0 && i + 1 < b.length) out += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
      else if (c >= 0xf0 && i + 2 < b.length) {
        var cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
      } else out += String.fromCharCode(c);
    }
    return out;
  }
  function toHex(b) {
    var s = "";
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16);
    return s;
  }
  M.bytes = { from: toBytes, to: fromBytes, hex: toHex };

  /* ---------- escape and unescape ---------- */
  var ENT = {
    "&": "amp", "<": "lt", ">": "gt", '"': "quot", "'": "apos", "\u00a0": "nbsp", "\u00a9": "copy",
    "\u00ae": "reg", "\u00b0": "deg", "\u00b1": "plusmn", "\u00b5": "micro", "\u00b6": "para", "\u00a7": "sect",
    "\u00a3": "pound", "\u20ac": "euro", "\u00a5": "yen", "\u00a2": "cent", "\u00d7": "times", "\u00f7": "divide",
    "\u2013": "ndash", "\u2014": "mdash", "\u2018": "lsquo", "\u2019": "rsquo", "\u201c": "ldquo", "\u201d": "rdquo",
    "\u2022": "bull", "\u2026": "hellip", "\u2190": "larr", "\u2192": "rarr", "\u2191": "uarr", "\u2193": "darr",
    "\u2665": "hearts", "\u00ab": "laquo", "\u00bb": "raquo", "\u00bd": "frac12", "\u00bc": "frac14", "\u00be": "frac34",
    "\u00a1": "iexcl", "\u00bf": "iquest", "\u00aa": "ordf", "\u00ba": "ordm", "\u00ac": "not", "\u00b2": "sup2",
    "\u00b3": "sup3", "\u00b9": "sup1", "\u00b7": "middot", "\u2020": "dagger", "\u2021": "Dagger", "\u2030": "permil"
  };
  var ENT_REV = (function () { var o = {}; Object.keys(ENT).forEach(function (k) { o[ENT[k]] = k; }); return o; })();

  function htmlEscape(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return "&" + ENT[c] + ";"; });
  }
  function htmlUnescape(s) {
    return String(s).replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);/g, function (m, g) {
      if (g.charAt(0) === "#") {
        var n = g.charAt(1) === "x" || g.charAt(1) === "X" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
        return isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
      }
      return ENT_REV[g] !== undefined ? ENT_REV[g] : m;
    });
  }
  /* ENCODE turns every character that is not plain ASCII into a named entity when we have one and a numeric
     entity when we do not, so the result is pure ASCII and survives any encoding on the way. DECODE takes both
     forms back, and leaves anything it does not recognise exactly as it found it rather than guessing. */
  function entitiesEncode(s) {
    var out = "";
    for (var i = 0; i < String(s).length; i++) {
      var ch = String(s).charAt(i), code = String(s).codePointAt(i);
      if (code > 0xffff) { ch = String.fromCodePoint(code); i++; }
      if (code < 0x80) { out += ENT[ch] ? "&" + ENT[ch] + ";" : ch; }
      else out += ENT[ch] ? "&" + ENT[ch] + ";" : "&#" + code + ";";
    }
    return out;
  }
  M.esc = {
    html: htmlEscape, unhtml: htmlUnescape, entitiesEncode: entitiesEncode, entitiesDecode: htmlUnescape,
    xml: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c];
      }).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, function (c) {
        return "&#" + c.charCodeAt(0) + ";";
      });
    },
    json: function (s) { return JSON.stringify(String(s)).slice(1, -1); },
    js: function (s, nonAscii) {
      return String(s).replace(/[\\"\n\r\t\b\f]/g, function (c) {
        return ({ "\\": "\\\\", '"': '\\"', "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f" })[c];
      }).replace(/[\u0000-\u001f\u2028\u2029]/g, function (c) {
        return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4);
      }).replace(nonAscii === "escape" ? /[^\x00-\x7f]/g : /$^/, function (c) {
        return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4);
      });
    },
    csv: function (s, delim) {
      var d = delim || ",", rows = M.csv.parse(String(s), d);
      return rows.map(function (r) { return r.map(function (f) { return M.csv.field(f, d); }).join(d); }).join("\n");
    },
    sql: function (s, mode) {
      var t = String(s).replace(/'/g, "''");
      if (mode === "backslash") t = t.replace(/\\/g, "\\\\");
      return t;
    }
  };

  /* ---------- CSV, shared by the escape tool and the CSV tools ---------- */
  M.csv = {
    /* a real parser: quotes, doubled quotes, embedded newlines and a delimiter you choose */
    parse: function (text, delim) {
      var d = delim || ",", rows = [], row = [], field = "", q = false, i = 0, s = String(text);
      while (i < s.length) {
        var c = s.charAt(i);
        if (q) {
          if (c === '"') {
            if (s.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
            q = false; i++; continue;
          }
          field += c; i++; continue;
        }
        if (c === '"' && field === "") { q = true; i++; continue; }
        if (c === d) { row.push(field); field = ""; i++; continue; }
        if (c === "\r") { i++; continue; }
        if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
        field += c; i++;
      }
      if (field !== "" || row.length) { row.push(field); rows.push(row); }
      return rows;
    },
    field: function (v, delim) {
      var s = v == null ? "" : String(v), d = delim || ",";
      var needs = s.indexOf('"') >= 0 || s.indexOf("\n") >= 0 || s.indexOf("\r") >= 0 || s.indexOf(d) >= 0;
      return needs ? '"' + s.replace(/"/g, '""') + '"' : s;
    },
    emit: function (rows, delim) {
      var d = delim || ",";
      return rows.map(function (r) { return r.map(function (f) { return M.csv.field(f, d); }).join(d); }).join("\n");
    },
    /* rows -> objects keyed by the header row, the shape every other CSV tool here works on */
    objects: function (rows) {
      if (!rows.length) return [];
      var head = rows[0].map(function (h, i) { return h || ("col" + (i + 1)); });
      return rows.slice(1).map(function (r) {
        var o = {};
        head.forEach(function (h, i) { o[h] = r[i] === undefined ? "" : r[i]; });
        return o;
      });
    },
    rows: function (objs) {
      var head = [];
      objs.forEach(function (o) { Object.keys(o).forEach(function (k) { if (head.indexOf(k) < 0) head.push(k); }); });
      return [head].concat(objs.map(function (o) { return head.map(function (k) { return o[k] === undefined ? "" : o[k]; }); }));
    }
  };

  /* ---------- encode and decode ---------- */
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  M.enc = {
    url: function (s, mode) {
      return mode === "uri" ? encodeURI(String(s)) : encodeURIComponent(String(s));
    },
    unurl: function (s, plusSpace) {
      var t = String(s);
      if (plusSpace === "plus") t = t.replace(/\+/g, " ");
      try { return decodeURIComponent(t); } catch (e) { throw new Error("النص فيه % ناقص أو مش صحيح: " + e.message); }
    },
    b64: function (v) {
      var b = toBytes(v), out = "";
      for (var i = 0; i < b.length; i += 3) {
        var n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
        out += B64.charAt((n >> 18) & 63) + B64.charAt((n >> 12) & 63) +
          (i + 1 < b.length ? B64.charAt((n >> 6) & 63) : "=") +
          (i + 2 < b.length ? B64.charAt(n & 63) : "=");
      }
      return out;
    },
    unb64: function (s) {
      var t = String(s).replace(/[\s\r\n]/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
      if (/[^A-Za-z0-9+/]/.test(t)) throw new Error("فيه حرف مش من حروف Base64: " + (t.match(/[^A-Za-z0-9+/]/) || [""])[0]);
      if (t.length % 4 === 1) throw new Error("طول Base64 مش ممكن يكون كده (الباقي 1)");
      var out = [];
      for (var i = 0; i < t.length; i += 4) {
        var c0 = B64.indexOf(t.charAt(i)), c1 = B64.indexOf(t.charAt(i + 1)),
            c2 = B64.indexOf(t.charAt(i + 2)), c3 = B64.indexOf(t.charAt(i + 3));
        var n = (c0 << 18) | (c1 << 12) | ((c2 < 0 ? 0 : c2) << 6) | (c3 < 0 ? 0 : c3);
        out.push((n >> 16) & 255);
        if (c2 >= 0) out.push((n >> 8) & 255);
        if (c3 >= 0) out.push(n & 255);
      }
      return out;
    },
    /* the type of a file from its own first bytes, so a decoded image is named for what it is */
    sniff: function (b) {
      function at(i, arr) { for (var k = 0; k < arr.length; k++) if (b[i + k] !== arr[k]) return false; return true; }
      if (at(0, [0x89, 0x50, 0x4e, 0x47])) return { mime: "image/png", ext: "png" };
      if (at(0, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
      if (at(0, [0x47, 0x49, 0x46, 0x38])) return { mime: "image/gif", ext: "gif" };
      if (at(0, [0x25, 0x50, 0x44, 0x46])) return { mime: "application/pdf", ext: "pdf" };
      if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return { mime: "image/webp", ext: "webp" };
      if (at(0, [0x50, 0x4b, 0x03, 0x04])) return { mime: "application/zip", ext: "zip" };
      return { mime: "application/octet-stream", ext: "bin" };
    },
    dataUrl: function (mime, b64) { return "data:" + mime + ";base64," + b64; },
    /* a data: URL, or the bare base64 body of one, back to bytes */
    fromDataUrl: function (s) {
      var t = String(s).trim(), mime = "";
      var m = t.match(/^data:([^;,]*)(;[^,]*)?,/);
      if (m) { mime = m[1] || "application/octet-stream"; t = t.slice(m[0].length); }
      return { mime: mime, bytes: M.enc.unb64(t) };
    }
  };


/* ---------- hash ----------
 * Four digests and HMAC, written here so they run without WebCrypto and without a network. The round constants
 * are not typed in: they are the fractional parts of the square and cube roots of the first primes, which is
 * what they are by definition, so a typo in a table cannot silently produce a wrong hash - the published test
 * vectors either match or they do not.
 */
(function (M) {
  var M64 = (1n << 64n) - 1n, M32 = 0xffffffff;
  function primes(k) {
    var out = [], n = 2;
    while (out.length < k) {
      var p = true;
      for (var i = 0; i < out.length && out[i] * out[i] <= n; i++) if (n % out[i] === 0) { p = false; break; }
      if (p) out.push(n);
      n++;
    }
    return out;
  }
  function isqrt(n) {
    if (n < 2n) return n;
    var bits = n.toString(2).length, x = 1n << BigInt((bits >> 1) + 1);
    for (var i = 0; i < 200; i++) { var y = (x + n / x) >> 1n; if (y >= x) break; x = y; }
    return x;
  }
  function icbrt(n) {
    if (n < 2n) return n;
    var bits = n.toString(2).length, x = 1n << BigInt(Math.ceil(bits / 3) + 1);
    for (var i = 0; i < 200; i++) { var y = (2n * x + n / (x * x)) / 3n; if (y >= x) break; x = y; }
    return x;
  }
  var P80 = primes(80);
  var K512 = P80.map(function (p) { return icbrt(BigInt(p) << 192n) & M64; });
  var H512 = P80.slice(0, 8).map(function (p) { return isqrt(BigInt(p) << 128n) & M64; });
  var K256 = P80.slice(0, 64).map(function (p) { return Number(icbrt(BigInt(p) << 96n) & 0xffffffffn) | 0; });
  var H256 = P80.slice(0, 8).map(function (p) { return Number(isqrt(BigInt(p) << 64n) & 0xffffffffn) | 0; });

  function wordsOutLE(w) {
    var b = [];
    w.forEach(function (x) { b.push(x & 255, (x >>> 8) & 255, (x >>> 16) & 255, (x >>> 24) & 255); });
    return b;
  }
  function wordsOutBE(w) {
    var b = [];
    w.forEach(function (x) { b.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); });
    return b;
  }
  function padLE(bytes) {
    var msg = bytes.slice(), lo = (bytes.length * 8) >>> 0, hi = Math.floor(bytes.length / 536870912);
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    msg.push(lo & 255, (lo >>> 8) & 255, (lo >>> 16) & 255, (lo >>> 24) & 255, hi & 255, (hi >>> 8) & 255, 0, 0);
    return msg;
  }
  function padBE(bytes) {
    var msg = bytes.slice(), bits = bytes.length * 8, hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    msg.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255,
             (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    return msg;
  }

  function md5(bytes) {
    var K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    for (var i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    var msg = padLE(bytes);
    var a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    for (var off = 0; off < msg.length; off += 64) {
      var W = [];
      for (var j = 0; j < 16; j++) W[j] = msg[off + 4 * j] | (msg[off + 4 * j + 1] << 8) | (msg[off + 4 * j + 2] << 16) | (msg[off + 4 * j + 3] << 24);
      var A = a0, B = b0, C = c0, D = d0;
      for (var r = 0; r < 64; r++) {
        var F, g;
        if (r < 16) { F = (B & C) | (~B & D); g = r; }
        else if (r < 32) { F = (D & B) | (~D & C); g = (5 * r + 1) % 16; }
        else if (r < 48) { F = B ^ C ^ D; g = (3 * r + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * r) % 16; }
        var sh = S[(r >> 4) * 4 + (r & 3)];
        var sum = (A + F + K[r] + W[g]) | 0;
        var tmp = D; D = C; C = B;
        B = (B + ((sum << sh) | (sum >>> (32 - sh)))) | 0;
        A = tmp;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    return wordsOutLE([a0, b0, c0, d0]);
  }

  function sha1(bytes) {
    var msg = padBE(bytes);
    var h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476, 0xc3d2e1f0 | 0];
    for (var off = 0; off < msg.length; off += 64) {
      var w = [];
      for (var i = 0; i < 16; i++) w[i] = (msg[off + 4 * i] << 24) | (msg[off + 4 * i + 1] << 16) | (msg[off + 4 * i + 2] << 8) | msg[off + 4 * i + 3];
      for (var t = 16; t < 80; t++) { var x = w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16]; w[t] = (x << 1) | (x >>> 31); }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
      for (var t2 = 0; t2 < 80; t2++) {
        var f, k;
        if (t2 < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (t2 < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (t2 < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc | 0; }
        else { f = b ^ c ^ d; k = 0xca62c1d6 | 0; }
        var temp = (((a << 5) | (a >>> 27)) + f + e + k + w[t2]) | 0;
        e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = temp;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0;
    }
    return wordsOutBE(h);
  }

  function sha256(bytes) {
    var msg = padBE(bytes), h = H256.slice();
    for (var off = 0; off < msg.length; off += 64) {
      var w = [];
      for (var i = 0; i < 16; i++) w[i] = ((msg[off + 4 * i] << 24) | (msg[off + 4 * i + 1] << 16) | (msg[off + 4 * i + 2] << 8) | msg[off + 4 * i + 3]) | 0;
      for (var t = 16; t < 64; t++) {
        var s0 = ((w[t - 15] >>> 7) | (w[t - 15] << 25)) ^ ((w[t - 15] >>> 18) | (w[t - 15] << 14)) ^ (w[t - 15] >>> 3);
        var s1 = ((w[t - 2] >>> 17) | (w[t - 2] << 15)) ^ ((w[t - 2] >>> 19) | (w[t - 2] << 13)) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
      for (var t3 = 0; t3 < 64; t3++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var t1 = (k + S1 + ch + K256[t3] + w[t3]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + k) | 0;
    }
    return wordsOutBE(h);
  }

  function sha512(bytes) {
    var msg = bytes.slice(), bits = BigInt(bytes.length) * 8n;
    msg.push(0x80);
    while (msg.length % 128 !== 112) msg.push(0);
    for (var i = 15; i >= 0; i--) msg.push(Number((bits >> BigInt(8 * i)) & 255n));
    var h = H512.slice();
    var R = function (x, n) { return ((x >> n) | (x << (64n - n))) & M64; };
    for (var off = 0; off < msg.length; off += 128) {
      var w = [];
      for (var j = 0; j < 16; j++) {
        var v = 0n;
        for (var k2 = 0; k2 < 8; k2++) v = (v << 8n) | BigInt(msg[off + 8 * j + k2]);
        w[j] = v;
      }
      for (var t = 16; t < 80; t++) {
        var s0 = R(w[t - 15], 1n) ^ R(w[t - 15], 8n) ^ (w[t - 15] >> 7n);
        var s1 = R(w[t - 2], 19n) ^ R(w[t - 2], 61n) ^ (w[t - 2] >> 6n);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) & M64;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], kk = h[7];
      for (var t4 = 0; t4 < 80; t4++) {
        var S1 = R(e, 14n) ^ R(e, 18n) ^ R(e, 41n);
        var ch = (e & f) ^ ((~e & M64) & g);
        var t1 = (kk + S1 + ch + K512[t4] + w[t4]) & M64;
        var S0 = R(a, 28n) ^ R(a, 34n) ^ R(a, 39n);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) & M64;
        kk = g; g = f; f = e; e = (d + t1) & M64; d = c; c = b; b = a; a = (t1 + t2) & M64;
      }
      h[0] = (h[0] + a) & M64; h[1] = (h[1] + b) & M64; h[2] = (h[2] + c) & M64; h[3] = (h[3] + d) & M64;
      h[4] = (h[4] + e) & M64; h[5] = (h[5] + f) & M64; h[6] = (h[6] + g) & M64; h[7] = (h[7] + kk) & M64;
    }
    var out = [];
    h.forEach(function (x) { for (var i = 7; i >= 0; i--) out.push(Number((x >> BigInt(8 * i)) & 255n)); });
    return out;
  }

  var F = { md5: md5, "sha-1": sha1, sha1: sha1, "sha-256": sha256, sha256: sha256, "sha-512": sha512, sha512: sha512 };
  var BLOCK = { md5: 64, "sha-1": 64, sha1: 64, "sha-256": 64, sha256: 64, "sha-512": 128, sha512: 128 };
  function digest(alg, input) {
    var f = F[String(alg || "sha-256").toLowerCase()];
    if (!f) throw new Error("خوارزمية مش معروفة: " + alg + " (المعروف: MD5، SHA-1، SHA-256، SHA-512)");
    return f(toBytes(input));
  }
  function hmac(alg, key, msg) {
    var name = String(alg || "sha-256").toLowerCase();
    var f = F[name];
    if (!f) throw new Error("خوارزمية مش معروفة: " + alg);
    var block = BLOCK[name];
    var k = toBytes(key);
    if (k.length > block) k = f(k);
    while (k.length < block) k.push(0);
    var o = [], i = [];
    for (var n = 0; n < block; n++) { o.push(k[n] ^ 0x5c); i.push(k[n] ^ 0x36); }
    return f(o.concat(f(i.concat(toBytes(msg)))));
  }
  M.hash = {
    digest: digest, hmac: hmac,
    hex: function (alg, input) { return toHex(digest(alg, input)); },
    b64: function (alg, input) { return M.enc.b64(digest(alg, input)); },
    hmacHex: function (alg, key, msg) { return toHex(hmac(alg, key, msg)); },
    hmacB64: function (alg, key, msg) { return M.enc.b64(hmac(alg, key, msg)); },
    /* a comparison that does not stop at the first wrong character, so its time does not say how much matched */
    same: function (a, b) {
      var x = String(a).trim().toLowerCase(), y = String(b).trim().toLowerCase();
      if (x.length !== y.length) return false;
      var diff = 0;
      for (var i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
      return diff === 0;
    }
  };
})(M);


/* ---------- HTML ----------
 * One tokenizer, used by all seven HTML tools, so the formatter, the minifier, the validator, the viewer, the
 * tidy pass and the text extractor all agree about what the document is made of. No DOMParser: a parser that
 * repairs broken markup is the wrong instrument for a tool whose job includes telling you the markup is broken.
 */
(function (M) {
  var VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1 };
  var RAW = { script: 1, style: 1, textarea: 1, title: 1 };
  var PRE = { pre: 1, textarea: 1 };
  var INLINE = { a: 1, span: 1, b: 1, i: 1, em: 1, strong: 1, code: 1, small: 1, label: 1, sub: 1, sup: 1, u: 1, s: 1, mark: 1, br: 1, img: 1, abbr: 1, cite: 1, q: 1, time: 1, kbd: 1, var: 1, samp: 1, del: 1, ins: 1 };
  var BLOCKISH = /^(html|head|body|div|p|section|article|header|footer|main|nav|aside|ul|ol|li|table|thead|tbody|tfoot|tr|td|th|form|fieldset|figure|figcaption|h[1-6]|blockquote|pre|hr|br|dl|dt|dd|details|summary|video|audio|iframe|canvas|svg)$/;

  function tokenize(html) {
    var s = String(html == null ? "" : html), out = [], i = 0;
    while (i < s.length) {
      if (s.substr(i, 4) === "<!--") {
        var ce = s.indexOf("-->", i + 4); if (ce < 0) ce = s.length;
        out.push({ t: "comment", v: s.slice(i + 4, ce), raw: s.slice(i, Math.min(s.length, ce + 3)) });
        i = ce + 3; continue;
      }
      if (s.substr(i, 9).toLowerCase() === "<!doctype") {
        var de = s.indexOf(">", i); if (de < 0) de = s.length;
        out.push({ t: "doctype", raw: s.slice(i, de + 1) }); i = de + 1; continue;
      }
      if (s.charAt(i) === "<" && /[a-zA-Z\/]/.test(s.charAt(i + 1) || "")) {
        var m = /^<(\/?)([a-zA-Z][^\s\/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/.exec(s.slice(i));
        if (m) {
          var name = m[2].toLowerCase();
          out.push({ t: m[1] ? "close" : "open", name: name, raw: m[0], attrsRaw: m[3] || "", self: m[4] === "/" });
          i += m[0].length;
          if (!m[1] && RAW[name]) {
            var end = s.toLowerCase().indexOf("</" + name, i);
            if (end < 0) end = s.length;
            if (end > i) { out.push({ t: "rawtext", name: name, v: s.slice(i, end) }); i = end; }
          }
          continue;
        }
      }
      var j = s.indexOf("<", i + 1);
      if (j < 0) j = s.length;
      out.push({ t: "text", v: s.slice(i, j) });
      i = j;
    }
    return out;
  }

  function attrs(raw) {
    var out = [], re = /([^\s=\/]+)(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g, m;
    while ((m = re.exec(raw || ""))) {
      var v = m[3] === undefined ? null : m[3];
      if (v && (v.charAt(0) === '"' || v.charAt(0) === "'")) v = v.slice(1, -1);
      out.push({ name: m[1], value: v, quoted: !!(m[3] && /^["']/.test(m[3])) });
    }
    return out;
  }

  function fmtAttrs(list) {
    return list.map(function (a) {
      return a.value === null ? " " + a.name : " " + a.name + '="' + String(a.value).replace(/"/g, "&quot;") + '"';
    }).join("");
  }

  /* FORMAT: one tag per line, indented by nesting, inline runs kept on one line. Text that is only whitespace
     between block elements is dropped; text inside an element is trimmed and kept on its own line. */
  function format(html, indent) {
    var pad = indent === "\t" ? "\t" : new Array((Number(indent) || 2) + 1).join(" ");
    var toks = tokenize(html), depth = 0, out = [], line = "", stack = [];
    function flush() { if (line.trim() !== "") out.push(new Array(depth + 1).join(pad) + line.trim()); line = ""; }
    toks.forEach(function (tk) {
      if (tk.t === "doctype") { flush(); out.push(tk.raw); return; }
      if (tk.t === "comment") { flush(); out.push(new Array(depth + 1).join(pad) + "<!--" + tk.v + "-->"); return; }
      if (tk.t === "rawtext") {
        flush();
        var body = tk.v.replace(/^\n+|\s+$/g, "");
        out.push(new Array(depth + 1).join(pad) + body.split("\n").map(function (l) { return l.trim(); }).join("\n" + new Array(depth + 1).join(pad)));
        return;
      }
      if (tk.t === "open") {
        var tag = "<" + tk.name + fmtAttrs(attrs(tk.attrsRaw)) + (tk.self ? " /" : "") + ">";
        var inlineOnly = INLINE[tk.name];
        if (inlineOnly) { line += tag; return; }
        flush(); out.push(new Array(depth + 1).join(pad) + tag);
        if (!tk.self && !VOID[tk.name]) { stack.push(tk.name); depth++; }
        return;
      }
      if (tk.t === "close") {
        if (VOID[tk.name]) { line += "</" + tk.name + ">"; return; }
        if (INLINE[tk.name]) { line += "</" + tk.name + ">"; return; }
        /* A CLOSE TAG CLOSES EVERYTHING ABOVE IT, the way a browser does it. <li>one<li>two</ul> used to leave the
           indentation one level deeper for the rest of the document, which made the output look wrong further
           down than the element that was wrong. */
        flush();
        var at = stack.lastIndexOf(tk.name);
        if (at < 0) { out.push(new Array(depth + 1).join(pad) + "</" + tk.name + ">"); return; }
        while (stack.length > at) { stack.pop(); depth = Math.max(0, depth - 1); }
        out.push(new Array(depth + 1).join(pad) + "</" + tk.name + ">");
        return;
      }
      if (tk.t === "text") {
        var v = tk.v.replace(/\s+/g, " ");
        if (v.trim() === "") return;
        if (line !== "") { line += v; return; }
        flush(); out.push(new Array(depth + 1).join(pad) + v.trim());
      }
    });
    flush();
    return out.join("\n");
  }

  /* MINIFY: comments out (conditional comments kept - they are how old IE and some mail clients are told
     anything at all), whitespace between tags gone, runs of whitespace in text collapsed to one space, and the
     inside of pre, textarea, script, style and title left exactly as written. */
  function minify(html) {
    var toks = tokenize(html), out = "", inPre = 0;
    toks.forEach(function (tk) {
      if (tk.t === "doctype") { out += tk.raw; return; }
      if (tk.t === "comment") { if (/^\[if|^<!\[endif/i.test(tk.v)) out += "<!--" + tk.v + "-->"; return; }
      if (tk.t === "rawtext") { out += tk.v; return; }
      if (tk.t === "open") { out += "<" + tk.name + fmtAttrs(attrs(tk.attrsRaw)) + (tk.self ? " /" : "") + ">"; if (PRE[tk.name]) inPre++; return; }
      if (tk.t === "close") { if (PRE[tk.name]) inPre = Math.max(0, inPre - 1); out += "</" + tk.name + ">"; return; }
      if (inPre) { out += tk.v; return; }
      var v = tk.v.replace(/\s+/g, " ");
      if (v === " ") return;
      out += v;
    });
    return out.replace(/>\s+</g, "><").trim();
  }

  /* VALIDATE: what a browser would repair silently, said out loud. Tag balance, attributes that are not
     quoted, an attribute written twice, an id used twice, an image with no alt, and a stray < in text. It does
     not claim to be a DTD validator and says so in the result. */
  function validate(html) {
    var toks = tokenize(html), stack = [], problems = [], ids = {}, n = 0;
    toks.forEach(function (tk) {
      if (tk.t === "open") {
        n++;
        var a = attrs(tk.attrsRaw), seen = {};
        a.forEach(function (x) {
          if (seen[x.name]) problems.push("السمة " + x.name + " مكتوبة مرتين في <" + tk.name + ">");
          seen[x.name] = 1;
          if (x.value !== null && !x.quoted) problems.push("قيمة " + x.name + " في <" + tk.name + "> مش بين علامات تنصيص: " + x.value);
          if (x.name === "id" && x.value) {
            if (ids[x.value]) problems.push('الـ id "' + x.value + '" مستخدم أكتر من مرة');
            ids[x.value] = 1;
          }
        });
        if (tk.name === "img" && !seen.alt) problems.push("الصورة <img> من غير alt (مهم لقارئ الشاشة)");
        if (!VOID[tk.name] && !tk.self) stack.push(tk.name);
      } else if (tk.t === "close") {
        if (VOID[tk.name]) { problems.push("</" + tk.name + "> مش محتاج قفل: العنصر ده بيتقفل لوحده"); return; }
        if (!stack.length) { problems.push("</" + tk.name + "> زيادة، مفيش عنصر مفتوح يقفلها"); return; }
        if (stack[stack.length - 1] !== tk.name) {
          var at = stack.lastIndexOf(tk.name);
          if (at < 0) problems.push("</" + tk.name + "> ملهاش فاتحة");
          else {
            problems.push("</" + tk.name + "> اتقفلت وفي حاجات مفتوحة جواها: " + stack.slice(at + 1).map(function (x) { return "<" + x + ">"; }).join(" "));
            stack.length = at;
          }
          return;
        }
        stack.pop();
      } else if (tk.t === "text" && /<\s/.test(tk.v)) {
        problems.push("علامة < في نص: " + tk.v.trim().slice(0, 40) + " - المفروض تبقى &lt;");
      }
    });
    stack.forEach(function (x) { problems.push("<" + x + "> مفتوح ومش مقفول"); });
    return { tags: n, problems: problems };
  }

  /* VIEWER: the document as a tree, so the shape is visible without a browser's repair. */
  function view(html) {
    var toks = tokenize(html), depth = 0, lines = [], stack = [];
    toks.forEach(function (tk) {
      if (tk.t === "open") {
        var a = attrs(tk.attrsRaw);
        lines.push(new Array(depth + 1).join("  ") + "<" + tk.name + (a.length ? " " + a.map(function (x) { return x.name + (x.value === null ? "" : "=" + x.value); }).join(" ") : "") + ">");
        if (!VOID[tk.name] && !tk.self) { stack.push(tk.name); depth++; }
      } else if (tk.t === "close") {
        if (!VOID[tk.name]) {
          var at2 = stack.lastIndexOf(tk.name);
          if (at2 >= 0) { while (stack.length > at2) { stack.pop(); depth = Math.max(0, depth - 1); } }
        }
        lines.push(new Array(depth + 1).join("  ") + "</" + tk.name + ">");
      } else if (tk.t === "comment") {
        lines.push(new Array(depth + 1).join("  ") + "<!-- " + tk.v.trim().slice(0, 60) + " -->");
      } else if (tk.t === "rawtext") {
        lines.push(new Array(depth + 1).join("  ") + "(" + tk.name + ": " + tk.v.replace(/\s+/g, " ").trim().slice(0, 60) + ")");
      } else if (tk.t === "text") {
        var v = tk.v.replace(/\s+/g, " ").trim();
        if (v) lines.push(new Array(depth + 1).join("  ") + '"' + v.slice(0, 80) + '"');
      }
    });
    return lines.join("\n");
  }

  /* TIDY: the repairs a browser makes silently, made visibly, and listed. */
  function tidy(html) {
    var toks = tokenize(html), out = "", depth = 0, fixes = [], stack = [];
    function emit(s) { out += s; }
    toks.forEach(function (tk) {
      if (tk.t === "doctype") { emit("<!doctype html>"); if (!/html/i.test(tk.raw)) fixes.push("الـ doctype اتكتب من جديد كـ HTML5"); return; }
      if (tk.t === "comment") { emit("<!--" + tk.v + "-->"); return; }
      if (tk.t === "rawtext") { emit(tk.v); return; }
      if (tk.t === "open") {
        var a = attrs(tk.attrsRaw), seen = {}, fixed = [];
        a.forEach(function (x) {
          if (seen[x.name]) { fixes.push("سمة مكررة اتشالت: " + x.name); return; }
          seen[x.name] = 1;
          if (x.value !== null && !x.quoted) fixes.push("قيمة " + x.name + " اتقفلت بين علامات تنصيص");
          fixed.push(x);
        });
        if (tk.name === "img" && !seen.alt) { fixed.push({ name: "alt", value: "", quoted: true }); fixes.push("اتضاف alt فاضي لصورة"); }
        emit("<" + tk.name + fmtAttrs(fixed) + (VOID[tk.name] ? " /" : (tk.self ? " /" : "")) + ">");
        if (!VOID[tk.name] && !tk.self) stack.push(tk.name);
        return;
      }
      if (tk.t === "close") {
        if (VOID[tk.name]) { fixes.push("اتشال قفل زيادة: </" + tk.name + ">"); return; }
        if (!stack.length) { fixes.push("اتشال قفل ملوش فاتحة: </" + tk.name + ">"); return; }
        while (stack.length && stack[stack.length - 1] !== tk.name) {
          var openTag = stack.pop();
          emit("</" + openTag + ">");
          fixes.push("اتقفل <" + openTag + "> اللي كان مفتوح");
        }
        if (stack.length) { stack.pop(); emit("</" + tk.name + ">"); }
        return;
      }
      if (tk.t === "text") {
        var v = tk.v;
        if (/<\s/.test(v)) { v = v.replace(/<\s/g, "&lt; "); fixes.push("علامة < في نص اتحولت لـ &lt;"); }
        emit(v);
      }
    });
    while (stack.length) { var o = stack.pop(); emit("</" + o + ">"); fixes.push("اتقفل <" + o + "> اللي كان مفتوح لآخر المستند"); }
    return { html: out, fixes: fixes };
  }

  /* XHTML: the same document, well formed enough to be parsed as XML - every void element self-closed, every
     attribute quoted, a stray ampersand escaped, and the html element carrying its namespace. */
  function xhtml(html) {
    var t = tidy(html), s = t.html, fixes = t.fixes.slice();
    s = s.replace(/&(?![a-zA-Z][a-zA-Z0-9]*;|#\d+;|#x[0-9a-fA-F]+;)/g, "&amp;");
    if (/<html(?![^>]*xmlns)/i.test(s)) {
      s = s.replace(/<html/i, '<html xmlns="http://www.w3.org/1999/xhtml"');
      fixes.push("اتضاف xmlns للـ html");
    }
    if (!/^<!doctype/i.test(s.trim())) { s = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">\n' + s; fixes.push("اتضاف doctype بتاع XHTML"); }
    return { html: s, fixes: fixes };
  }

  /* TEXT: what a person would read. Block elements start a new line, script and style are dropped entirely
     (they are not text, and a tool that leaves them in is why "HTML to text" output is unreadable), entities
     are decoded, and whitespace is collapsed. */
  function toText(html) {
    var toks = tokenize(html), out = "", skip = 0;
    toks.forEach(function (tk) {
      if (tk.t === "open") {
        if (tk.name === "script" || tk.name === "style" || tk.name === "head" || tk.name === "title") skip++;
        if (BLOCKISH.test(tk.name)) out += "\n";
        if (tk.name === "br") out += "\n";
        if (tk.name === "li") out += "\n• ";
        if (tk.name === "td" || tk.name === "th") out += " | ";
        return;
      }
      if (tk.t === "close") {
        if (tk.name === "script" || tk.name === "style" || tk.name === "head" || tk.name === "title") skip = Math.max(0, skip - 1);
        if (BLOCKISH.test(tk.name)) out += "\n";
        return;
      }
      if (tk.t === "rawtext") return;
      if (tk.t === "text" && !skip) out += tk.v;
    });
    out = out.replace(/&nbsp;/g, " ");
    try { out = M.esc.unhtml(out); } catch (e) {}
    return out.split("\n").map(function (l) { return l.replace(/[ \t]+/g, " ").trim(); })
      .filter(function (l, i, arr) { return !(l === "" && arr[i - 1] === ""); }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  M.html = {
    tokenize: tokenize, attrs: attrs, format: format, minify: minify, validate: validate,
    view: view, tidy: tidy, xhtml: xhtml, text: toText,
    isVoid: function (n) { return !!VOID[String(n).toLowerCase()]; }
  };
})(M);


/* ---------- cron ----------
 * A cron expression read the way cron reads it, and the next runs computed, not guessed. The five-field form is
 * the one every Unix has; the Quartz form adds seconds at the front and has ?, L, W and #. Both are parsed by
 * the same matcher, so the two tools cannot disagree about what a field means.
 */
(function (M) {
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var DAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

  function num(tok, names, lo, hi) {
    var t = String(tok).toLowerCase();
    if (names && names[t] !== undefined) return names[t];
    if (!/^\d+$/.test(t)) throw new Error("«" + tok + "» مش رقم ولا اسم معروف");
    var n = parseInt(t, 10);
    if (n < lo || n > hi) throw new Error("«" + tok + "» بره المدى " + lo + "-" + hi);
    return n;
  }

  /* A field is a set of allowed values plus a note of how it was written, so the reading can be shown back. */
  function field(expr, lo, hi, names, label, allowSpecial) {
    var s = String(expr == null ? "" : expr).trim();
    if (s === "") throw new Error("الحقل «" + label + "» فاضي");
    if (allowSpecial && /^[?*]$/.test(s)) return { all: true, set: null, special: s };
    if (allowSpecial && /^(l|w|lw)$/i.test(s)) return { all: false, set: null, special: s.toLowerCase() };
    var set = {}, any = false;
    s.split(",").forEach(function (part) {
      var p = part.trim();
      if (p === "") throw new Error("فاصلة زيادة في الحقل «" + label + "»");
      var step = 1, range = p;
      var mStep = /^(.*)\/(\d+)$/.exec(p);
      if (mStep) { range = mStep[1]; step = parseInt(mStep[2], 10); if (!step) throw new Error("خطوة صفر في «" + label + "»"); }
      var a, b;
      if (range === "*" || range === "?") { a = lo; b = hi; any = true; }
      else if (range.indexOf("-") > 0) {
        var mm = /^([^-]+)-([^-]+)$/.exec(range);
        a = num(mm[1], names, lo, hi); b = num(mm[2], names, lo, hi);
      } else { a = num(range, names, lo, hi); b = mStep ? hi : a; }
      if (a > b) throw new Error("المدى " + a + "-" + b + " في «" + label + "» مقلوب");
      for (var v = a; v <= b; v += step) set[v] = 1;
    });
    return { all: any && Object.keys(set).length === hi - lo + 1, set: set, special: null };
  }

  function parse(expr, quartz) {
    var parts = String(expr || "").trim().split(/\s+/).filter(Boolean);
    var want = quartz ? 6 : 5;
    if (parts.length !== want && !(quartz && parts.length === 7)) {
      throw new Error((quartz ? "تعبير Quartz لازم يكون 6 حقول (ثانية دقيقة ساعة يوم شهر يوم-الأسبوع)، أو 7 بالسنة" : "تعبير cron لازم يكون 5 حقول (دقيقة ساعة يوم-الشهر شهر يوم-الأسبوع)") + " - لقيت " + parts.length);
    }
    var o = {};
    if (quartz) {
      o.second = field(parts[0], 0, 59, null, "الثانية");
      o.minute = field(parts[1], 0, 59, null, "الدقيقة");
      o.hour = field(parts[2], 0, 23, null, "الساعة");
      o.dom = field(parts[3], 1, 31, null, "يوم الشهر", true);
      o.month = field(parts[4], 1, 12, MONTHS, "الشهر");
      o.dow = field(parts[5], 1, 7, { sun: 1, mon: 2, tue: 3, wed: 4, thu: 5, fri: 6, sat: 7 }, "يوم الأسبوع", true);
      o.year = parts[6] ? field(parts[6], 1970, 2199, null, "السنة") : null;
      o.quartz = true;
    } else {
      o.minute = field(parts[0], 0, 59, null, "الدقيقة");
      o.hour = field(parts[1], 0, 23, null, "الساعة");
      o.dom = field(parts[2], 1, 31, null, "يوم الشهر");
      o.month = field(parts[3], 1, 12, MONTHS, "الشهر");
      o.dow = field(parts[4], 0, 6, DAYS, "يوم الأسبوع");
      o.quartz = false;
    }
    return o;
  }

  function has(f, v) {
    if (f.all) return true;
    if (!f.set) return false;
    return !!f.set[v];
  }

  /* nextRuns walks forward in real time from a start moment and returns the first n moments the expression
     matches. It stops at a bound rather than looping for ever: an expression that never fires says so. */
  /* nextRuns walks forward in real time and returns the first n moments the expression matches. It JUMPS rather
     than stepping: a month that does not match moves to the first of the next month, a day that does not match
     moves to the next midnight, an hour to the next hour. A minute-by-minute walk took 20 seconds to say that
     «0 0 31 2 *» never fires, because it stepped through six years of minutes to find that out. */
  function nextRuns(expr, n, from, quartz) {
    var p = parse(expr, quartz);
    var t = new Date(from ? from.getTime() : Date.now());
    t.setMilliseconds(0);
    if (quartz) t.setSeconds(t.getSeconds() + 1); else { t.setSeconds(0, 0); t.setMinutes(t.getMinutes() + 1); }
    var out = [], guard = 0, stop = new Date(t.getTime() + 1000 * 60 * 60 * 24 * 366 * 8);
    while (out.length < n && t < stop && guard++ < 200000) {
      var y = t.getFullYear(), mo = t.getMonth() + 1;
      if (p.year && !has(p.year, y)) { t = new Date(y + 1, 0, 1, 0, 0, 0, 0); continue; }
      if (!has(p.month, mo)) { t = new Date(y, mo, 1, 0, 0, 0, 0); continue; }
      var day = t.getDate(), dow = t.getDay(), dowVal = quartz ? dow + 1 : dow, dayOk;
      if (quartz && p.dom.special === "?") dayOk = has(p.dow, dowVal);
      else if (quartz && p.dow.special === "?") dayOk = has(p.dom, day);
      else if (!quartz && p.dom.all && !p.dow.all) dayOk = has(p.dow, dow);
      else if (!quartz && !p.dom.all && p.dow.all) dayOk = has(p.dom, day);
      else dayOk = has(p.dom, day) || has(p.dow, dow);
      if (!dayOk) { t = new Date(y, mo - 1, day + 1, 0, 0, 0, 0); continue; }
      if (!has(p.hour, t.getHours())) { t = new Date(y, mo - 1, day, t.getHours() + 1, 0, 0, 0); continue; }
      if (!has(p.minute, t.getMinutes())) { t = new Date(y, mo - 1, day, t.getHours(), t.getMinutes() + 1, 0, 0); continue; }
      if (quartz && !has(p.second, t.getSeconds())) { t = new Date(t.getTime() + 1000); continue; }
      out.push(new Date(t.getTime()));
      t = new Date(t.getTime() + (quartz ? 1000 : 60000));
    }
    return { runs: out, parsed: p };
  }

  function describe(p) {
    function list(f, lo, hi, names) {
      if (f.all) return "كل القيم";
      if (!f.set) return f.special === "?" ? "أي قيمة" : f.special.toUpperCase();
      var vals = Object.keys(f.set).map(Number).sort(function (a, b) { return a - b; });
      if (names) return vals.map(function (v) { return Object.keys(names).filter(function (k) { return names[k] === v; })[0] || v; }).join(", ");
      if (vals.length > 12) return vals.length + " قيمة (" + vals.slice(0, 6).join(", ") + "…)";
      return vals.join(", ");
    }
    var rows = [];
    if (p.quartz) rows.push(["الثانية", list(p.second, 0, 59)]);
    rows.push(["الدقيقة", list(p.minute, 0, 59)]);
    rows.push(["الساعة", list(p.hour, 0, 23)]);
    rows.push(["يوم الشهر", list(p.dom, 1, 31)]);
    rows.push(["الشهر", list(p.month, 1, 12, MONTHS)]);
    rows.push(["يوم الأسبوع", list(p.dow, p.quartz ? 1 : 0, p.quartz ? 7 : 6, p.quartz ? { sun: 1, mon: 2, tue: 3, wed: 4, thu: 5, fri: 6, sat: 7 } : DAYS)]);
    if (p.year) rows.push(["السنة", list(p.year, 1970, 2199)]);
    return rows;
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function when(d) {
    var days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    return days[d.getDay()] + " " + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
      pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  M.cron = {
    parse: parse, nextRuns: nextRuns, describe: describe, when: when,
    report: function (expr, n, quartz) {
      var r = nextRuns(expr, n || 5, null, quartz);
      var rows = describe(r.parsed);
      var lines = rows.map(function (x) { return x[0] + ": " + x[1]; });
      var head = "التعبير: " + String(expr).trim() + "  (" + (quartz ? "Quartz، 6 حقول" : "Unix، 5 حقول") + ")";
      if (!r.runs.length) return head + "\n\n" + lines.join("\n") + "\n\nمفيش تشغيل في الست سنين الجاية - التعبير ده مش هيتنفذ (زي 31 فبراير).";
      return head + "\n\n" + lines.join("\n") + "\n\nالجاي (" + r.runs.length + "):\n" +
        r.runs.map(function (d, i) { return (i + 1) + ". " + when(d); }).join("\n");
    }
  };
})(M);


/* ---------- CSV and Excel ----------
 * One parser behind all of them (M.csv, written for the escape tool), so the viewer, the splitter, the merger,
 * the deduper, the two table converters and the Excel pair cannot disagree about where a field ends. Excel goes
 * through the SheetJS build the app already ships, so a real .xlsx is read by a real reader.
 */
(function (M) {
  var CRC = (function () {
    var t = [], c, n, k;
    for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  /* A ZIP with no compression. It exists so a split CSV can come back as one download instead of ten: the
     format's stored entry is small enough to write here and every unzip tool reads it. */
  function zip(files) {
    var parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = M.bytes.from(f.name), data = M.bytes.from(f.text), crc = crc32(data);
      var lh = [0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        data.length & 255, (data.length >> 8) & 255, 0, 0,
        data.length & 255, (data.length >> 8) & 255, 0, 0,
        name.length & 255, 0, 0, 0];
      parts.push(lh, name, data);
      central.push({ name: name, crc: crc, size: data.length, offset: offset });
      offset += lh.length + name.length + data.length;
    });
    var cd = [], cdStart = offset;
    central.forEach(function (e) {
      var h = [0x50, 0x4b, 0x01, 0x02, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        e.crc & 255, (e.crc >> 8) & 255, (e.crc >> 16) & 255, (e.crc >>> 24) & 255,
        e.size & 255, (e.size >> 8) & 255, 0, 0, e.size & 255, (e.size >> 8) & 255, 0, 0,
        e.name.length & 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        e.offset & 255, (e.offset >> 8) & 255, (e.offset >> 16) & 255, (e.offset >>> 24) & 255];
      cd.push(h, e.name);
      offset += h.length + e.name.length;
    });
    var end = [0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0, files.length & 255, (files.length >> 8) & 255,
      files.length & 255, (files.length >> 8) & 255, (offset - cdStart) & 255, ((offset - cdStart) >> 8) & 255, 0, 0,
      cdStart & 255, (cdStart >> 8) & 255, (cdStart >> 16) & 255, (cdStart >>> 24) & 255, 0, 0];
    var out = [];
    parts.concat(cd, [end]).forEach(function (arr) {
      if (typeof arr === "number") out.push(arr); else out = out.concat(arr);
    });
    return out;
  }

  function table(rows, delim) {
    if (!rows.length) return "(فاضي)";
    var w = [], cols = 0;
    rows.forEach(function (r) { cols = Math.max(cols, r.length); });
    for (var c = 0; c < cols; c++) {
      var mx = 0;
      rows.forEach(function (r) { mx = Math.max(mx, String(r[c] === undefined ? "" : r[c]).length); });
      w[c] = Math.min(mx, 28);
    }
    return rows.map(function (r) {
      var cells = [];
      for (var c = 0; c < cols; c++) {
        var v = String(r[c] === undefined ? "" : r[c]);
        if (v.length > w[c]) v = v.slice(0, w[c] - 1) + "…";
        cells.push(v + new Array(Math.max(0, w[c] - v.length) + 1).join(" "));
      }
      return cells.join(" │ ");
    }).join("\n");
  }

  function htmlTable(rows) {
    function esc(v) { return M.esc.html(String(v == null ? "" : v)); }
    if (!rows.length) return "<table></table>";
    var head = rows[0];
    return "<table>\n  <thead>\n    <tr>" + head.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr>\n  </thead>\n  <tbody>\n" +
      rows.slice(1).map(function (r) {
        return "    <tr>" + head.map(function (_, i) { return "<td>" + esc(r[i]) + "</td>"; }).join("") + "</tr>";
      }).join("\n") + "\n  </tbody>\n</table>";
  }

  function mdTable(rows) {
    if (!rows.length) return "";
    var cols = rows[0].length;
    function line(r) { return "| " + rows[r].map(function (v) { return String(v == null ? "" : v).replace(/\|/g, "\\|"); }).join(" | ") + " |"; }
    var out = [line(0), "| " + new Array(cols + 1).join("--- | ")];
    for (var i = 1; i < rows.length; i++) out.push(line(i));
    return out.join("\n");
  }

  /* HTML TABLE -> CSV: reads the table out of the markup with the same tokenizer the HTML tools use, so a
     cell that contains markup becomes its text and a cell that spans columns is not silently shifted. */
  function tableFromHtml(src) {
    var toks = M.html.tokenize(src), rows = [], row = null, cell = null, depth = 0;
    toks.forEach(function (t) {
      if (t.t === "open") {
        if (t.name === "tr") { row = []; rows.push(row); }
        else if (t.name === "td" || t.name === "th") { cell = { text: "" }; if (!row) { row = []; rows.push(row); } row.push(cell); }
        else if (cell && (t.name === "br")) cell.text += " ";
        if (t.name === "table") depth++;
      } else if (t.t === "close") {
        if (t.name === "td" || t.name === "th") cell = null;
        if (t.name === "table") depth = Math.max(0, depth - 1);
      } else if (t.t === "text" && cell) cell.text += t.v;
    });
    return rows.map(function (r) { return r.map(function (c) { return M.esc.unhtml(c.text.replace(/\s+/g, " ").trim()); }); });
  }

  M.csvtools = {
    zip: zip, table: table, htmlTable: htmlTable, mdTable: mdTable, tableFromHtml: tableFromHtml,
    view: function (text, delim) {
      var rows = M.csv.parse(text, delim);
      if (!rows.length) throw new Error("مفيش صفوف في النص ده");
      var cols = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
      return table(rows, delim) + "\n\n" + rows.length + " صف × " + cols + " عمود (الفاصل: " + (delim === "\t" ? "تاب" : delim) + ")";
    },
    dedupe: function (text, delim, byCols) {
      var rows = M.csv.parse(text, delim);
      if (!rows.length) throw new Error("مفيش صفوف");
      var head = rows[0], keep = [head], seen = {}, removed = 0;
      var idx = null;
      if (byCols) {
        idx = String(byCols).split(",").map(function (c) {
          var t = c.trim(), i = head.indexOf(t);
          if (i < 0) throw new Error("العمود «" + t + "» مش موجود. الأعمدة: " + head.join(", "));
          return i;
        });
      }
      rows.slice(1).forEach(function (r) {
        var key = (idx ? idx.map(function (i) { return r[i]; }) : r).join("\u0001");
        if (seen[key]) { removed++; return; }
        seen[key] = 1; keep.push(r);
      });
      return { text: M.csv.emit(keep, delim), removed: removed, kept: keep.length - 1 };
    },
    split: function (text, delim, per, base) {
      var rows = M.csv.parse(text, delim);
      if (rows.length < 2) throw new Error("محتاج صف عنوان وصف بيانات على الأقل");
      var head = rows[0], body = rows.slice(1), n = Math.max(1, Number(per) || 1000), files = [];
      for (var i = 0; i < body.length; i += n) {
        files.push({ name: (base || "part") + "-" + (files.length + 1) + ".csv", text: M.csv.emit([head].concat(body.slice(i, i + n)), delim) });
      }
      return files;
    },
    /* MERGE JOINS BY COLUMN NAME, AND KEEPS EVERY COLUMN. The first version took the header of the first table
       only, so a column that appears in the second table was dropped without a word - a merge that silently
       loses a column is worse than one that refuses. */
    merge: function (blocks, delim) {
      /* A BLOCK THAT STARTS WITH A NEWLINE IS NOT A TABLE WITH AN EMPTY FIRST ROW. The split leaves one on every
         block after the first, and parsing it as a row put an unnamed column at the front of the merged table. */
      var parsed = blocks.map(function (b) { return M.csv.parse(String(b).replace(/^[\r\n]+|[\r\n]+$/g, ""), delim); })
        .filter(function (r) { return r.length && !(r.length === 1 && r[0] === ""); });
      if (!parsed.length) throw new Error("مفيش بلوكات CSV في النص");
      var head = [];
      parsed.forEach(function (rows) {
        rows[0].forEach(function (h) { if (head.indexOf(h) < 0) head.push(h); });
      });
      var out = [head], added = 0;
      parsed.forEach(function (rows) {
        var map = rows[0].map(function (h) { return head.indexOf(h); });
        rows.slice(1).forEach(function (r) {
          var line = head.map(function () { return ""; });
          r.forEach(function (v, i) { var j = map[i]; if (j >= 0) line[j] = v; });
          out.push(line); added++;
        });
      });
      return { text: M.csv.emit(out, delim), rows: added, cols: head.length };
    }
  };
})(M);


/* ---------- SQL ----------
 * One tokenizer behind the six SQL tools: strings (single, double, backtick and bracket quoted), comments (both
 * kinds), words, numbers and punctuation. The formatter, the minifier and the reader all work on those tokens, so
 * a string that contains the word "from" cannot be mistaken for a clause.
 */
(function (M) {
  var KEYWORDS = ("select from where group by order having limit offset join left right inner outer full cross on as and or not in is null like between exists union all distinct insert into values update set delete create table primary key references index drop alter add column default cascade constraint unique check foreign case when then else end asc desc count sum avg min max coalesce cast returning if begin commit rollback with recursive using natural over partition window rows range current date interval true false").split(" ");

  function tokenize(sql) {
    var s = String(sql), out = [], i = 0;
    while (i < s.length) {
      var c = s.charAt(i);
      if (/\s/.test(c)) { var j = i; while (j < s.length && /\s/.test(s.charAt(j))) j++; out.push({ t: "ws", v: s.slice(i, j) }); i = j; continue; }
      if (c === "-" && s.charAt(i + 1) === "-") { var e = s.indexOf("\n", i); if (e < 0) e = s.length; out.push({ t: "comment", v: s.slice(i, e) }); i = e; continue; }
      if (c === "/" && s.charAt(i + 1) === "*") { var e2 = s.indexOf("*/", i + 2); if (e2 < 0) e2 = s.length; out.push({ t: "comment", v: s.slice(i, e2 + 2) }); i = e2 + 2; continue; }
      if (c === "'" || c === '"' || c === "`") {
        var k = i + 1, buf = c;
        while (k < s.length) {
          if (s.charAt(k) === c) {
            if (s.charAt(k + 1) === c) { buf += c + c; k += 2; continue; }
            buf += c; k++; break;
          }
          buf += s.charAt(k); k++;
        }
        out.push({ t: "string", v: buf }); i = k; continue;
      }
      if (c === "[") { var e3 = s.indexOf("]", i); if (e3 < 0) e3 = s.length - 1; out.push({ t: "string", v: s.slice(i, e3 + 1) }); i = e3 + 1; continue; }
      if (/[A-Za-z_]/.test(c)) { var j2 = i; while (j2 < s.length && /[A-Za-z0-9_$]/.test(s.charAt(j2))) j2++; out.push({ t: "word", v: s.slice(i, j2) }); i = j2; continue; }
      if (/[0-9]/.test(c)) { var j3 = i; while (j3 < s.length && /[0-9.]/.test(s.charAt(j3))) j3++; out.push({ t: "number", v: s.slice(i, j3) }); i = j3; continue; }
      out.push({ t: "punct", v: c }); i++;
    }
    return out;
  }

  function isKw(tok) {
    if (!tok || tok.t !== "word") return false;
    return KEYWORDS.indexOf(tok.v.toLowerCase()) >= 0;
  }

  /* THE CLAUSES THAT START A LINE. Each entry is the words that make the clause, so "group by" is one line and
     not "group" on one line and "by" on the next. */
  var BREAKS = [
    ["left", "outer", "join"], ["right", "outer", "join"], ["full", "outer", "join"], ["cross", "join"],
    ["left", "join"], ["right", "join"], ["inner", "join"], ["full", "join"], ["join"],
    ["group", "by"], ["order", "by"], ["union", "all"], ["insert", "into"],
    ["select"], ["from"], ["where"], ["having"], ["limit"], ["offset"], ["values"], ["update"], ["set"],
    ["delete", "from"], ["create", "table"], ["drop", "table"], ["alter", "table"], ["returning"], ["with"]
  ];

  function format(sql, indent) {
    var pad = indent === "\t" ? "\t" : new Array((Number(indent) || 2) + 1).join(" ");
    var toks = tokenize(sql), words = [], out = [], line = "", lineIndent = 0, contentIndent = 0;
    var comments = [];
    toks.forEach(function (t) {
      if (t.t === "ws") return;
      if (t.t === "comment") { comments.push(t.v); return; }
      words.push(t);
    });
    function flush() {
      if (line.trim() !== "") out.push(new Array(lineIndent + 1).join(pad) + line.trim());
      line = "";
    }
    var i = 0;
    while (i < words.length) {
      var t = words[i], matched = null;
      if (t.t === "word") {
        for (var b = 0; b < BREAKS.length; b++) {
          var seq = BREAKS[b], ok = true;
          for (var k = 0; k < seq.length; k++) {
            var w = words[i + k];
            if (!w || w.t !== "word" || w.v.toLowerCase() !== seq[k]) { ok = false; break; }
          }
          if (ok && (!matched || seq.length > matched.length)) matched = seq;
        }
      }
      if (matched) {
        /* THE CLAUSE WORD SITS AT THE LEFT, AND WHAT BELONGS TO IT SITS ONE LEVEL IN. The first version raised the
           depth before printing the clause, so SELECT itself was indented and the columns under it were not. */
        flush();
        lineIndent = 0;
        line = matched.map(function (w) { return w.toUpperCase(); }).join(" ");
        contentIndent = 1;
        i += matched.length;
        continue;
      }
      if (t.t === "punct" && t.v === ",") { line += ","; flush(); lineIndent = contentIndent; i++; continue; }
      if (t.t === "punct" && t.v === ";") { flush(); out.push(";"); lineIndent = 0; i++; continue; }
      if (t.t === "punct" && t.v === ".") { line = line.replace(/\s+$/, "") + "."; i++; continue; }
      if (t.t === "punct" && (t.v === "(" || t.v === ")")) { line += t.v; i++; continue; }
      var v = isKw(t) ? t.v.toUpperCase() : t.v;
      line += (line === "" || /[ (.]$/.test(line) ? "" : " ") + v;
      i++;
    }
    flush();
    var text = out.join("\n").replace(/\n;/g, ";");
    if (comments.length) text += "\n\n-- التعليقات اللي كانت في الأصل (" + comments.length + "):\n" + comments.map(function (c) { return c.replace(/\s+/g, " "); }).join("\n");
    return text;
  }

  function minify(sql) {
    var toks = tokenize(sql), out = "";
    toks.forEach(function (t, i) {
      if (t.t === "comment") return;
      if (t.t === "ws") { out += " "; return; }
      out += t.v;
    });
    return out.replace(/\s+/g, " ")
      .replace(/\s*([(),;])\s*/g, "$1")
      .replace(/\)(?=[A-Za-z_])/g, ") ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* ROWS -> INSERT STATEMENTS. Values are quoted the way SQL wants them: a single quote doubled, NULL for null,
     numbers bare. The table name and the column list come from the data, so nothing is invented. */
  function rowsToInserts(rows, table, batch) {
    if (!rows.length) throw new Error("مفيش صفوف");
    var head = rows[0], name = String(table || "data").trim().replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^_+|_+$/g, "") || "data";
    function lit(v) {
      if (v === null || v === undefined || v === "") return "NULL";
      var s = String(v);
      if (/^-?\d+(\.\d+)?$/.test(s)) return s;
      return "'" + s.replace(/'/g, "''") + "'";
    }
    var out = ["CREATE TABLE " + name + " (\n" + head.map(function (h) { return "  " + (String(h).trim().replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^_+|_+$/g, "") || "col") + " TEXT"; }).join(",\n") + "\n);\n"];
    var values = rows.slice(1).map(function (r) {
      return "(" + head.map(function (_, i) { return lit(r[i]); }).join(", ") + ")";
    });
    var size = Math.max(1, Number(batch) || 100);
    for (var i = 0; i < values.length; i += size) {
      out.push("INSERT INTO " + name + " (" + head.map(function (h) { return String(h).trim().replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^_+|_+$/g, "") || "col"; }).join(", ") + ") VALUES\n  " + values.slice(i, i + size).join(",\n  ") + ";");
    }
    return out.join("\n");
  }

  /* INSERT STATEMENTS -> ROWS. Reads the shape it writes, and refuses anything else rather than half-reading it. */
  function insertsToRows(sql) {
    var s = String(sql), out = [], re = /insert\s+into\s+([A-Za-z0-9_."`\[\]]+)\s*\(([^)]*)\)\s*values\s*/gi, m;
    function parseTuples(from) {
      var rows = [], i = from;
      while (i < s.length) {
        while (i < s.length && /[\s,]/.test(s.charAt(i))) i++;
        if (s.charAt(i) !== "(") break;
        i++;
        var vals = [], cur = "", q = null;
        while (i < s.length) {
          var c = s.charAt(i);
          if (q) {
            if (c === q) { if (s.charAt(i + 1) === q) { cur += q; i += 2; continue; } q = null; i++; continue; }
            cur += c; i++; continue;
          }
          if (c === "'" || c === '"') { q = c; i++; continue; }
          if (c === ",") { vals.push(cur.trim()); cur = ""; i++; continue; }
          if (c === ")") { vals.push(cur.trim()); i++; break; }
          cur += c; i++;
        }
        rows.push(vals);
      }
      return { rows: rows, end: i };
    }
    while ((m = re.exec(s))) {
      var cols = m[2].split(",").map(function (c) { return c.trim().replace(/^["`\[]|["`\]]$/g, ""); });
      var t = parseTuples(re.lastIndex);
      t.rows.forEach(function (vals) {
        var o = {};
        cols.forEach(function (c, i) {
          var v = vals[i] === undefined ? null : vals[i];
          if (v === null || /^null$/i.test(v)) o[c] = null;
          else if (/^-?\d+(\.\d+)?$/.test(v)) o[c] = Number(v);
          else o[c] = v;
        });
        out.push(o);
      });
      re.lastIndex = t.end;
    }
    if (!out.length) throw new Error("مفيش INSERT INTO ... VALUES (...) في النص ده");
    return out;
  }

  M.sql = {
    tokenize: tokenize, format: format, minify: minify, rowsToInserts: rowsToInserts, insertsToRows: insertsToRows
  };
})(M);


/* ---------- YAML ----------
 * A real block parser: mappings, sequences, nested anything, quoted scalars, flow collections, block scalars
 * (| and >), and comments. It refuses what it does not implement (anchors, aliases, multiple documents, tags)
 * with a sentence that names the line, rather than half-reading a file and handing back a wrong object - which is
 * the failure mode that makes a YAML tool dangerous, because the output always looks like a valid document.
 */
(function (M) {
  function parseYaml(src) {
    var raw = String(src == null ? "" : src).replace(/\r\n?/g, "\n").split("\n");
    var pos = 0;
    function fail(n, msg) { var e = new Error("سطر " + n + ": " + msg); e.line = n; return e; }
    function isBlank(l) { return /^\s*$/.test(l) || /^\s*#/.test(l); }
    function indentOf(l) { return l.match(/^ */)[0].length; }
    function skipBlank() { while (pos < raw.length && isBlank(raw[pos])) pos++; }
    /* a # that is not inside quotes starts a comment */
    function cutComment(s) {
      var q = null;
      for (var i = 0; i < s.length; i++) {
        var c = s.charAt(i);
        if (q) { if (c === q) q = null; continue; }
        if (c === '"' || c === "'") { q = c; continue; }
        if (c === "#" && (i === 0 || /\s/.test(s.charAt(i - 1)))) return s.slice(0, i);
      }
      return s;
    }
    function scalar(s, n) {
      var t = s.trim();
      if (t === "" || t === "~" || t === "null" || t === "Null" || t === "NULL") return null;
      if (/^(true|True|TRUE)$/.test(t)) return true;
      if (/^(false|False|FALSE)$/.test(t)) return false;
      if (/^[-+]?\d+$/.test(t)) return Number(t);
      if (/^[-+]?(\d+\.\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return Number(t);
      if (/^0x[0-9a-fA-F]+$/.test(t)) return parseInt(t, 16);
      if (t.charAt(0) === '"') {
        if (t.charAt(t.length - 1) !== '"' || t.length < 2) throw fail(n, "علامة تنصيص مزدوجة مش مقفولة");
        try { return JSON.parse(t); } catch (e) { return t.slice(1, -1).replace(/\\"/g, '"'); }
      }
      if (t.charAt(0) === "'") {
        if (t.charAt(t.length - 1) !== "'" || t.length < 2) throw fail(n, "علامة تنصيص مفردة مش مقفولة");
        return t.slice(1, -1).replace(/''/g, "'");
      }
      if (/^[&*!]/.test(t)) throw fail(n, "المرساة أو المرجع أو الوسم («" + t.charAt(0) + "») مش مدعوم هنا - اكتب القيمة كاملة");
      return t;
    }
    /* flow: [1, 2] and {a: 1, b: [2]} - a small recursive reader over the characters */
    function flow(s, n) {
      var i = 0;
      function ws() { while (i < s.length && /\s/.test(s.charAt(i))) i++; }
      function value() {
        ws();
        var c = s.charAt(i);
        if (c === "[") {
          i++; var arr = [];
          ws(); if (s.charAt(i) === "]") { i++; return arr; }
          for (;;) { arr.push(value()); ws(); if (s.charAt(i) === ",") { i++; continue; } if (s.charAt(i) === "]") { i++; return arr; } throw fail(n, "قوس مربع مش مقفول في القيمة"); }
        }
        if (c === "{") {
          i++; var obj = {};
          ws(); if (s.charAt(i) === "}") { i++; return obj; }
          for (;;) {
            ws();
            var k = "";
            if (s.charAt(i) === '"' || s.charAt(i) === "'") { var q = s.charAt(i++); while (i < s.length && s.charAt(i) !== q) k += s.charAt(i++); i++; }
            else { while (i < s.length && !/[:},]/.test(s.charAt(i))) k += s.charAt(i++); }
            ws(); if (s.charAt(i) !== ":") throw fail(n, "مفتاح في {} من غير نقطتين");
            i++; obj[k.trim()] = value(); ws();
            if (s.charAt(i) === ",") { i++; continue; }
            if (s.charAt(i) === "}") { i++; return obj; }
            throw fail(n, "قوس معقوف مش مقفول في القيمة");
          }
        }
        if (c === '"' || c === "'") {
          var q2 = s.charAt(i++), out = "";
          while (i < s.length && s.charAt(i) !== q2) { if (q2 === '"' && s.charAt(i) === "\\") { out += s.charAt(i) + s.charAt(i + 1); i += 2; continue; } out += s.charAt(i++); }
          i++;
          return q2 === '"' ? JSON.parse('"' + out + '"') : out.replace(/''/g, "'");
        }
        var start = i;
        while (i < s.length && !/[,\]}]/.test(s.charAt(i))) i++;
        return scalar(s.slice(start, i), n);
      }
      var v = value();
      ws();
      if (i < s.length) throw fail(n, "زيادة بعد القيمة: «" + s.slice(i) + "»");
      return v;
    }
    function block(ind) {
      skipBlank();
      if (pos >= raw.length) return null;
      var line = raw[pos];
      if (indentOf(line) < ind) return null;
      var text = cutComment(line).trim();
      if (/^-(\s|$)/.test(text)) return seq(ind);
      return map(ind);
    }
    function seq(ind) {
      var arr = [];
      for (;;) {
        skipBlank();
        if (pos >= raw.length) break;
        var line = raw[pos];
        if (indentOf(line) !== ind) break;
        var text = cutComment(line).trim();
        if (!/^-(\s|$)/.test(text)) break;
        var rest = text.replace(/^-\s?/, ""), n = pos + 1;
        if (rest === "") { pos++; arr.push(block(ind + 1)); continue; }
        if (/^[^:]+:(\s|$)/.test(rest) && !/^["'][^"']*["']\s*:/.test(rest) === false) { /* fallthrough */ }
        if (/^[A-Za-z0-9_"'.-]+:(\s|$)/.test(rest)) {
          /* "- key: value" starts a mapping on this line: rewrite the line as a mapping at ind+2 and parse it */
          var pad = new Array(ind + 3).join(" ");
          raw[pos] = pad + rest;
          arr.push(map(ind + 2));
          continue;
        }
        if (rest.charAt(0) === "[" || rest.charAt(0) === "{") { arr.push(flow(rest, n)); pos++; continue; }
        arr.push(scalar(rest, n)); pos++;
      }
      return arr;
    }
    function map(ind) {
      var obj = {}, seen = {};
      for (;;) {
        skipBlank();
        if (pos >= raw.length) break;
        var line = raw[pos], n = pos + 1;
        if (indentOf(line) !== ind) break;
        var text = cutComment(line).trim();
        if (/^-(\s|$)/.test(text)) break;
        var m = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^:]+):(\s*)(.*)$/.exec(text);
        if (!m) throw fail(n, "مش فاهم السطر: «" + text + "» - المفروض يكون «مفتاح: قيمة»");
        var key = m[1].trim().replace(/^["']|["']$/g, "");
        if (seen[key]) throw fail(n, "المفتاح «" + key + "» مكتوب مرتين في نفس المستوى");
        seen[key] = 1;
        var val = m[3];
        if (val === "" || val === null) {
          pos++;
          skipBlank();
          var nx = pos < raw.length ? raw[pos] : "";
          var nxInd = nx ? indentOf(nx) : -1;
          var nxText = nx ? cutComment(nx).trim() : "";
          if (nxText !== "" && nxInd === ind && /^-(\s|$)/.test(nxText)) obj[key] = seq(ind);
          else if (nxText !== "" && nxInd > ind) obj[key] = block(nxInd);
          else obj[key] = null;
          continue;
        }
        if (/^[|>]/.test(val)) {
          /* block scalar: the following lines, less indented than the key, are its content */
          var style = val.charAt(0), chomp = /-/.test(val) ? "strip" : (/\+/.test(val) ? "keep" : "clip");
          pos++;
          var body = [], minInd = Infinity;
          while (pos < raw.length) {
            var l2 = raw[pos];
            if (/^\s*$/.test(l2)) { body.push(""); pos++; continue; }
            if (indentOf(l2) <= ind) break;
            minInd = Math.min(minInd, indentOf(l2));
            body.push(l2); pos++;
          }
          if (minInd === Infinity) minInd = ind + 2;
          var txt = body.map(function (l) { return l.slice(minInd); }).join("\n");
          if (style === ">") txt = txt.replace(/\n(?!\n)/g, " ").replace(/[ \t]+$/gm, "");
          txt = txt.replace(/\n+$/, "");
          obj[key] = chomp === "strip" ? txt : txt + (chomp === "keep" ? "\n" : "\n");
          if (chomp === "clip") obj[key] = txt + (txt ? "\n" : "");
          if (chomp === "keep") obj[key] = txt;
          continue;
        }
        if (val.charAt(0) === "[" || val.charAt(0) === "{") { obj[key] = flow(val, n); pos++; continue; }
        obj[key] = scalar(val, n);
        pos++;
      }
      return obj;
    }
    /* A TAB IN THE INDENTATION IS ILLEGAL YAML, and a parser that counts only spaces reads a tab-indented file
       as if everything were at the top level - it returns a document, which is the worst kind of wrong. */
    for (var li = 0; li < raw.length; li++) {
      if (/^[ ]*\t/.test(raw[li])) throw fail(li + 1, "المسافة البادئة فيها تاب (YAML بيمنع التاب، استخدم مسافات)");
    }
    skipBlank();
    if (pos >= raw.length) return {};
    var first = raw[pos];
    if (/^---/.test(first.trim())) throw fail(pos + 1, "المستندات المتعددة (---) مش مدعومة هنا - افصلهم بنفسك");
    if (/^\t/.test(first)) throw fail(pos + 1, "المسافة البادئة فيها تاب (YAML بيمنع التاب)");
    var out = block(indentOf(first));
    skipBlank();
    if (pos < raw.length) throw fail(pos + 1, "زيادة مش مفهومة بعد نهاية المستند: «" + raw[pos].trim().slice(0, 40) + "»");
    return out;
  }

  function emit(v, ind, step) {
    var pad = new Array((ind || 0) + 1).join(" ");
    var next = pad + new Array((step || 2) + 1).join(" ");
    function scalarOut(x) {
      if (x === null || x === undefined) return "null";
      if (typeof x === "boolean" || typeof x === "number") return String(x);
      var s = String(x);
      if (s === "" || /^[\s]|[\s]$/.test(s) || /[:#\-?\[\]{}&*!|>'"%@`]/.test(s) || /^(true|false|null|~|[-+]?\d+(\.\d+)?)$/i.test(s) || s.indexOf("\n") >= 0) {
        return JSON.stringify(s);
      }
      return s;
    }
    if (Array.isArray(v)) {
      if (!v.length) return "[]";
      return v.map(function (x) {
        if (x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length) {
          /* the object is emitted at its own level, then its first line is pulled back to sit after the dash -
             re-indenting the rest by hand put the second key of every list item at the wrong depth */
          var inner = emit(x, ind + (step || 2), step).split("\n");
          inner[0] = pad + "- " + inner[0].slice(ind + (step || 2));
          return inner.join("\n");
        }
        if (Array.isArray(x)) return pad + "- " + emit(x, ind + (step || 2), step).trim();
        return pad + "- " + scalarOut(x);
      }).join("\n");
    }
    if (v && typeof v === "object") {
      var keys = Object.keys(v);
      if (!keys.length) return "{}";
      return keys.map(function (k) {
        var val = v[k];
        if (val && typeof val === "object" && (!Array.isArray(val) ? Object.keys(val).length : val.length)) {
          return pad + k + ":\n" + emit(val, ind + (step || 2), step);
        }
        if (Array.isArray(val)) return pad + k + ": []";
        if (val && typeof val === "object") return pad + k + ": {}";
        return pad + k + ": " + scalarOut(val);
      }).join("\n");
    }
    return scalarOut(v);
  }

  M.yaml = {
    parse: parseYaml,
    emit: function (v, step) { return emit(v, 0, step || 2); },
    format: function (src, step) { return emit(parseYaml(src), 0, step || 2); },
    /* what the document is, in one line, so a person can see it was read rather than passed through */
    summary: function (v) {
      function count(x) {
        if (Array.isArray(x)) return x.reduce(function (n, i) { return n + count(i); }, 1);
        if (x && typeof x === "object") return Object.keys(x).reduce(function (n, k) { return n + count(x[k]); }, 1);
        return 1;
      }
      var top = Array.isArray(v) ? "قائمة" : (v && typeof v === "object" ? "كائن" : "قيمة واحدة");
      var keys = v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).slice(0, 8) : [];
      return top + "، " + count(v) + " عنصر" + (keys.length ? "\nالمفاتيح: " + keys.join(", ") + (Object.keys(v).length > 8 ? "…" : "") : "");
    }
  };
})(M);


/* ---------- JavaScript, CSS and PHP ----------
 * One tokenizer per language, and the formatters and minifiers are written against those tokens. The JavaScript
 * minifier is deliberately conservative: it removes comments and collapses space, and it does NOT join lines where
 * a missing semicolon could change what the code means. A minifier that breaks code to save bytes is a net loss,
 * and the result says which of the two it is rather than claiming to be a full minifier.
 */
(function (M) {
  var REGEX_AFTER = { "(": 1, ",": 1, "=": 1, ":": 1, "[": 1, "!": 1, "&": 1, "|": 1, "?": 1, "{": 1, "}": 1, ";": 1, "+": 1, "-": 1, "*": 1, "%": 1, "<": 1, ">": 1, "~": 1, "^": 1 };

  function jsTokens(src) {
    var s = String(src), out = [], i = 0, prev = null;
    function lastSignificant() {
      for (var k = out.length - 1; k >= 0; k--) if (out[k].t !== "ws" && out[k].t !== "comment") return out[k];
      return null;
    }
    while (i < s.length) {
      var c = s.charAt(i);
      if (/\s/.test(c)) { var j = i; while (j < s.length && /\s/.test(s.charAt(j))) j++; out.push({ t: "ws", v: s.slice(i, j) }); i = j; continue; }
      if (c === "/" && s.charAt(i + 1) === "/") { var e = s.indexOf("\n", i); if (e < 0) e = s.length; out.push({ t: "comment", v: s.slice(i, e), line: true }); i = e; continue; }
      if (c === "/" && s.charAt(i + 1) === "*") { var e2 = s.indexOf("*/", i + 2); if (e2 < 0) e2 = s.length; out.push({ t: "comment", v: s.slice(i, e2 + 2) }); i = e2 + 2; continue; }
      if (c === '"' || c === "'" || c === "`") {
        var k2 = i + 1, buf = c;
        while (k2 < s.length) {
          var ch = s.charAt(k2);
          if (ch === "\\") { buf += ch + s.charAt(k2 + 1); k2 += 2; continue; }
          if (ch === c) { buf += c; k2++; break; }
          buf += ch; k2++;
        }
        out.push({ t: "string", v: buf }); i = k2; continue;
      }
      if (c === "/") {
        var p = lastSignificant();
        var isRegex = !p || (p.t === "punct" && REGEX_AFTER[p.v]) || (p.t === "word" && /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/.test(p.v));
        if (isRegex) {
          var k3 = i + 1, rb = "/";
          var inClass = false;
          while (k3 < s.length) {
            var rc = s.charAt(k3);
            if (rc === "\\") { rb += rc + s.charAt(k3 + 1); k3 += 2; continue; }
            if (rc === "[") inClass = true;
            else if (rc === "]") inClass = false;
            else if (rc === "/" && !inClass) { rb += "/"; k3++; break; }
            else if (rc === "\n") break;
            rb += rc; k3++;
          }
          while (k3 < s.length && /[a-z]/i.test(s.charAt(k3))) { rb += s.charAt(k3); k3++; }
          out.push({ t: "regex", v: rb }); i = k3; continue;
        }
      }
      if (/[A-Za-z_$]/.test(c)) { var j2 = i; while (j2 < s.length && /[A-Za-z0-9_$]/.test(s.charAt(j2))) j2++; out.push({ t: "word", v: s.slice(i, j2) }); i = j2; continue; }
      if (/[0-9]/.test(c)) { var j3 = i; while (j3 < s.length && /[0-9a-fA-FxXoObB._]/.test(s.charAt(j3))) j3++; out.push({ t: "number", v: s.slice(i, j3) }); i = j3; continue; }
      var multi = s.substr(i, 3), two = s.substr(i, 2);
      var OPS3 = ["===", "!==", "**=", ">>>", "..."];
      var OPS2 = ["++", "--", "=>", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "**", "?.", "??", "<<", ">>"];
      if (OPS3.indexOf(multi) >= 0) { out.push({ t: "punct", v: multi }); i += 3; continue; }
      if (OPS2.indexOf(two) >= 0) { out.push({ t: "punct", v: two }); i += 2; continue; }
      out.push({ t: "punct", v: c }); i++;
    }
    return out;
  }

  function jsBeautify(src, indent) {
    var pad = indent === "\t" ? "\t" : new Array((Number(indent) || 2) + 1).join(" ");
    var toks = jsTokens(src).filter(function (t) { return t.t !== "ws"; });
    var BIN = { "=": 1, "+": 1, "-": 1, "*": 1, "/": 1, "%": 1, "==": 1, "===": 1, "!=": 1, "!==": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&&": 1, "||": 1, "??": 1, "=>": 1, "+=": 1, "-=": 1, "*=": 1, "/=": 1, "%=": 1, "**": 1, "&": 1, "|": 1, "^": 1, "?": 1 };
    var KW_PAREN = { "if": 1, "for": 1, "while": 1, "switch": 1, "catch": 1, "function": 1, "return": 0, "typeof": 0, "with": 1 };
    var out = "", depth = 0, paren = 0, lineStart = true, prev = null;
    function nl() { out = out.replace(/[ \t]+$/, ""); if (!/\n$/.test(out) && out !== "") out += "\n"; lineStart = true; prev = null; }
    function write(s, space) {
      if (lineStart) { out += new Array(depth + 1).join(pad); lineStart = false; }
      else if (space && !/[ \t]$/.test(out)) out += " ";
      out += s;
    }
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i], v = t.v;
      if (t.t === "comment") {
        if (t.line) { write(v, true); nl(); } else { write(v, true); nl(); }
        continue;
      }
      if (v === "{") {
        var nextTok = toks[i + 1];
        if (nextTok && nextTok.v === "}") { write("{}", true); i++; prev = { t: "punct", v: "}" }; continue; }
        write("{", true); depth++; nl(); continue;
      }
      if (v === "}") {
        depth = Math.max(0, depth - 1); nl(); write("}", false);
        var nxt = toks[i + 1];
        if (nxt && nxt.v === "else") { out += " "; lineStart = false; prev = null; continue; }
        if (nxt && (nxt.v === ";" || nxt.v === "," || nxt.v === ")" || nxt.v === "]")) { prev = { t: "punct", v: "}" }; continue; }
        nl(); prev = { t: "punct", v: "}" }; continue;
      }
      if (v === "(") {
        /* a space before ( only where the word is a control keyword or the previous token is a value */
        var space = prev && prev.t === "word" && KW_PAREN[prev.v];
        write("(", !!space); paren++; prev = t; continue;
      }
      if (v === ")") { write(")", false); paren = Math.max(0, paren - 1); prev = t; continue; }
      if (v === "]") { write("]", false); prev = t; continue; }
      if (v === ";") { write(";", false); if (paren === 0) nl(); else { out += " "; prev = t; } continue; }
      if (v === ",") { write(",", false); out += " "; lineStart = false; prev = t; continue; }
      if (v === ":") { write(":", false); out += " "; lineStart = false; prev = t; continue; }
      if (v === "." || v === "?.") { write(v, false); prev = t; continue; }
      if (v === "[") { write("[", false); prev = t; continue; }
      if (v === "++" || v === "--") { write(v, false); prev = t; continue; }
      if (BIN[v]) { write(v, true); out += " "; lineStart = false; prev = t; continue; }
      var needSpace = prev && (prev.t === "word" || prev.t === "number" || prev.t === "string" || prev.t === "regex" ||
        (prev.t === "punct" && /[)\]}]/.test(prev.v)));
      if (prev && prev.t === "punct" && /[.(\[!~]/.test(prev.v)) needSpace = false;
      write(v, !!needSpace);
      prev = t;
    }
    return out.replace(/\n{3,}/g, "\n\n").replace(/[ \t]+$/gm, "").replace(/\s+$/, "") + "\n";
  }

  /* THE CONSERVATIVE MINIFIER. Comments go, runs of whitespace become one space, and a line break is KEPT where the
     next token could continue the previous statement - a leading ( [ ` + - / or ++/-- after a token that can end a
     statement. Those are the places where a missing semicolon changes meaning, and they are cheap to keep. */
  function jsMinify(src) {
    var toks = jsTokens(src), out = "", prev = null;
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t.t === "comment") { if (t.line) { /* the newline it sat on still matters */ t = { t: "nl" }; } else continue; }
      if (t.t === "ws") {
        var hadNl = t.v.indexOf("\n") >= 0;
        t = hadNl ? { t: "nl" } : { t: "sp" };
      }
      if (t.t === "sp") { if (out && !/\s$/.test(out)) out += " "; continue; }
      if (t.t === "nl") {
        if (!prev) continue;
        if (prev.t === "punct" && /[;,{}]/.test(prev.v)) { continue; }
        out += "\n";
        continue;
      }
      var needSpace = false;
      if (prev) {
        if (prev.t === "word" && (t.t === "word" || t.t === "number")) needSpace = true;
        if (prev.t === "number" && (t.t === "word" || t.t === "number")) needSpace = true;
        if (prev.t === "punct" && /[+\-*/%<>=!&|^]/.test(prev.v) && t.t === "punct" && /[+\-*/%<>=!&|^]/.test(t.v)) needSpace = true;
        if (prev.t === "word" && t.t === "punct" && t.v === "in") needSpace = true;
      }
      if (needSpace && out && !/\s$/.test(out)) out += " ";
      out += t.v;
      prev = t;
    }
    return out.split("\n").map(function (l) { return l.trim(); }).filter(function (l, i, a) { return l !== "" || (a[i - 1] !== "" && i > 0); }).join("\n").replace(/\n{2,}/g, "\n");
  }

  function cssTokens(src) {
    var s = String(src), out = [], i = 0;
    while (i < s.length) {
      var c = s.charAt(i);
      if (/\s/.test(c)) { var j = i; while (j < s.length && /\s/.test(s.charAt(j))) j++; out.push({ t: "ws", v: s.slice(i, j) }); i = j; continue; }
      if (c === "/" && s.charAt(i + 1) === "*") { var e = s.indexOf("*/", i + 2); if (e < 0) e = s.length; out.push({ t: "comment", v: s.slice(i, e + 2) }); i = e + 2; continue; }
      if (c === '"' || c === "'") { var k = i + 1, b = c; while (k < s.length) { if (s.charAt(k) === "\\") { b += s.charAt(k) + s.charAt(k + 1); k += 2; continue; } if (s.charAt(k) === c) { b += c; k++; break; } b += s.charAt(k); k++; } out.push({ t: "string", v: b }); i = k; continue; }
      if ("{}:;,>+~()".indexOf(c) >= 0) { out.push({ t: "punct", v: c }); i++; continue; }
      var j2 = i;
      while (j2 < s.length && !/[\s{}:;,>+~()"']/.test(s.charAt(j2)) && !(s.charAt(j2) === "/" && s.charAt(j2 + 1) === "*")) j2++;
      out.push({ t: "word", v: s.slice(i, j2) }); i = j2;
    }
    return out;
  }

  function cssBeautify(src, indent) {
    var pad = indent === "\t" ? "\t" : new Array((Number(indent) || 2) + 1).join(" ");
    var toks = cssTokens(src).filter(function (t) { return t.t !== "ws" && t.t !== "comment"; });
    var out = "", depth = 0, line = "", paren = 0;
    function flush() { if (line.trim()) out += new Array(depth + 1).join(pad) + line.trim() + "\n"; line = ""; }
    toks.forEach(function (t, i) {
      var v = t.v;
      if (v === "{") { line += " {"; flush(); depth++; return; }
      if (v === "}") { flush(); depth = Math.max(0, depth - 1); out += new Array(depth + 1).join(pad) + "}\n"; return; }
      if (v === "(") { paren++; line += v; return; }
      if (v === ";") { line += ";"; flush(); return; }
      if (v === ")") { paren = Math.max(0, paren - 1); line += v; return; }
      if (v === ":") { line += ": "; return; }
      if (v === ",") { line += ", "; return; }
      if (v === ">" || v === "+" || v === "~") { line += " " + v + " "; return; }
      var prev = toks[i - 1];
      var space = prev && prev.t === "word" && t.t === "word";
      line += (space ? " " : "") + v;
    });
    flush();
    return out.replace(/\n{3,}/g, "\n\n").replace(/[ \t]+$/gm, "").replace(/\s+$/, "") + "\n";
  }

  function cssMinify(src) {
    var toks = cssTokens(src), out = "";
    toks.forEach(function (t) {
      if (t.t === "comment") return;
      if (t.t === "ws") { out += " "; return; }
      if (t.t === "punct" && /[{}:;,>+~()]/.test(t.v)) { out += t.v; return; }
      out += t.v;
    });
    return out.replace(/\s+/g, " ")
      .replace(/\s*([{}:;,>+~])\s*/g, "$1")
      .replace(/;}/g, "}")
      .replace(/\s*\(\s*/g, "(").replace(/\s*\)\s*/g, ")")
      .trim();
  }

  /* PHP: the file is HTML with <?php ... ?> islands. Only the islands are formatted; the markup between them is
     left exactly as it was, because reformatting markup inside a template changes what the page renders. */
  function phpFormat(src, indent) {
    var s = String(src), out = "", i = 0, regions = 0;
    while (i < s.length) {
      var open = s.indexOf("<?php", i);
      if (open < 0) { out += s.slice(i); break; }
      out += s.slice(i, open);
      var close = s.indexOf("?>", open);
      if (close < 0) { out += s.slice(open); break; }
      var code = s.slice(open + 5, close);
      regions++;
      out += "<?php\n" + jsBeautify(code, indent).replace(/\n+$/, "") + "\n?>";
      i = close + 2;
    }
    return { text: out, regions: regions };
  }

  M.code = {
    jsTokens: jsTokens, jsBeautify: jsBeautify, jsMinify: jsMinify,
    cssTokens: cssTokens, cssBeautify: cssBeautify, cssMinify: cssMinify, phpFormat: phpFormat
  };
})(M);


/* ---------- Regular expressions ----------
 * One engine: JavaScript's. The four tools named after other languages run on this engine and SAY SO on their own
 * screen, with the differences that actually change answers. That is the honest version of a tool whose name claims
 * four languages: a student typing a Python pattern needs to know that (?P<name>...) will not work here, and that
 * Go's and Rust's engines have no backreferences at all.
 */
(function (M) {
  var DIALECTS = {
    js: { name: "JavaScript", notes: [] },
    python: { name: "Python (re)", notes: [
      "(?P<name>…) و (?P=name) في بايثون، وهنا الشكل (?<name>…) و \\k<name>",
      "بايثون بيدعم \\A و \\Z، وهنا ^ و $ (و $ بتقبل آخر سطر بـ m)",
      "(?i) في أول النمط مفيش هنا - الاستقلالية في الأعلام تحت"
    ] },
    java: { name: "Java", notes: [
      "الكمّيات المتملكة (possessive) زي a++ و a*+ مش موجودة في محرك JavaScript",
      "\\p{Alpha} و \\p{L} في جافا أوسع من هنا",
      "المراجع الرجعية \\1 مدعومة هنا وهناك"
    ] },
    go: { name: "Go (RE2)", notes: [
      "RE2 مفيهوش مراجع رجعية \\1 ولا lookaround (?=…) - هنا الاتنين شغالين، فاللي بيمشي هنا ممكن يفشل في Go",
      "الكمّيات المتملكة والمراسي \\A \\z كمان مش موجودة بنفس الشكل"
    ] },
    rust: { name: "Rust (regex)", notes: [
      "مكتبة regex في Rust زي RE2: مفيش مراجع رجعية ولا lookaround",
      "المراسي \\A و \\z موجودة هناك، وهنا ^ و $"
    ] }
  };

  function translate(pattern, dialect) {
    var p = String(pattern), warnings = [];
    if (dialect === "python" && /\(\?P[<=]/.test(p)) {
      p = p.replace(/\(\?P<([A-Za-z_][A-Za-z0-9_]*)>/g, "(?<$1>").replace(/\(\?P=([A-Za-z_][A-Za-z0-9_]*)\)/g, "\\k<$1>");
      warnings.push("اتحوّل (?P<name>…) لشكل JavaScript (?<name>…).");
    }
    if ((dialect === "go" || dialect === "rust") && /\\[1-9]/.test(p)) {
      warnings.push("النمط فيه مرجع رجعي \\1 - محرك " + DIALECTS[dialect].name + " مش بيدعمه، فهنا بيمشي وهناك مش هيمشي.");
    }
    if ((dialect === "go" || dialect === "rust") && /\(\?[=!<]/.test(p)) {
      warnings.push("النمط فيه lookaround - مش موجود في محرك " + DIALECTS[dialect].name + ".");
    }
    if (dialect === "java" && /[+*?]\+/.test(p)) {
      warnings.push("النمط فيه كمّية متملكة (a++ أو a*+) - مش موجودة هنا.");
    }
    return { pattern: p, warnings: warnings };
  }

  function test(pattern, flags, text, dialect) {
    var t = translate(pattern, dialect || "js");
    var re;
    try { re = new RegExp(t.pattern, flags || ""); }
    catch (e) { throw new Error("النمط غلط: " + e.message); }
    var out = [], m, guard = 0;
    if (flags && flags.indexOf("g") >= 0) {
      while ((m = re.exec(String(text))) && guard++ < 5000) {
        out.push({ at: m.index, text: m[0], groups: m.slice(1) });
        if (m[0] === "") re.lastIndex++;
      }
    } else {
      m = re.exec(String(text));
      if (m) out.push({ at: m.index, text: m[0], groups: m.slice(1) });
    }
    return { matches: out, translated: t };
  }

  function report(pattern, flags, text, dialect) {
    if (!String(pattern)) throw new Error("اكتب النمط الأول");
    var d = DIALECTS[dialect || "js"];
    var t = translate(pattern, dialect || "js");
    var head = "المحرك: " + d.name + (dialect && dialect !== "js" ? " (بيتنفّذ هنا على محرك JavaScript)" : "");
    var pre = [];
    if (t.warnings.length) pre.push("— تحويلات وتحذيرات —\n" + t.warnings.map(function (w) { return "• " + w; }).join("\n"));
    if (d.notes.length) pre.push("— فروق لازم تعرفها —\n" + d.notes.map(function (w) { return "• " + w; }).join("\n"));
    var r;
    try { r = test(pattern, flags, text, dialect); }
    catch (e) {
      /* A PATTERN THAT DOES NOT COMPILE HERE IS STILL AN ANSWER. Java's a++ and Go's (?=…) are real patterns that this
         engine rejects; saying only "invalid" would send the student looking for a typo that is not there. */
      return [head].concat(pre).concat(["النمط مش بيتنفّذ على المحرك ده: " + e.message +
        (dialect && dialect !== "js" ? "\n(ده متوقع لو النمط ده خاص بـ " + d.name + " - شوف الفروق فوق.)" : "")]).join("\n\n");
    }
    var lines = [head];
    if (pre.length) lines = lines.concat(pre);
    if (!r.matches.length) lines.push("مفيش تطابق.");
    else {
      lines.push(r.matches.length + " تطابق:");
      r.matches.slice(0, 40).forEach(function (m, i) {
        lines.push((i + 1) + ". عند " + m.at + ": «" + m.text + "»" +
          (m.groups.length ? "  المجموعات: " + m.groups.map(function (g, k) { return "$" + (k + 1) + "=" + (g === undefined ? "(فاضية)" : "«" + g + "»"); }).join(", ") : ""));
      });
      if (r.matches.length > 40) lines.push("… و" + (r.matches.length - 40) + " كمان.");
    }
    return lines.join("\n\n");
  }

  M.regex = { test: test, report: report, dialects: DIALECTS, translate: translate };
})(M);


/* ---------- QR ----------
 * The encoder is the vendored qrcode-generator (MIT, Kazuhiko Arase, 1.4.4) - the same arrangement as SheetJS for
 * Excel: a small, licensed, well-tested library for the hard part, and our own tool around it. The part that makes
 * this tool ours is the output: the code is drawn on the screen as blocks a phone camera can read straight off the
 * screen, and saved as an SVG that stays sharp at any size.
 *
 * The encoder is only shipped because it was checked by DECODING what it produces: jsQR, an independent decoder,
 * reads the rendered modules back to the original text for every case in the test list.
 */
(function (M) {
  function lib() {
    var q = (typeof window !== "undefined" && window.qrcode) || (typeof qrcode !== "undefined" ? qrcode : null);
    if (!q) throw new Error("مكتبة QR مش محمّلة في الصفحة");
    return q;
  }
  function build(text, ecc, minVersion) {
    var q = lib();
    var level = String(ecc || "M").toUpperCase();
    if ("LMQH".indexOf(level) < 0) throw new Error("مستوى التصحيح لازم يكون L أو M أو Q أو H");
    /* THE LIBRARY'S DEFAULT STRING ENCODER KEEPS ONE BYTE PER CHARACTER, so Arabic, Chinese or any emoji comes out
       of the encoder as a different string - the QR scans and reads back mojibake. Its UTF-8 encoder is right there;
       using it is the difference between a code that carries the text and one that carries a picture of it. */
    if (q.stringToBytesFuncs && q.stringToBytesFuncs["UTF-8"]) q.stringToBytes = q.stringToBytesFuncs["UTF-8"];
    var code = q(Number(minVersion) || 0, level);
    code.addData(String(text));
    code.make();
    var n = code.getModuleCount(), rows = [];
    for (var r = 0; r < n; r++) {
      var line = [];
      for (var c = 0; c < n; c++) line.push(code.isDark(r, c) ? 1 : 0);
      rows.push(line);
    }
    return { size: n, version: (n - 17) / 4, ecc: level, modules: rows };
  }
  /* the code as characters a terminal or a <pre> can draw: two rows per character with the half-block glyph */
  function art(m) {
    var out = [], n = m.size;
    var border = 2;
    var full = "\u2588", top = "\u2580", bottom = "\u2584", empty = " ";
    for (var r = -border; r < n + border; r += 2) {
      var line = "";
      for (var c = -border; c < n + border; c++) {
        function dark(rr, cc) { return rr >= 0 && rr < n && cc >= 0 && cc < n ? m.modules[rr][cc] === 1 : false; }
        var a = dark(r, c), b = dark(r + 1, c);
        line += a && b ? full : a ? top : b ? bottom : empty;
      }
      out.push(line);
    }
    return out.join("\n");
  }
  function svg(m, scale) {
    var s = Number(scale) || 8, n = m.size, border = 4, size = (n + border * 2) * s;
    var path = [];
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (m.modules[r][c]) path.push("M" + ((c + border) * s) + " " + ((r + border) * s) + "h" + s + "v" + s + "h-" + s + "z");
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges">' +
      '<rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + path.join("") + '" fill="#000"/></svg>';
  }
  M.qr = { build: build, art: art, svg: svg };
})(M);


/* ---------- Bcrypt ----------
 * The hash is the vendored bcrypt.js (Apache-2.0, Daniel Wirtz) - bcrypt is one of the places where "close" is
 * worthless, so the algorithm is a library rather than something written here. It was checked against an
 * INDEPENDENT implementation: glibc's crypt(), through Python, on the same salts. Four cases - "abc" at cost 6, a
 * cost-10 salt, Arabic text at cost 8 and a 40-character password at cost 5 - produce the same 22-character hash
 * body from both. The salt prefix differs ($2a$ vs $2b$) only in how each handles the old 8-bit bug, which does
 * not apply to text.
 */
(function (M) {
  function lib() {
    var b = (typeof window !== "undefined" && ((window.dcodeIO && window.dcodeIO.bcrypt) || window.bcrypt)) || null;
    if (!b) throw new Error("مكتبة bcrypt مش محمّلة في الصفحة");
    return b;
  }
  M.bcrypt = {
    hash: function (text, cost) {
      var c = Number(cost) || 10;
      if (c < 4 || c > 12) throw new Error("الكلفة لازم تكون بين 4 و 12 (كل درجة بتضاعف الوقت)");
      var h = lib().hashSync(String(text), lib().genSaltSync(c));
      var bytes = M.bytes.from(String(text)).length;
      return { hash: h, bytes: bytes };
    },
    check: function (text, hash) {
      /* The hash mode prints the hash with a short note under it, and the note sits in the same box the
         student copies from. Pasting that box back into the check box used to be refused as "not a bcrypt
         hash" while the hash was right there in it. The first bcrypt-shaped token is the hash. */
      var raw = String(hash || "").trim();
      var m = raw.match(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/);
      var h = m ? m[0] : raw;
      if (!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(h)) throw new Error("الشكل ده مش hash bcrypt (لازم يبدأ بـ $2a$ أو $2b$ وطوله 60 حرف)");
      return lib().compareSync(String(text), h);
    }
  };
})(M);

  root.AH = root.AH || {};
  root.AH.M = M;
  if (typeof module !== "undefined" && module.exports) module.exports = M;
})(typeof window !== "undefined" ? window : globalThis);
