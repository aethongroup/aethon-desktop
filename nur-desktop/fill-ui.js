/* Cache-fill with real byte progress: resumes, survives a screen lock, retries from where it stopped. */
(function () {
  var CACHE = 'mk-audio-v4', KEY = 'mk-fill-v1';
  var el = null, running = false;

  function st() { try { return JSON.parse(localStorage.getItem(KEY)) || { done: {}, bytes: 0 } } catch (e) { return { done: {}, bytes: 0 } } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch (e) {} }
  function mb(n) { return (n / 1048576).toFixed(1) }

  function ui() {
    if (el) return el;
    el = document.createElement('div');
    el.id = 'mk-fill'; el.className = 'mk-fill'; el.hidden = true;
    el.innerHTML = '<div class="mk-fill-card">' +
      '<div class="mk-fill-lbl">تحضير القصص للعمل بدون إنترنت</div>' +
      '<div class="mk-fill-lbl2">Preparing the stories for offline use</div>' +
      '<div class="mk-fill-bar"><i></i></div>' +
      '<div class="mk-fill-line" dir="rtl"><b>٠٪</b></div>' +
      '<div class="mk-fill-msg" hidden></div>' +
      '<button class="mk-fill-btn" type="button" hidden>إعادة المحاولة · Retry</button>' +
      '</div>';
    document.body.appendChild(el);
    return el;
  }

  var AR = {'0':'٠','1':'١','2':'٢','3':'٣','4':'٤','5':'٥','6':'٦','7':'٧','8':'٨','9':'٩'};
  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[d] }) }
  function isAr() { return (document.documentElement.lang || 'ar').indexOf('ar') === 0 }
  function paint(done, total, bytesDone, bytesTotal, pct) {
    var e = ui(); e.hidden = false;
    var p = Math.round(pct || 0);
    e.querySelector('.mk-fill-bar i').style.width = (pct || 0).toFixed(1) + '%';
    var line = e.querySelector('.mk-fill-line');
    if (isAr()) {
      line.setAttribute('dir', 'rtl');
      line.innerHTML = '<b>' + ar(p) + '٪</b> · ' + ar(done) + ' من ' + ar(total) + ' ملف · ' + ar(mb(bytesDone)) + ' من ' + ar(mb(bytesTotal)) + ' ميجا';
    } else {
      line.setAttribute('dir', 'ltr');
      line.innerHTML = '<b>' + p + '%</b> · ' + done + ' of ' + total + ' files · ' + mb(bytesDone) + ' of ' + mb(bytesTotal) + ' MB';
    }
  }

  function fail(msg) {
    var e = ui(); e.hidden = false;
    var m = e.querySelector('.mk-fill-msg'); m.hidden = false; m.textContent = msg;
    var b = e.querySelector('.mk-fill-btn'); b.hidden = false;
    b.onclick = function () { m.hidden = true; b.hidden = true; run(true); };
  }

  function run(force) {
    if (running) return; running = true;
    fetch('data/fill.json').then(function (r) { return r.json() }).then(function (man) {
      var s = st(), total = man.files.length, bytesTotal = man.total;
      var doneCount = 0, bytesDone = 0;
      man.files.forEach(function (f) { if (s.done[f[0]]) { doneCount++; bytesDone += f[1] } });
      paint(doneCount, total, bytesDone, bytesTotal, bytesTotal ? bytesDone / bytesTotal * 100 : 0);
      if (doneCount >= total && !force) { ui().hidden = true; running = false; return; }
      caches.open(CACHE).then(function (cache) {
        var i = 0;
        function next() {
          while (i < man.files.length && s.done[man.files[i][0]]) i++;
          if (i >= man.files.length) { running = false; ui().hidden = true; return; }
          var name = man.files[i][0], size = man.files[i][1];
          var url = 'audio/' + name;
          fetch(url, { cache: 'no-store' }).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            var reader = res.body.getReader(), got = 0;
            var chunks = [];
            function pump() {
              return reader.read().then(function (r) {
                if (r.done) return;
                got += r.value.length; chunks.push(r.value);
                bytesDone += r.value.length;
                paint(doneCount, total, bytesDone, bytesTotal, bytesTotal ? bytesDone / bytesTotal * 100 : 0);
                return pump();
              });
            }
            return pump().then(function () {
              var blob = new Blob(chunks, { type: 'audio/mpeg' });
              return cache.put(url, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } }));
            });
          }).then(function () {
            s.done[name] = 1; s.bytes = bytesDone; save(s); doneCount++; i++;
            paint(doneCount, total, bytesDone, bytesTotal, bytesTotal ? bytesDone / bytesTotal * 100 : 0);
            next();
          }).catch(function (err) {
            save(s); running = false;
            fail('توقف التحميل عند ' + doneCount + ' من ' + total + ' · Stopped at ' + doneCount + ' of ' + total + ' (' + err.message + ')');
          });
        }
        next();
      });
    }).catch(function (e) { running = false; fail('تعذّر بدء التحميل · Could not start (' + e.message + ')'); });
  }

  window.MK_FILL = { start: run, state: st };
})();
