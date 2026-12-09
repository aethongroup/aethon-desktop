import io

p = 'app.js'
s = io.open(p, encoding='utf-8').read()

# 1. extra days + capped acknowledgement are part of the plan's arithmetic
old = """    var elapsed = paused"""
new = """    var totalDays = kh.days + (kh.extra || 0);
    var elapsed = paused"""
assert old in s
s = s.replace(old, new, 1)

old = """    var remainingDays = Math.max(1, kh.days - elapsed);"""
new = """    var remainingDays = Math.max(1, totalDays - elapsed);"""
assert old in s
s = s.replace(old, new, 1)

old = """    var endOffset = kh.days - 1 + pausedDays"""
new = """    var endOffset = totalDays - 1 + pausedDays"""
assert old in s
s = s.replace(old, new, 1)

old = """      from: read + 1, to: read + todayPortion, todayDone: (+log[todayISO()] || 0),"""
new = """      from: read + 1, to: read + todayPortion, todayDone: (+log[todayISO()] || 0),
      totalDays: totalDays, extra: kh.extra || 0, cappedAck: !!kh.cappedAck,"""
assert old in s
s = s.replace(old, new, 1)

# 2. the cap note becomes two real choices
old = """      if (st.need > st.cap) {
        var needDays = Math.ceil(st.remaining / st.cap);
        html += '<p class="fav-ref" style="padding:8px 2px 0;color:var(--ink)">' +"""
new = """      if (st.need > st.cap && st.cappedAck) {
        html += '<p class="fav-ref" style="padding:8px 2px 0">' +
          (ar ? 'تقرأ الحد ' + num(st.cap) + ' صفحة في اليوم حتى تُتمّ.'
              : 'Reading the cap of ' + num(st.cap) + ' pages a day until it is finished.') + '</p>';
      }
      if (st.need > st.cap && !st.cappedAck) {
        var needDays = Math.ceil(st.remaining / st.cap);
        html += '<p class="fav-ref" style="padding:8px 2px 0;color:var(--ink)">' +"""
assert old in s
s = s.replace(old, new, 1)

# the two buttons, right after that sentence
old = """                ' more days from today, or you read ' + num(st.cap) + ' and finish later.') + '</p>';
      }"""
new = """                ' more days from today, or you read ' + num(st.cap) + ' and finish later.') + '</p>' +
          '<div class="q-tools" style="margin-top:8px">' +
          '<button class="btn btn-primary" type="button" id="khExtend">' +
          (ar ? 'امدد ' + num(needDays) + ' يومًا' : 'Extend by ' + num(needDays) + ' days') + '</button>' +
          '<button class="btn btn-secondary" type="button" id="khKeep">' +
          (ar ? 'اقرأ ' + num(st.cap) + ' واستمر' : 'Read ' + num(st.cap) + ' and continue') + '</button>' +
          '</div>';
      }"""
assert old in s
s = s.replace(old, new, 1)

# 3. the two handlers
old = """    if (e.target.closest('#khPause')) {"""
new = """    if (e.target.closest('#khExtend')) {
      var ste = khState();
      if (ste) {
        state.kh.extra = (state.kh.extra || 0) + Math.ceil(ste.remaining / ste.cap);
        delete state.kh.cappedAck;
        khSave();
        renderKhatma();
      }
      return;
    }
    if (e.target.closest('#khKeep')) {
      state.kh.cappedAck = true;
      khSave();
      renderKhatma();
      return;
    }
    if (e.target.closest('#khPause')) {"""
assert old in s
s = s.replace(old, new, 1)

# 4. the plan header counts the extra days too
old = """      num(state.kh.days) + (ar ? ' يومًا' : ' days') + '</span></div><ul class="fav-list">';"""
new = """      num(st.totalDays) + (ar ? ' يومًا' : ' days') + '</span></div><ul class="fav-list">';"""
assert old in s
s = s.replace(old, new, 1)

# 5. restart clears them
old = """      state.kh.pauseDays = 0;
      delete state.kh.paused;"""
new = """      state.kh.pauseDays = 0;
      delete state.kh.paused;
      delete state.kh.extra;
      delete state.kh.cappedAck;"""
assert old in s
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('cap message: two buttons (extend / read the cap), extra days tracked in the plan')
