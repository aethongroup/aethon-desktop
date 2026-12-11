const nm=c=>{try{const n=new Intl.DisplayNames([c],{type:'language'}).of(c);return n.charAt(0).toUpperCase()+n.slice(1)}catch(e){return c}};
/* Languages this build can actually render. A language without a pack is not offered: the console
   used to list 98 and translate the rest through translate.googleapis.com at runtime, so with no
   connection - or a blocked endpoint, or a packaged app - a person picked German and got English
   under a German label. Offering a language is now a promise that its text ships with the app. */