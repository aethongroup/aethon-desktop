var allowed = /* @__PURE__ */ __name22222222222((role, method, seg) => {
  if (seg[0] === "users" || seg[0] === "secrets")
    return role === "admin";
  if (seg[0] === "runs" && method === "DELETE")
    return role === "admin";
  if (method === "GET" || method === "HEAD")
    return true;
  return role === "admin" || role === "editor";
}, "allowed");