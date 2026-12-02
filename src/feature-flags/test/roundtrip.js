// Round-trip test: run buildPage twice and check data, date and template survive
const fs=require('fs');
const h=fs.readFileSync(process.argv[2] || __dirname + "/../dist/feature-flag-accounts.html",'utf8');
const getJs=p=>p.slice(p.indexOf('<script>')+8,p.lastIndexOf('</script>'));
function load(page){
  const js=getJs(page);
  const f=new Function('document','window',js.replace(/\nqEl\.addEventListener[\s\S]*$/,'')+';return {DATA,ASOF,TPL,buildPage};');
  const el=()=>new Proxy(function(){},{get:(t,k)=>k==='value'?'':k==='appendChild'||k==='addEventListener'||k==='replaceChildren'||k==='append'||k==='insertRow'||k==='insertCell'?()=>el():el(),set:()=>true});
  return f({getElementById:()=>el(),createElement:()=>el(),querySelectorAll:()=>[]},{});
}
const g={atob:s=>Buffer.from(s,'base64').toString('binary'),TextDecoder};Object.assign(globalThis,g);
const a=load(h);
const p2=a.buildPage([["X","x",{Production:["AAAA"],Staging:["*"]}]],"2 Dec 2026 (live)");
const b=load(p2);
console.log('gen2',JSON.stringify(b.DATA),b.ASOF,b.TPL===a.TPL);
const p3=b.buildPage([["Y","y",{Production:["BBBB"],Staging:[]}]],"3 Dec 2026");
const c=load(p3);
console.log('gen3',JSON.stringify(c.DATA),c.ASOF,c.TPL===a.TPL);
