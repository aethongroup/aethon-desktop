'use strict';
// "Create with AI": turn a plain description into a workflow graph. The model's answer is checked by the same validator
// the editor uses, and the validator's complaints are sent back to the model (up to 3 tries), so what you get is always valid.
const { httpError } = require('./engine');
const { callModel } = require('./connectors/agent');
const { list: helpList } = require('./nodehelp');
const EXAMPLES = require('./nodeexamples.json');
const { TEMPLATES } = require('./templates');

const compact = (g) => JSON.stringify({ nodes: g.nodes.map(({ id, type, params }) => ({ id, type, params })), edges: g.edges.map(({ from, to, port }) => (port ? { from, to, port } : { from, to })) });
function systemPrompt(registry) {
  const lines = helpList().filter((h) => h && registry.has(h.type)).map((h) => `- ${h.type}: ${h.en} Example params: ${JSON.stringify(EXAMPLES[h.type] || {})}`);
  const ex = ['ai-lead-qualifier', 'form-to-airtable'].map((id, i) => { const t = TEMPLATES.find((x) => x.id === id); return t ? `Example ${i + 1}: ${JSON.stringify({ name: t.name, description: t.description, graph: JSON.parse(compact(t.graph)) })}` : ''; }).join('\n');
  return `You design Sentrix workflows. Reply with ONE JSON object and nothing else:
{"name": "short title", "description": "one sentence", "graph": {"nodes": [{"id": "snake_case_id", "type": "<node type>", "params": {}}], "edges": [{"from": "id", "to": "id", "port": "optional"}]}}
Rules:
- Start with exactly one trigger node: trigger.manual, trigger.webhook or trigger.cron.
- Use only the node types listed below, with the params shown in their example.
- Values may use templates: {{trigger.body.field}} for webhook input, {{nodes.<id>.output.<key>}} for the result of an earlier node, {{secrets.NAME}} for credentials, {{item}} inside logic.foreach.
- Never write real keys, tokens or passwords. Credentials always come from {{secrets.NAME}} with NAME in capitals and underscores (for example SLACK_URL).
- Branching nodes put a port on the edge: logic.if uses "true" and "false"; review.approval uses "approved" and "rejected".
- Keep it small (at most 10 nodes). Put a review.approval step before anything that spends money, deletes data or emails customers, unless the user says it should run unattended.
- For ai.agent, list the tools explicitly and give allow-lists (httpAllow, workflows). Never allow all URLs.
Node types:
${lines.join('\n')}
${ex}`;
}
function extractJson(text) {
  const t = String(text || ''), fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
  for (const c of [t.trim(), fence && fence[1].trim(), (/\{[\s\S]*\}/.exec(fence ? fence[1] : t) || [])[0]]) { if (!c) continue; try { const v = JSON.parse(c); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* try the next form */ } }
  return null;
}
const KEYLIKE = /^(sk-[A-Za-z0-9_-]{8,}|xox[abp]-[A-Za-z0-9-]{8,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{12,}|whsec_[A-Za-z0-9]{8,})$/;
function scrub(v, warnings) { // a model must never leave a real-looking credential in a workflow
  if (typeof v === 'string') { if (KEYLIKE.test(v.trim())) { warnings.push('a value that looked like a real key was replaced by {{secrets.API_KEY}}'); return '{{secrets.API_KEY}}'; } return v; }
  if (Array.isArray(v)) return v.map((x) => scrub(x, warnings));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x, warnings)]));
  return v;
}
function layout(g) { // x/y for the canvas, by depth from the trigger
  const depth = new Map(), kids = new Map(); for (const e of g.edges) (kids.get(e.from) || kids.set(e.from, []).get(e.from)).push(e.to);
  const q = g.nodes.filter((n) => n.type.startsWith('trigger.')).map((n) => (depth.set(n.id, 0), n.id));
  while (q.length) { const id = q.shift(); for (const k of kids.get(id) || []) if (!depth.has(k)) { depth.set(k, depth.get(id) + 1); q.push(k); } }
  const rows = new Map();
  for (const n of g.nodes) { const d = depth.get(n.id) || 0, r = rows.get(d) || 0; rows.set(d, r + 1); if (typeof n.x !== 'number') n.x = 20 + d * 210; if (typeof n.y !== 'number') n.y = 40 + r * 90; }
}

async function generateWorkflow({ engine, prompt, provider, apiKey, model, baseUrl, signal, allowPrivate }) {
  const cfg = { provider, apiKey, model, baseUrl, system: systemPrompt(engine.registry), maxTokens: 4096 };
  const st = { messages: [{ role: 'user', content: prompt }] }, usage = { in: 0, out: 0 };
  let errors = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await callModel(cfg, st, [], { signal, allowPrivate });
    usage.in += r.usage.in; usage.out += r.usage.out; st.messages.push(r.assistant);
    const out = extractJson(r.text), warnings = [];
    errors = [];
    if (!out || !out.graph) errors = ['The reply must be one JSON object with "name" and "graph".'];
    else {
      const graph = scrub(out.graph, warnings);
      if (Array.isArray(graph.nodes)) { for (const n of graph.nodes) if (n && typeof n === 'object' && !n.params) n.params = {}; layout({ nodes: graph.nodes.filter((n) => n && typeof n.type === 'string' && typeof n.id === 'string'), edges: Array.isArray(graph.edges) ? graph.edges.filter((e) => e && e.from && e.to) : [] }); }
      errors = engine.validate(graph);
      if (!errors.length) {
        const needs = [...new Set((JSON.stringify(graph).match(/\{\{\s*secrets\.([A-Za-z0-9_]+)/g) || []).map((x) => x.replace(/.*secrets\./, '')))];
        return { name: String(out.name || 'New workflow').slice(0, 80), description: String(out.description || '').slice(0, 300), graph, attempts: attempt, usage, warnings, needs };
      }
    }
    st.messages.push({ role: 'user', content: `The workflow has problems:\n${errors.slice(0, 10).map((e) => '- ' + (typeof e === 'string' ? e : JSON.stringify(e))).join('\n')}\nReturn the corrected full JSON object, nothing else.` });
  }
  throw httpError(422, 'could not produce a valid workflow from that description. Try describing it more simply.', errors.slice(0, 10).map((e) => (typeof e === 'string' ? e : JSON.stringify(e)))); // an array of strings, which is what the console shows
}
module.exports = { generateWorkflow, extractJson, scrub };
