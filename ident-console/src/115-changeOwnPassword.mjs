async function changeOwnPassword(env, u, current, password) {
  validate({ password }, true);
  if (!same(await pbkdf2(current || "", u.salt), u.hash))
    throw err(403, "current password is wrong");
  const salt = rid(16);
  await env.DB.prepare("UPDATE users SET salt = ?, hash = ?, tv = tv + 1 WHERE id = ?").bind(salt, await pbkdf2(password, salt), u.id).run();
  return sign(env, { ...u, tv: u.tv + 1 });
}
__name(changeOwnPassword, "changeOwnPassword");
__name2(changeOwnPassword, "changeOwnPassword");
__name22(changeOwnPassword, "changeOwnPassword");
__name222(changeOwnPassword, "changeOwnPassword");
__name2222(changeOwnPassword, "changeOwnPassword");
__name22222(changeOwnPassword, "changeOwnPassword");
__name222222(changeOwnPassword, "changeOwnPassword");
__name2222222(changeOwnPassword, "changeOwnPassword");
__name22222222(changeOwnPassword, "changeOwnPassword");
__name222222222(changeOwnPassword, "changeOwnPassword");
__name2222222222(changeOwnPassword, "changeOwnPassword");
__name22222222222(changeOwnPassword, "changeOwnPassword");