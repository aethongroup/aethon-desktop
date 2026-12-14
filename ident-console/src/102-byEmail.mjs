async function byEmail(env, email) {
  return env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(String(email).trim().toLowerCase()).first();
}
__name(byEmail, "byEmail");
__name2(byEmail, "byEmail");
__name22(byEmail, "byEmail");
__name222(byEmail, "byEmail");
__name2222(byEmail, "byEmail");
__name22222(byEmail, "byEmail");
__name222222(byEmail, "byEmail");
__name2222222(byEmail, "byEmail");
__name22222222(byEmail, "byEmail");
__name222222222(byEmail, "byEmail");
__name2222222222(byEmail, "byEmail");
__name22222222222(byEmail, "byEmail");