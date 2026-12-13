function secured(res) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS))
    if (!h.has(k))
      h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
__name(secured, "secured");
__name2(secured, "secured");
__name22(secured, "secured");
__name222(secured, "secured");
__name2222(secured, "secured");
__name22222(secured, "secured");
__name222222(secured, "secured");
__name2222222(secured, "secured");
__name22222222(secured, "secured");
__name222222222(secured, "secured");
__name2222222222(secured, "secured");
__name22222222222(secured, "secured");