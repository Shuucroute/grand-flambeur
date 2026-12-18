// Test multijoueur local (3 onglets du même navigateur, serveur local du jeu).
// Lancer le site : npx http-server . -p 8099   puis : node tests/multijoueur.js
// Variables : GAME_URL, PLAYWRIGHT (chemin du module playwright), THREE_JS (copie locale de three.module.min.js)
// Test multijoueur local : 3 onglets, même navigateur
const L=require('./lib.js');
const {check,sleep}=L;
const G=p=>p.evaluate(async()=>{const ui=await import('/js/ui.js');return {chips:ui.G.data.chips,cash:ui.G.data.cash,id:ui.G.net.id}});
const prep=(p,chips)=>p.evaluate(async(c)=>{const ui=await import('/js/ui.js');ui.G.data.level=12;ui.G.data.xp=21000;ui.G.data.chips=c;ui.hud();ui.G.net.saveNow();},chips);
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector('#mbody '+s);if(!e)return false;if(e.disabled)return 'disabled';e.click();return true},sel);
const tstate=(p,t)=>p.evaluate(async t=>{const ui=await import('/js/ui.js');return ui.G.net.db.get('tables/'+t)},t);
const open=(p,g,fn)=>p.evaluate(async([g,fn])=>{const m=await import('/js/games/'+g+'.js');m[fn]()},[g,fn]);
const closeM=p=>p.evaluate(async()=>{const ui=await import('/js/ui.js');ui.closeModal()});
async function waitFor(fn,ms,step=250){const t=Date.now();while(Date.now()-t<ms){const v=await fn();if(v)return v;await sleep(step);}return null;}
(async()=>{
const {b,ctx}=await L.setup();
const p0=await L.page(ctx,'P0'); await p0.evaluate(()=>new Promise(r=>{const q=indexedDB.deleteDatabase('gf2db');q.onsuccess=q.onerror=q.onblocked=()=>r()})); await p0.close();
let A=await L.page(ctx,'A'), B=await L.page(ctx,'B'), C=await L.page(ctx,'C');
check('login A',(await L.login(A,'Alice','1234')).hidden);
check('login B',(await L.login(B,'Bob','5678')).hidden);
check('login C',(await L.login(C,'Carl','9999')).hidden);
const vis=await A.evaluate(()=>document.visibilityState); console.log('visibility',vis);
await sleep(1200);
// --- mouvement
const before=await B.evaluate(async()=>{const ui=await import('/js/ui.js');const p=ui.G.net.players.get('alice');return p&&[p.x,p.z]});
await A.bringToFront(); await A.keyboard.down('KeyW'); await sleep(1200); await A.keyboard.up('KeyW');
await sleep(800);
const after=await B.evaluate(async()=>{const ui=await import('/js/ui.js');const p=ui.G.net.players.get('alice');return p&&[p.x,p.z]});
check('B voit Alice bouger',before&&after&&(before[0]!==after[0]||before[1]!==after[1]),{before,after});
check('C voit 2 joueurs',(await C.evaluate(async()=>{const ui=await import('/js/ui.js');return ui.G.net.players.size}))===2);
// --- débit de présence : écritures par seconde quand on bouge / ne bouge pas
const rate=await A.evaluate(async()=>{const ui=await import('/js/ui.js');const db=ui.G.net.db;let n=0;const os=db.set,ou=db.update;db.set=(p,v)=>{if(p.startsWith('players/'))n++;return os(p,v)};db.update=(p,v)=>{if(p.startsWith('players/'))n++;return ou(p,v)};await new Promise(r=>setTimeout(r,3000));const idle=n;n=0;
 window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD',key:'d'}));await new Promise(r=>setTimeout(r,2000));window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD',key:'d'}));const mv=n;db.set=os;db.update=ou;return {idlePer3s:idle,movingPer2s:mv}});
