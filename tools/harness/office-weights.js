(() => {
  try {
    const now = Date.now();
    const mk = (from, text, minAgo) => ({ from, text, at: now - minAgo * 60000 });
    state.officeMsgs = [
      mk('student', 'السلام عليكم، عايز أعرف مواعيد حصة الانجليزي الأسبوع الجاي.', 120),
      mk('centre', 'وعليكم السلام. حصة الانجليزي يوم السبت الساعة ٤ العصر.', 110),
      mk('student', 'تمام، والمدرّس هو نفس المدرّس اللي فات؟', 60),
      mk('centre', 'أيوه، نفس المدرّس. لو عايز تغيّر الموعد قول لنا قبل السبت.', 55),
      mk('student', 'شكرًا.', 5),
      mk('centre', 'العفو.', 4)
    ];
    state.officeErr = null; render();
  } catch (e) { return { seedFailed: String(e) }; }
  const cs = (el) => getComputedStyle(el);
  const rows = [...document.querySelectorAll('.office-thread .srow')];
  const m = rows.map((r) => { const b = r.getBoundingClientRect(); const em = r.querySelector('em'); const bEl = r.querySelector('b');
    return { me: r.classList.contains('me'), h: Math.round(b.height), w: Math.round(b.width), top: Math.round(b.top),
      bFont: bEl ? cs(bEl).fontSize : null, bWeight: bEl ? cs(bEl).fontWeight : null, emFont: em ? cs(em).fontSize : null,
      emColor: em ? cs(em).color : null, bg: cs(r).backgroundColor, pad: cs(r).padding }; });
  const gaps = m.slice(1).map((x, i) => x.top - (m[i].top + m[i].h));
  const uniq = (k) => [...new Set(m.map((x) => x[k]))];
  return { count: m.length, heights: m.map((x) => x.h), gaps, widths: uniq('w'), emFont: uniq('emFont'), bFont: uniq('bFont'),
    bWeight: uniq('bWeight'), bgs: uniq('bg'), emColors: uniq('emColor'), pads: uniq('pad'), rows: m };
})()
