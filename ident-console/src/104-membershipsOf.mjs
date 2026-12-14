async function membershipsOf(env, id) {
  const r = await env.DB.prepare("SELECT ws_id, role FROM members WHERE user_id = ?").bind(id).all();
  return r.results || [];
}
__name(membershipsOf, "membershipsOf");
__name2(membershipsOf, "membershipsOf");
__name22(membershipsOf, "membershipsOf");
__name222(membershipsOf, "membershipsOf");
__name2222(membershipsOf, "membershipsOf");
__name22222(membershipsOf, "membershipsOf");
__name222222(membershipsOf, "membershipsOf");
__name2222222(membershipsOf, "membershipsOf");
__name22222222(membershipsOf, "membershipsOf");
__name222222222(membershipsOf, "membershipsOf");
__name2222222222(membershipsOf, "membershipsOf");
__name22222222222(membershipsOf, "membershipsOf");