#!/usr/bin/env node
/* HOLD A STREAM OPEN AND WATCH WHETHER IT STAYS IN PRESENCE.
 *
 * The room's presence is a list the server prunes: prune() drops any client whose `seen` is older than ALIVE_MS,
 * and ping() only refreshes a row that still exists. So a beat slower than the window silently removes a live
 * client from everyone's list, and its next ping does not bring it back. That is the failure this watches for,
 * from the server end: one stream, pinging on the same cadence the page uses, recording every presence event and
 * whether its own device is in it.
 *
 * usage: node check/presence-soak.mjs --token <account token> [--minutes 60] [--base <room base>] [--beat 60000]
 *        (an account is required: the events route refuses a stream with no token)
 * exit: 0 if the client never went missing from presence, 1 if it did, 2 if the stream could not be opened.
 */
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const BASE = arg("--base", "https://alhayat-room.aethongroup.workers.dev/room/hayat");
const TOKEN = arg("--token", "");
const MINUTES = Number(arg("--minutes", "60"));
const BEAT = Number(arg("--beat", "60000"));
if (!TOKEN) { console.error("usage: presence-soak.mjs --token <token> [--minutes 60]"); process.exit(2); }

const device = "soak-" + Math.random().toString(36).slice(2, 8);
const started = Date.now();
const log = (line) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(7)}s  ${line}`);
let presenceEvents = 0, timesMissing = 0, lastSeenAt = Date.now(), lastPresence = null, beatTimer = null, done = false;

const beat = () => {
  fetch(`${BASE}/ping`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ device }) })
    .then((r) => log(`ping ${r.status}`)).catch((e) => log(`ping failed: ${e.message}`));
  beatTimer = setTimeout(beat, Math.round(BEAT * (1 + Math.random() * 0.2)));
};

const finish = (code) => {
  if (done) return; done = true;
  clearTimeout(beatTimer);
  const mins = ((Date.now() - started) / 60000).toFixed(1);
  log(`verdict: ${presenceEvents} presence events over ${mins} min, ${timesMissing} of them without this device; last list ${JSON.stringify(lastPresence)}`);
  process.exit(code);
};

setTimeout(() => finish(timesMissing ? 1 : 0), MINUTES * 60000);
process.on("SIGTERM", () => finish(timesMissing ? 1 : 0));
process.on("SIGINT", () => finish(timesMissing ? 1 : 0));

log(`opening ${BASE}/events as ${device}, beat ${BEAT}ms, for ${MINUTES} min`);
const res = await fetch(`${BASE}/events?device=${encodeURIComponent(device)}&token=${encodeURIComponent(TOKEN)}`);
if (!res.ok || !res.body) { log(`the stream did not open: HTTP ${res.status}`); process.exit(2); }
log(`stream open: HTTP ${res.status}`);
beat();

const reader = res.body.getReader();
const decoder = new TextDecoder();
let buf = "";
while (true) {
  const { value, done: end } = await reader.read();
  if (end) { log("the stream ended by itself"); finish(timesMissing ? 1 : 0); break; }
  buf += decoder.decode(value, { stream: true });
  let i;
  while ((i = buf.indexOf("\n\n")) >= 0) {
    const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
    const ev = (chunk.match(/^event: (.+)$/m) || [])[1];
    const data = (chunk.match(/^data: (.+)$/m) || [])[1];
    if (!ev || !data) continue;
    if (ev === "presence") {
      presenceEvents++;
      let people = [];
      try { people = (JSON.parse(data).people || []).map((p) => p.id); } catch {}
      lastPresence = people;
      const me = people.indexOf(device) >= 0;
      if (!me) timesMissing++;
      log(`presence #${presenceEvents}: ${people.length} present, this device ${me ? "IN" : "MISSING"} [${people.join(", ")}]`);
    } else if (ev === "hello") {
      log(`hello: ${data.slice(0, 120)}`);
    }
  }
}
