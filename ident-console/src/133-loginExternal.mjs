async function loginExternal(env, readDoc2, writeDoc2, idn) {
  if (!idn.email || !idn.verified)
    throw err(403, "the provider did not confirm your email, so we cannot sign you in");
  const email = String(idn.email).trim().toLowerCase();
  let u = await byEmail(env, email);
  if (u) {
    if (u.disabled)
      throw err(403, "this account is turned off");
    if (!u.verified)
      await setVerified(env, u.id, true);
    return { token: await sign(env, u), expiresAt: new Date(Date.now() + TTL).toISOString() };
  }
  if (!(await getSettings(env, readDoc2)).signupOpen)
    throw err(403, "there is no account for " + email + " and sign-up is closed. Ask the owner to add you.");
  const r = await signup(env, readDoc2, writeDoc2, { name: idn.name || email.split("@")[0], email, password: rid(18) + "Aa1" }, "oauth");
  await setVerified(env, r.user.id, true);
  return { token: r.token, expiresAt: r.expiresAt };
}
__name(loginExternal, "loginExternal");
__name2(loginExternal, "loginExternal");
__name22(loginExternal, "loginExternal");
__name222(loginExternal, "loginExternal");
__name2222(loginExternal, "loginExternal");
__name22222(loginExternal, "loginExternal");
__name222222(loginExternal, "loginExternal");
__name2222222(loginExternal, "loginExternal");
__name22222222(loginExternal, "loginExternal");
__name222222222(loginExternal, "loginExternal");
__name2222222222(loginExternal, "loginExternal");
__name22222222222(loginExternal, "loginExternal");