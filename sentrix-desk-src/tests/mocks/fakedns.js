const dns=require('dns'),fs=require('fs');
dns.promises.resolveTxt=async(name)=>{let m={};try{m=JSON.parse(fs.readFileSync(process.env.SX_DNS_FILE||'/tmp/dns.json','utf8'))}catch{} if(!m[name])throw Object.assign(new Error('ENOTFOUND'),{code:'ENOTFOUND'}); return m[name].map(x=>[x]);};
