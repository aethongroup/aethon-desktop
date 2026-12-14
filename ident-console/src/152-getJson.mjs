async function getJson(url, headers) {
  const r = await fetch(url, { redirect: "manual", headers: { accept: "application/json", "user-agent": "sentrix", ...headers } });
  if (!r.ok)
    throw fail(502, "provider error: " + r.status);
  return r.json();
}
__name(getJson, "getJson");
__name2(getJson, "getJson");
__name22(getJson, "getJson");
__name222(getJson, "getJson");
__name2222(getJson, "getJson");
__name22222(getJson, "getJson");
__name222222(getJson, "getJson");
__name2222222(getJson, "getJson");
__name22222222(getJson, "getJson");
__name222222222(getJson, "getJson");
__name2222222222(getJson, "getJson");
__name22222222222(getJson, "getJson");