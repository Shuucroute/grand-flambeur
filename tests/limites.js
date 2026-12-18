// Limite de 10 joueurs et ménage des joueurs fantômes / vieux messages.
const L=require('./lib.js');const {check,sleep}=L;
(async()=>{
const {b,ctx}=await L.setup();
const A=await L.page(ctx,'A');
check('login A',(await L.login(A,'Aaa','1111')).hidden);
// 9 faux joueurs frais + 1 fantôme vieux de 40 s
await A.evaluate(async()=>{const ui=await import('/js/ui.js');const db=ui.G.net.db;const now=db.now();
 for(let i=0;i<9;i++) await db.set('players/fake'+i,{n:'F'+i,x:0,z:0,t:now+60000});
 await db.set('players/ghost',{n:'G',x:0,z:0,t:now-40000});
 db.push('feed',{ty:'chat',d:{m:'vieux'},f:'x',t:now-120000});});
const B=await L.page(ctx,'B');
const r=await L.login(B,'Nouveau','2222');
check('11e joueur refusé (casino plein)',!r.hidden&&/plein/.test(r.err),r.err);
await sleep(21000);
const left=await A.evaluate(async()=>{const ui=await import('/js/ui.js');const db=ui.G.net.db;return {ghost:await db.get('players/ghost'),feed:Object.values(await db.get('feed')||{}).filter(x=>x.t<db.now()-60000).length}});
check('fantôme et vieux messages effacés',left.ghost===null&&left.feed===0,left);
await A.evaluate(async()=>{const ui=await import('/js/ui.js');const db=ui.G.net.db;for(let i=0;i<9;i++) await db.remove('players/fake'+i)});
console.log(L.errs.filter(e=>!/GL Driver|GPU stall/.test(e)).join('\n'));
await b.close();})();