check('présence : peu d\'écritures à l\'arrêt, ~6/s en mouvement',rate.idlePer3s<=2&&rate.movingPer2s<=14&&rate.movingPer2s>=4,rate);
// --- chat
await B.bringToFront(); await B.evaluate(()=>{document.getElementById('chatin').focus()}); await B.fill('#chatin','Salut tout le monde'); await B.press('#chatin','Enter');
const chatOk=await waitFor(()=>A.evaluate(()=>document.getElementById('log').textContent.includes('Salut tout le monde')),3000);
check('chat B -> A',!!chatOk);
// --- classement
await prep(A,5000); await prep(B,3000); await prep(C,2000);
const board=await waitFor(async()=>{const r=await C.evaluate(async()=>{const ui=await import('/js/ui.js');return (ui.G.board||[]).map(x=>x.key+':'+x.f)});return r.length>=3&&r[0].startsWith('alice')?r:null},4000);
check('classement trié',!!board,board);
// --- roulette partagée
await open(A,'roulette','openRoulette'); await open(B,'roulette','openRoulette'); await sleep(800);
const a0=(await G(A)).chips,b0=(await G(B)).chips;
check('A mise rouge',await click(A,'[data-k="red"]'));
await sleep(300);
check('B mise noir',await click(B,'[data-k="black"]'));
await sleep(300);
check('B mise 17',await click(B,'[data-k="n17"]'));
await sleep(1500);
const bets=(await tstate(A,'roulette')).b; console.log('mises',JSON.stringify(bets));
const a1=(await G(A)).chips,b1=(await G(B)).chips;
console.log('attente du lancer (~27 s)…');
const res=await waitFor(async()=>{const s=(await tstate(A,'roulette')).s;return s&&s.ph==='res'?s:null},40000,500);
check('roulette : résultat',!!res,res&&{res:res.res,round:res.round});
await sleep(2500);
const sa=await A.evaluate(()=>document.querySelector('#rh')?.textContent), sb=await B.evaluate(()=>document.querySelector('#rh')?.textContent);
check('roulette : même historique chez A et B',sa===sb&&sa.length>0,{sa,sb});
const RED=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const n=res.res, stakeA=a0-a1, stakeB=b0-b1, perB=stakeB/2;
const expA=a1+(n&&RED.has(n)?stakeA*2:0), expB=b1+(n&&!RED.has(n)?perB*2:0)+(n===17?perB*36:0);
const a2=(await G(A)).chips,b2=(await G(B)).chips;
check('roulette : paiements A',a2===expA,{n,a0,a1,a2,expA});
check('roulette : paiements B',b2===expB,{n,b0,b1,b2,expB});
await closeM(A); await closeM(B); await sleep(800);
// --- blackjack à 2
await open(A,'blackjack','openBlackjack'); await open(B,'blackjack','openBlackjack'); await sleep(1000);
check('A s\'assoit',await click(A,'[data-sit="0"]')); await sleep(800);
check('B s\'assoit',await click(B,'[data-sit="2"]')); await sleep(800);
const ba0=(await G(A)).chips,bb0=(await G(B)).chips;
check('A mise',await click(A,'[data-a="bet"]')); await sleep(500);
// double clic rapide (ne doit pas miser deux fois)
await click(B,'[data-a="bet"]'); await click(B,'[data-a="bet"]'); await sleep(1500);
let s=(await tstate(A,'blackjack')).s; check('blackjack : donne distribuée',s&&s.ph!=='bet',s&&{ph:s.ph,seats:s.seats&&s.seats.map(z=>z&&z.id)});
for(let k=0;k<20;k++){
  s=(await tstate(A,'blackjack')).s; if(!s||s.ph!=='play')break;
  const who=s.seats[s.turn].id, P=who==='alice'?A:B;
  // Double clic sur "Je reste" : le second clic doit être ignoré
  await click(P,'[data-a="stand"]'); await click(P,'[data-a="stand"]'); await sleep(900);
}
s=await waitFor(async()=>{const s=(await tstate(A,'blackjack')).s;return s&&s.ph==='res'?s:null},15000,400);
check('blackjack : résultats',!!s,s&&s.seats.filter(z=>z.id).map(z=>z.n+' '+z.res));
await sleep(1500);
const ba1=(await G(A)).chips,bb1=(await G(B)).chips;
const pay=z=>{const m=/\+(\d+)/.exec(z.res||'');return m?+m[1]:0};
const za=s.seats.find(z=>z.id==='alice'), zb=s.seats.find(z=>z.id==='bob');
check('blackjack : jetons A cohérents',ba1===ba0-za.bet+pay(za),{ba0,ba1,bet:za.bet,res:za.res});
check('blackjack : jetons B cohérents (une seule mise)',bb1===bb0-zb.bet+pay(zb)&&zb.bet===(await B.evaluate(async()=>{const ui=await import('/js/ui.js');return ui.betValues()[1]})),{bb0,bb1,bet:zb.bet,res:zb.res});
await closeM(A); await closeM(B); await sleep(1000);
// --- poker à 3 jusqu'à l'abattage
for(const P of [A,B,C]) await open(P,'poker','openPoker');
await sleep(800);
const pc0={}; for(const [P,i] of [[A,0],[B,2],[C,4]]){pc0[(await G(P)).id]=(await G(P)).chips; check('poker : assis '+i,await click(P,`[data-sit="${i}"]`)); await sleep(700);}
s=await waitFor(async()=>{const s=(await tstate(A,'poker')).s;return s&&s.ph==='hand'?s:null},10000);
check('poker : main commencée',!!s);
let acts=0;
for(let k=0;k<60;k++){
  s=(await tstate(A,'poker')).s; if(!s||s.ph!=='hand')break;
  if(s.turn<0){await sleep(500);continue;}
  const who=s.seats[s.turn].id, P={alice:A,bob:B,carl:C}[who];
  const r=await click(P,'[data-a="call"]'); acts++; await sleep(700);
}
s=await waitFor(async()=>{const s=(await tstate(A,'poker')).s;return s&&s.ph==='show'?s:null},8000);
check('poker : abattage atteint',!!s&&s.board.length===5&&Object.keys(s.show||{}).length===3,s&&{msg:s.msg,board:s.board,acts});
const stacks=s&&s.seats.filter(z=>z&&z.id).reduce((a,z)=>a+z.stack,0);
check('poker : jetons conservés (3 x 200)',stacks===600,stacks);
// --- reprise d'hôte : on ferme la page de l'hôte pendant la main suivante
await waitFor(async()=>{const s=(await tstate(A,'poker')).s;return s&&s.ph==='hand'?s:null},20000);
const h=(await tstate(A,'poker')).h; const host={alice:A,bob:B,carl:C}[h.id];
console.log('hôte poker =',h.id);
await host.close({runBeforeUnload:true});
const t0=Date.now();
const others=[A,B,C].filter(p=>p!==host);
const nh=await waitFor(async()=>{const h2=(await tstate(others[0],'poker')).h;return h2&&h2.id!==h.id?h2:null},12000,200);
check('poker : nouvel hôte',!!nh,{nh,ms:Date.now()-t0});
// la main continue jusqu'au bout sans l'ancien hôte
for(let k=0;k<60;k++){
  s=(await tstate(others[0],'poker')).s; if(!s||s.ph!=='hand')break;
  if(s.turn<0){await sleep(500);continue;}
  const who=s.seats[s.turn].id, P={alice:A,bob:B,carl:C}[who];
  if(P===host){await sleep(500);continue;}
  await click(P,'[data-a="call"]'); await sleep(700);
}
s=await waitFor(async()=>{const s=(await tstate(others[0],'poker')).s;return s&&(s.ph==='show'||s.ph==='wait')?s:null},40000,500);
check('poker : la main se termine après départ de l\'hôte',!!s,s&&{ph:s.ph,msg:s.msg});
s=await waitFor(async()=>{const s=(await tstate(others[0],'poker')).s;return s&&!s.seats.some(z=>z&&z.id===h.id)?s:null},20000,500)||(await tstate(others[0],'poker')).s;
check('poker : siège de l\'ancien hôte libéré',s&&!s.seats.some(z=>z&&z.id===h.id),s&&s.seats.map(z=>z&&z.id));
const cr=await others[0].evaluate(async id=>{const ui=await import('/js/ui.js');return ui.G.net.db.get('credits/'+id)},h.id);
check('poker : tapis de l\'hôte parti mis de côté en crédits',!!cr,cr);
// --- reconnexion de l'ancien hôte : récupère sa sauvegarde + ses crédits
const H2=await L.page(ctx,'H2');
const wrong=await L.login(H2,{alice:'Alice',bob:'Bob',carl:'Carl'}[h.id],'0000');
check('mauvais code refusé',!wrong.hidden&&/code/.test(wrong.err),wrong.err);
await H2.evaluate(()=>{document.getElementById('lgo').disabled=false});
const ok=await L.login(H2,{alice:'Alice',bob:'Bob',carl:'Carl'}[h.id],{alice:'1234',bob:'5678',carl:'9999'}[h.id]);
check('reconnexion OK',ok.hidden,ok.err);
await sleep(2500);
const d=await H2.evaluate(async()=>{const ui=await import('/js/ui.js');return {lvl:ui.G.data.level,chips:ui.G.data.chips}});
const cr2=await H2.evaluate(async id=>{const ui=await import('/js/ui.js');return ui.G.net.db.get('credits/'+id)},h.id);
check('sauvegarde retrouvée (niveau 12) et crédits encaissés',d.lvl===12&&!cr2&&d.chips>0,{d,cr2});
// --- double connexion refusée
const D=await L.page(ctx,'D');
const dup=await L.login(D,'Bob','5678');
check('même joueur sur 2 onglets refusé',h.id==='bob'?true:!dup.hidden,dup.err);
console.log(L.errs.filter(e=>!/GL Driver|GPU stall/.test(e)).join('\n'));
console.log('ÉCHECS :',L.fails);
await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
