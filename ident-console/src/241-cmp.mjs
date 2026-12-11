var cmp = /* @__PURE__ */ __name22222222222((a, b) => {
  const x = String(a).replace(/^v/, "").split(".").map(Number), y = String(b).replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0))
      return (x[i] || 0) - (y[i] || 0);
  }
  return 0;
}, "cmp");