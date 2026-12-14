async function txtRecords(name) {
  const r = await fetch("https://cloudflare-dns.com/dns-query?type=TXT&name=" + encodeURIComponent(name), { headers: { accept: "application/dns-json" } });
  if (!r.ok)
    return [];
  const j = await r.json().catch(() => ({}));
  return (j.Answer || []).filter((a) => a.type === 16).map((a) => String(a.data).replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
}
__name(txtRecords, "txtRecords");
__name2(txtRecords, "txtRecords");
__name22(txtRecords, "txtRecords");
__name222(txtRecords, "txtRecords");
__name2222(txtRecords, "txtRecords");
__name22222(txtRecords, "txtRecords");
__name222222(txtRecords, "txtRecords");
__name2222222(txtRecords, "txtRecords");
__name22222222(txtRecords, "txtRecords");
__name222222222(txtRecords, "txtRecords");
__name2222222222(txtRecords, "txtRecords");
__name22222222222(txtRecords, "txtRecords");