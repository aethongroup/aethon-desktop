/* EON Android: runs the bundled app locally. Server calls go to the EON API with native HTTP (no website is loaded). */
(function(){
  var API='https://aethon-eon.pages.dev',C=window.Capacitor;
  var of=window.fetch.bind(window);
  window.fetch=function(u,o){return of(typeof u==='string'&&u.indexOf('/api/')===0?API+u:u,o)};
  function plug(n){return C&&C.Plugins&&C.Plugins[n]}
  window.aethonDesktop={
    beginAuth:function(){return new Promise(function(res){
      var A=plug('App'),B=plug('Browser');if(!A||!B){res(null);return}
      var done=false;A.addListener('appUrlOpen',function(ev){if(done)return;var m=/[?&]code=([0-9a-f]{64})/.exec(ev.url||'');if(m){done=true;try{B.close()}catch(e){}res(m[1])}});
      B.open({url:'https://aethongroup.pages.dev/?return='+encodeURIComponent('eon://auth')});
    })}
  };
})();
