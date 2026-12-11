var hero=document.getElementById('hero');
if(os==='ios'){hero.setAttribute('href','#ios');document.querySelector('[data-os=ios]').scrollIntoView}else if(osName){var lbl='Download for '+osName;if(LANG==='ar')lbl=AR[lbl]||lbl;hero.textContent=lbl}
if(os==='mac')hero.setAttribute('href','#mac');