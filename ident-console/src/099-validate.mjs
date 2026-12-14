function validate({ name, email, password, role }, partial = false) {
  const bad2 = [];
  if (!partial || name !== void 0) {
    if (!name || !String(name).trim() || String(name).length > 80)
      bad2.push("name is required (max 80 characters)");
  }
  if (!partial || email !== void 0) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "")))
      bad2.push("a valid email is required");
  }
  if (!partial || password !== void 0) {
    if (typeof password !== "string" || password.length < 8 || password.length > 200)
      bad2.push("password must be 8 to 200 characters");
  }
  if (!partial || role !== void 0) {
    if (!ROLES.includes(role))
      bad2.push("role must be one of " + ROLES.join(", "));
  }
  if (bad2.length)
    throw err(400, "invalid user", bad2);
}
__name(validate, "validate");
__name2(validate, "validate");
__name22(validate, "validate");
__name222(validate, "validate");
__name2222(validate, "validate");
__name22222(validate, "validate");
__name222222(validate, "validate");
__name2222222(validate, "validate");
__name22222222(validate, "validate");
__name222222222(validate, "validate");
__name2222222222(validate, "validate");
__name22222222222(validate, "validate");