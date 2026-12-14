async function handleHook({ request, url, path, engine }) {
  const rest = path.slice("/hooks/".length);
  const method = request.method.toUpperCase();
  if (rest.startsWith("resume/")) {
    if (method !== "POST")
      return jsonResponse(405, { error: "use POST" });
    const raw2 = await request.text();
    let body2 = raw2;
    if ((request.headers.get("content-type") || "").includes("json")) {
      try {
        body2 = raw2 ? JSON.parse(raw2) : null;
      } catch {
        return jsonResponse(400, { error: "invalid JSON" });
      }
    }
    const { run: run2, done: done2 } = engine.resumeEvent(rest.slice("resume/".length), { body: body2, query: Object.fromEntries(url.searchParams), method });
    await done2;
    return jsonResponse(run2.status === "succeeded" || run2.status === "waiting" ? 200 : 500, { runId: run2.id, status: run2.status, output: run2.output, error: run2.error });
  }
  const i = rest.indexOf("/");
  const wid = i === -1 ? rest : rest.slice(0, i);
  const hpath = i === -1 ? "/" : rest.slice(i);
  const wf = engine.store.data.workflows[wid];
  const graph = wf && wf.active ? wf.versions[wf.versions.length - 1].graph : null;
  const node = graph && graph.nodes.find((n) => n.type === "trigger.webhook" && (n.params.path.replace(/\/+$/, "") || "/") === hpath);
  if (!node)
    return jsonResponse(404, { error: "no active webhook here" });
  const want = (node.params.method || "POST").toUpperCase();
  if (method !== want)
    return jsonResponse(405, { error: "use " + want });
  const raw = await request.text();
  if (node.params.secret) {
    const secret = (0, import_template.render)(node.params.secret, { secrets: engine.secrets });
    const sig = String(request.headers.get("x-sentrix-signature") || request.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
    const expect = await hmacHex(secret, raw);
    if (!secret || !safeEqual(sig, expect))
      return jsonResponse(401, { error: "bad signature" });
  }
  let body = raw;
  if ((request.headers.get("content-type") || "").includes("json")) {
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      return jsonResponse(400, { error: "invalid JSON" });
    }
  }
  const headers = {};
  for (const [k, v] of request.headers.entries())
    if (!DROP_HEADERS.has(k))
      headers[k] = v;
  const { run, done } = engine.startRun(wid, { triggerNodeId: node.id, source: "webhook", payload: { body, query: Object.fromEntries(url.searchParams), headers, method } });
  await done;
  return jsonResponse(run.status === "succeeded" ? 200 : 500, { runId: run.id, status: run.status, output: run.output, error: run.error });
}
__name(handleHook, "handleHook");
__name2(handleHook, "handleHook");
__name22(handleHook, "handleHook");
__name222(handleHook, "handleHook");
__name2222(handleHook, "handleHook");
__name22222(handleHook, "handleHook");
__name222222(handleHook, "handleHook");
__name2222222(handleHook, "handleHook");
__name22222222(handleHook, "handleHook");
__name222222222(handleHook, "handleHook");
__name2222222222(handleHook, "handleHook");
__name22222222222(handleHook, "handleHook");