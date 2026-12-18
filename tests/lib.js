const {chromium}=require(process.env.PLAYWRIGHT||'/opt/node22/lib/node_modules/playwright');
const URL=process.env.GAME_URL||'http://127.0.0.1:8099/';
async function setup(){
  const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
  const ctx=await b.newContext({viewport:{width:1100,height:700}});
  ctx.setDefaultTimeout(+process.env.PW_TIMEOUT||120000); ctx.setDefaultNavigationTimeout(+process.env.PW_TIMEOUT||120000); // rendu 3D logiciel lent avec plusieurs onglets
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js',r=>r.fulfill({path:(process.env.THREE_JS||'/tmp/t/node_modules/three/build/three.module.min.js'),contentType:'text/javascript'}));
  await ctx.route('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/**',r=>{const u=r.request().url().split('/examples/jsm/')[1];r.fulfill({path:(process.env.THREE_JSM||'/tmp/t/node_modules/three/examples/jsm/')+u,contentType:'text/javascript'})});
  await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  await ctx.route('https://fonts.gstatic.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  return {b,ctx};
}
const errs=[];
async function page(ctx,label){
  const p=await ctx.newPage(); p.label=label;
  p.on('pageerror',e=>errs.push(label+' ERR '+e.message));
  p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(label+' CON '+m.text())});
  await p.goto(URL+'index.html'); await p.waitForTimeout(1500);
  return p;
}
async function login(p,name,pin){
  await p.fill('#lname',name); await p.fill('#lpin',pin); await p.click('#lgo');
  await p.waitForTimeout(1200);
  return p.evaluate(()=>({err:document.getElementById('lerr').textContent, hidden:document.getElementById('login').hidden}));
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;
function check(name,ok,info){console.log((ok?'OK   ':'FAIL ')+name+(info!==undefined?' :: '+JSON.stringify(info):''));if(!ok)fails++;}
module.exports={setup,page,login,sleep,check,errs,get fails(){return fails}};
