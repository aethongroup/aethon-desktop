function keyOf(request) {
  const auth = request.headers.get("authorization") || "";
  const bearer = auth.replace(/^Bearer\s+/i, "");
  if (bearer)
    return bearer;
  const header = request.headers.get("x-api-key");
  if (header)
    return header;
  const cookie = request.headers.get("cookie") || "";
  const m = new RegExp("(?:^|;\\s*)" + KEEP + "=([^;]+)").exec(cookie);
  return m ? decodeURIComponent(m[1]) : "";
}
__name(keyOf, "keyOf");
__name2(keyOf, "keyOf");
__name22(keyOf, "keyOf");
__name222(keyOf, "keyOf");
__name2222(keyOf, "keyOf");
__name22222(keyOf, "keyOf");
__name222222(keyOf, "keyOf");
__name2222222(keyOf, "keyOf");
__name22222222(keyOf, "keyOf");
__name222222222(keyOf, "keyOf");
__name2222222222(keyOf, "keyOf");
__name22222222222(keyOf, "keyOf");