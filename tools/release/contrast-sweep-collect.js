// The collector, kept in its own file so it is plain JavaScript rather than a string inside a template
// literal: escapes inside a template are processed by the outer parser, and a regex written there arrives
// in the page with its backslashes eaten. This file is read and evaluated as-is.
(() => {
  const out = []; const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('[hidden]')) continue;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!own) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6 || r.bottom < 0 || r.top > window.innerHeight) continue;
    const m = cs.color.match(/rgba?\(([^)]+)\)/); if (!m) continue;
    const p = m[1].split(/[,\s\/]+/).filter(Boolean).map(Number);
    if (p.length < 3 || p.slice(0, 3).some(n => !Number.isFinite(n))) continue;
    const sel = el.tagName.toLowerCase() + '.' + (el.className && typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
    const key = sel + p.join(',') + Math.round(r.x) + Math.round(r.y);
    if (seen.has(key)) continue; seen.add(key);
    out.push({ sel, text: (el.textContent || '').trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height,
      r: p[0], g: p[1], b: p[2], size: parseFloat(cs.fontSize), bold: parseInt(cs.fontWeight, 10) >= 600 });
  }
  return out;
})()
