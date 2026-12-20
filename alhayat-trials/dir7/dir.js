(function(){
  /* Colour says where you are: the accent is the section's own hue. Written only when it
     changes - the shipped build rewrote four custom properties on :root every animation
     frame, which restyled the whole document 50-60 times a second. */
  var HUES = { welcome:262, room:190, subjects:215, code:262, lesson:165, settings:210 };
  var SAT = { welcome:56, room:58, subjects:56, code:56, lesson:58, settings:12 };
  var LIG = { welcome:72, room:70, subjects:72, code:72, lesson:68, settings:66 };
  var root = document.documentElement;
  var lastKey = '';
  function sectionOf(r){
    if (!r) return 'room';
    if (r.indexOf('lesson') === 0 || r.indexOf('subject') === 0) return 'lesson';
    return r.split('/')[0];
  }
  function apply(){
    var sec = sectionOf((typeof state !== 'undefined' && state.route) || 'room');
    if (sec === lastKey) return;
    lastKey = sec;
    var h = HUES[sec] || 190;
    root.style.setProperty('--h', String(h));
    root.style.setProperty('--s', (SAT[sec] || 58) + '%');
    root.style.setProperty('--l', (LIG[sec] || 70) + '%');
    root.style.setProperty('--bh', '215');
  }
  window.paint = function(){ apply(); };      /* the shipped rotation becomes this */
  var r0 = window.render;
  if (typeof r0 === 'function') window.render = function(){ var out = r0.apply(this, arguments); apply(); return out; };
  apply();
})();
