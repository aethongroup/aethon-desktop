var entry_default = {
  async fetch(request, env, ctx) {
    return secured(await handler.fetch(request, env, ctx));
  },
  scheduled: /* @__PURE__ */ __name2222222222((event, env, ctx) => handler.scheduled(event, env, ctx), "scheduled")
};
export {
  entry_default as default
};
//# sourceMappingURL=worker.js.map
