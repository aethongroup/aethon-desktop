async function restricted(env, w) {
  if (!w || !w.public)
    return false;
  const u = w.owner ? await byId(env, w.owner) : null;
  return !(u && u.verified);
}
__name(restricted, "restricted");
__name2(restricted, "restricted");
__name22(restricted, "restricted");
__name222(restricted, "restricted");
__name2222(restricted, "restricted");
__name22222(restricted, "restricted");
__name222222(restricted, "restricted");
__name2222222(restricted, "restricted");
__name22222222(restricted, "restricted");
__name222222222(restricted, "restricted");
__name2222222222(restricted, "restricted");
__name22222222222(restricted, "restricted");