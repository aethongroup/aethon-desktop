async function verifyEmail(env, u, code) {
  if (u.verified)
    return true;
  if (!u.ver_code || !same(String(code || "").trim(), u.ver_code))
    throw err(400, "wrong code");
  await env.DB.prepare("UPDATE users SET verified = 1, ver_code = NULL WHERE id = ?").bind(u.id).run();
  return true;
}
__name(verifyEmail, "verifyEmail");
__name2(verifyEmail, "verifyEmail");
__name22(verifyEmail, "verifyEmail");
__name222(verifyEmail, "verifyEmail");
__name2222(verifyEmail, "verifyEmail");
__name22222(verifyEmail, "verifyEmail");
__name222222(verifyEmail, "verifyEmail");
__name2222222(verifyEmail, "verifyEmail");
__name22222222(verifyEmail, "verifyEmail");
__name222222222(verifyEmail, "verifyEmail");
__name2222222222(verifyEmail, "verifyEmail");
__name22222222222(verifyEmail, "verifyEmail");