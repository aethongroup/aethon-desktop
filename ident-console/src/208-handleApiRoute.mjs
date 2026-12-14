async function handleApiRoute({ request, url, path, env, engine, principal }) {
  const seg = path.split("/").filter(Boolean).slice(1);
  const method = request.method.toUpperCase();
  const readJson = /* @__PURE__ */ __name22222222222(async () => {
    const text = await request.text();
    if (!text)
      return {};
    try {
      return JSON.parse(text);
    } catch {
      throw Object.assign(new Error("invalid JSON body"), { status: 400 });
    }
  }, "readJson");
  const waitQuery = new URLSearchParams(url.searchParams);
  waitQuery.set("wait", "1");
  const r = await (0, import_api.handleApi)(engine, method, seg, waitQuery, readJson, principal.isKey ? "api-key" : principal.user.email);
  if (!r)
    return jsonResponse(404, { error: "not found" });
  return jsonResponse(r.status, r.body);
}
__name(handleApiRoute, "handleApiRoute");
__name2(handleApiRoute, "handleApiRoute");
__name22(handleApiRoute, "handleApiRoute");
__name222(handleApiRoute, "handleApiRoute");
__name2222(handleApiRoute, "handleApiRoute");
__name22222(handleApiRoute, "handleApiRoute");
__name222222(handleApiRoute, "handleApiRoute");
__name2222222(handleApiRoute, "handleApiRoute");
__name22222222(handleApiRoute, "handleApiRoute");
__name222222222(handleApiRoute, "handleApiRoute");
__name2222222222(handleApiRoute, "handleApiRoute");
__name22222222222(handleApiRoute, "handleApiRoute");