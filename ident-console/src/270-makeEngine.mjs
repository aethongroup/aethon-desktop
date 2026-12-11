function makeEngine(env, state, ws = "main", stored = {}, restricted2 = false) {
  const store = { data: state, save() {
  } };
  const engine = new import_engine.Engine({
    store,
    secrets: secretsOf(env, ws, stored),
    allowPrivate: false,
    keepInFlight: true,
    sleep: /* @__PURE__ */ __name2222222222((ms) => new Promise((r) => setTimeout(r, Math.min(Number(ms) || 0, 5e3))), "sleep")
  });
  engine.records = new D1Records(env.DB, ws);
  const OFF = new Set(String(env.SENTRIX_FEATURES_OFF || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
  engine.featureOff = (n) => OFF.has(String(n).toLowerCase());
  const smtp = engine.registry.get("email.smtp");
  if (smtp)
    engine.registry.set("email.smtp", {
      ...smtp,
      run: /* @__PURE__ */ __name2222222222(async () => {
        throw Object.assign(new Error("email.smtp needs the Node build: Cloudflare Workers cannot open SMTP. Use resend.email, sendgrid.email or gmail.send here."), { retryable: false });
      }, "run")
    });
  if (restricted2)
    for (const type of SENDING) {
      const node = engine.registry.get(type);
      if (node)
        engine.registry.set(type, { ...node, run: /* @__PURE__ */ __name2222222222(async () => {
          throw Object.assign(new Error(type + " is off on new accounts until your email is verified (verification is coming soon)."), { retryable: false });
        }, "run") });
    }
  return engine;
}
__name(makeEngine, "makeEngine");
__name2(makeEngine, "makeEngine");
__name22(makeEngine, "makeEngine");
__name222(makeEngine, "makeEngine");
__name2222(makeEngine, "makeEngine");
__name22222(makeEngine, "makeEngine");
__name222222(makeEngine, "makeEngine");
__name2222222(makeEngine, "makeEngine");
__name22222222(makeEngine, "makeEngine");
__name222222222(makeEngine, "makeEngine");
__name2222222222(makeEngine, "makeEngine");
__name22222222222(makeEngine, "makeEngine");