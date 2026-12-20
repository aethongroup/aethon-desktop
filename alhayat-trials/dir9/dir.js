(function(){
  /* One hue for the whole app - the stage light. Nothing animates it, so nothing
     restyles the document per frame. */
  var root = document.documentElement;
  function apply(){
    root.style.setProperty('--h', '170');
    root.style.setProperty('--s', '62%');
    root.style.setProperty('--l', '64%');
    root.style.setProperty('--bh', '197');
  }
  window.paint = function(){};
  apply();
})();
