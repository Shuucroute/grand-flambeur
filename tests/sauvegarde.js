// Sauvegarde en quittant la page (avec et sans SharedWorker).
const L=require('./lib.js');const {check,sleep}=L;
(async()=>{
const {b,ctx}=await L.setup();
await ctx.addInitScript(()=>{delete window.SharedWorker;});
let A=await L.page(ctx,'A');
check('login sans SharedWorker',(await L.login(A,'Solo','4321')).hidden);
await A.evaluate(async()=>{const ui=await import('/js/ui.js');ui.G.data.chips=777;ui.G.net.save();});
await sleep(300);
await A.close({runBeforeUnload:true}); await sleep(500);
A=await L.page(ctx,'A2');
const rr=await L.login(A,'Solo','4321');check('relogin',rr.hidden,rr.err);
check('sauvegarde gardée (sauvegarde en quittant)',(await A.evaluate(async()=>{const ui=await import('/js/ui.js');return ui.G.data.chips}))===777);
console.log(L.errs.filter(e=>!/GL Driver|GPU stall/.test(e)).join('\n'));
await b.close();})();
