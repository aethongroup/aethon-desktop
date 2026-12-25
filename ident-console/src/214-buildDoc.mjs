/* The payload document: what this host is offering, derived from the bytes it serves.
 *
 * The fleet gate asks "is what people download the same bytes the site is serving". For that it needs a
 * document on the site's own host, and the document has to describe the page this host actually answers
 * with - so it is computed from that page on the way out, never typed and never stamped by hand. A 404
 * here is indistinguishable from a host that is down, which is why /version.json and /build.json answer.
 */
function md5hex(bytes) {
  const K = new Int32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  const len = bytes.length;
  const padded = new Uint8Array((((len + 8) >>> 6) + 1) * 64);
  padded.set(bytes);
  padded[len] = 0x80;
  const bitLen = len * 8;
  for (let i = 0; i < 8; i++) padded[padded.length - 8 + i] = Math.floor(bitLen / Math.pow(256, i)) & 0xff;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let off = 0; off < padded.length; off += 64) {
    const M = new Int32Array(16);
    for (let i = 0; i < 16; i++)
      M[i] = padded[off + i * 4] | (padded[off + i * 4 + 1] << 8) | (padded[off + i * 4 + 2] << 16) | (padded[off + i * 4 + 3] << 24);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) | 0;
      const n = S[i];
      A = D; D = C; C = B;
      B = (B + ((F << n) | (F >>> (32 - n)))) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = [];
  for (const v of [a0, b0, c0, d0])
    for (let i = 0; i < 4; i++) out.push(((v >>> (8 * i)) & 0xff).toString(16).padStart(2, "0"));
  return out.join("");
}

async function sha256hex(bytes) {
  const d = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* The document for the page this host serves. `page` is the exact string the "/" route answers with. */
async function buildDocument(page) {
  const bytes = new TextEncoder().encode(page);
  const sha = await sha256hex(bytes);
  const md5 = md5hex(bytes);
  const stamp = (page.match(/<meta name="build" content="([^"]*)"/) || [])[1] || "";
  return JSON.stringify({
    product: "sentrix",
    surface: "console",
    version: stamp.replace(/^ident-console\//, "") || sha.slice(0, 7),
    /* The Worker's own bytes, written into the bundle by ident-console/build.mjs. `version` stays the
     * page's digest so nothing downstream changes meaning; this is the number that moves when only the
     * Worker's source moves. Absent only if the bundle was hand-joined without the build. */
    bundle: (typeof IDENT_BUNDLE_SHA === "string" ? IDENT_BUNDLE_SHA : null),
    versionCode: null,
    pageId: "ident-console/" + sha.slice(0, 12),
    pageStamp: stamp || "ident-console/" + sha.slice(0, 12),
    pageMd5: md5,
    pageSha256: sha,
    bytes: bytes.length,
    built: null,
    note: "derived at request time from the bytes this host serves at /; versionCode and commit are the packaged app's and are not properties of a web page"
  }, null, 2);
}

/* The payload this host offers, at /payload/. The APK packages the same page, so the gate can compare like
 * with like: md5 and sha256 are taken over the bytes served at that path, in the same call that serves them. */
const PAYLOAD_TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  webmanifest: "application/manifest+json; charset=utf-8",
  svg: "image/svg+xml",
  txt: "text/plain; charset=utf-8"
};

async function payloadDocument() {
  const page = PAYLOAD_FILES["index.html"];
  const bytes = new TextEncoder().encode(page);
  const sha = await sha256hex(bytes);
  const md5 = md5hex(bytes);
  return JSON.stringify({
    product: "sentrix",
    surface: "payload",
    path: "/payload/",
    page: "index.html",
    version: null,
    versionCode: null,
    commit: null,
    pageId: "sentrix-payload/" + sha.slice(0, 12),
    pageStamp: "sentrix-payload/" + sha.slice(0, 7),
    pageMd5: md5,
    pageSha256: sha,
    bytes: bytes.length,
    files: Object.keys(PAYLOAD_FILES).length,
    note: "the page this host serves at /payload/, hashed from those bytes on the way out. version, versionCode and commit are the APK build's inputs (VC/VN to build.sh) and are not properties of a web page, so they stay null rather than guessed."
  }, null, 2);
}

async function payloadResponse(name, method) {
  if (name === "version.json" || name === "build.json") {
    const doc = await payloadDocument();
    return new Response(method === "HEAD" ? null : doc, {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "access-control-allow-origin": "*" }
    });
  }
  const key = !name || name === "/" ? "index.html" : name;
  const body = Object.prototype.hasOwnProperty.call(PAYLOAD_FILES, key) ? PAYLOAD_FILES[key] : undefined;
  if (body === undefined) {
    return new Response("not found\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  const ext = key.slice(key.lastIndexOf(".") + 1).toLowerCase();
  return new Response(method === "HEAD" ? null : body, {
    status: 200,
    headers: { "content-type": PAYLOAD_TYPES[ext] || "application/octet-stream", "cache-control": "no-store", "referrer-policy": "no-referrer", "access-control-allow-origin": "*" }
  });
}
