async function alert(env, msg) {
  const url = env.SENTRIX_ALERT_WEBHOOK || "";
  if (!url)
    return false;
  const m = `[${env.SENTRIX_INSTANCE_NAME || "sentrix"}] ${msg}`.slice(0, 1800);
  try {
    return (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: m, content: m }), signal: AbortSignal.timeout(5e3) })).ok;
  } catch {
    return false;
  }
}
__name(alert, "alert");
__name2(alert, "alert");
__name22(alert, "alert");
__name222(alert, "alert");
__name2222(alert, "alert");
__name22222(alert, "alert");
__name222222(alert, "alert");
__name2222222(alert, "alert");
__name22222222(alert, "alert");
__name222222222(alert, "alert");
__name2222222222(alert, "alert");
__name22222222222(alert, "alert");