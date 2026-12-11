async function discover(c) {
  const d = await getJson(trim(c.issuer) + "/.well-known/openid-configuration");
  if (trim(d.issuer) !== trim(c.issuer))
    throw fail(502, "the OpenID issuer does not match its own configuration");
  for (const k of ["authorization_endpoint", "token_endpoint"])
    if (!/^https:\/\//.test(d[k] || ""))
      throw fail(502, "the provider endpoints must use https");
  return d;
}
__name(discover, "discover");
__name2(discover, "discover");
__name22(discover, "discover");
__name222(discover, "discover");
__name2222(discover, "discover");
__name22222(discover, "discover");
__name222222(discover, "discover");
__name2222222(discover, "discover");
__name22222222(discover, "discover");
__name222222222(discover, "discover");
__name2222222222(discover, "discover");
__name22222222222(discover, "discover");