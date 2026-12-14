async function postForm(url, params) {
  const r = await fetch(url, { redirect: "manual", method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams(params).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error)
    throw fail(502, "provider error: " + (j.error_description || j.error || r.status));
  return j;
}
__name(postForm, "postForm");
__name2(postForm, "postForm");
__name22(postForm, "postForm");
__name222(postForm, "postForm");
__name2222(postForm, "postForm");
__name22222(postForm, "postForm");
__name222222(postForm, "postForm");
__name2222222(postForm, "postForm");
__name22222222(postForm, "postForm");
__name222222222(postForm, "postForm");
__name2222222222(postForm, "postForm");
__name22222222222(postForm, "postForm");