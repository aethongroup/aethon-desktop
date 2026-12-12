function hubVersion(entry) {
  if (!entry)
    return null;
  // The number a visitor reads has to be the number of the file the button serves, so it is read out of
  // that file's own path first: .../ident-v2.2.32/IDENT-Setup.exe names the release the download resolves
  // to. A separate version field is a second place the number lives, and on 2026-12-12 it was one to two
  // builds behind the path beside it.
  const fromUrl = String(entry.url || "").match(/-v(\d+\.\d+\.\d+)\//);
  const v = String(fromUrl && fromUrl[1] || entry.version || String(entry.tag || "").replace(/^.*-v/, ""));
  return /^\d+\.\d+\.\d+$/.test(v) ? v : null;
}
__name(hubVersion, "hubVersion");
__name2(hubVersion, "hubVersion");
