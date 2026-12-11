function hubVersion(entry) {
  const v = entry && String(entry.version || String(entry.tag || "").replace(/^.*-v/, ""));
  return /^\d+\.\d+\.\d+$/.test(v) ? v : null;
}
__name(hubVersion, "hubVersion");
__name2(hubVersion, "hubVersion");