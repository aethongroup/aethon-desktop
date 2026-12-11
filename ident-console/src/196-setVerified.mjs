async function setVerified(env, id, v) {
  await env.DB.prepare("UPDATE users SET verified = ? WHERE id = ?").bind(v ? 1 : 0, id).run();
}
__name(setVerified, "setVerified");
__name2(setVerified, "setVerified");
__name22(setVerified, "setVerified");
__name222(setVerified, "setVerified");
__name2222(setVerified, "setVerified");
__name22222(setVerified, "setVerified");
__name222222(setVerified, "setVerified");
__name2222222(setVerified, "setVerified");
__name22222222(setVerified, "setVerified");
__name222222222(setVerified, "setVerified");
__name2222222222(setVerified, "setVerified");
__name22222222222(setVerified, "setVerified");