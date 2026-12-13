function changelog(limit = 20) {
  const out = [];
  let cur = null;
  for (const line of CHANGELOG_TEXT.split("\n")) {
    const h = /^##\s+(\d+\.\d+\.\d+)\s*(?:-\s*(.+))?$/.exec(line.trim());
    if (h) {
      cur = { version: h[1], date: (h[2] || "").trim(), items: [] };
      out.push(cur);
      continue;
    }
    const b = /^-\s+(.+)$/.exec(line.trim());
    if (b && cur) {
      const [en, ar] = b[1].split(" // ");
      cur.items.push({ en: en.trim(), ar: (ar || en).trim() });
    }
  }
  return out.slice(0, limit);
}
__name(changelog, "changelog");
__name2(changelog, "changelog");
__name22(changelog, "changelog");
__name222(changelog, "changelog");
__name2222(changelog, "changelog");
__name22222(changelog, "changelog");
__name222222(changelog, "changelog");
__name2222222(changelog, "changelog");
__name22222222(changelog, "changelog");
__name222222222(changelog, "changelog");
__name2222222222(changelog, "changelog");
__name22222222222(changelog, "changelog");