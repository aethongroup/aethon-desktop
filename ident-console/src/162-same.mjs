var same = /* @__PURE__ */ __name22222222222((a, b) => {
  a = String(a);
  b = String(b);
  if (a.length !== b.length)
    return false;
  let r = 0;
  for (let i = 0; i < a.length; i++)
    r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}, "same");