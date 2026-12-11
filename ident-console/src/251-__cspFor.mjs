async function __cspFor(body) {
  const hit = __cspCache.get(body);
  if (hit)
    return hit;
  const parts = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while (m = re.exec(body)) {
    const attrs = m[1] || "";
    if (/\btype\s*=\s*["']?application\/(ld\+)?json/i.test(attrs))
      continue;
    if (/\bsrc\s*=/i.test(attrs))
      continue;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m[2]));
    const bytes2 = new Uint8Array(digest);
    let bin = "";
    for (let i = 0; i < bytes2.length; i++)
      bin += String.fromCharCode(bytes2[i]);
    parts.push("'sha256-" + btoa(bin) + "'");
  }
  const out = parts.join(" ");
  __cspCache.set(body, out);
  return out;
}
__name(__cspFor, "__cspFor");
__name2(__cspFor, "__cspFor");
__name22(__cspFor, "__cspFor");
__name222(__cspFor, "__cspFor");
__name2222(__cspFor, "__cspFor");
__name22222(__cspFor, "__cspFor");
__name222222(__cspFor, "__cspFor");
__name2222222(__cspFor, "__cspFor");
__name22222222(__cspFor, "__cspFor");
__name222222222(__cspFor, "__cspFor");
__name2222222222(__cspFor, "__cspFor");
__name22222222222(__cspFor, "__cspFor");