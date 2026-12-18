// Vérifie que le serveur local imite Firebase (tableaux vides, clés interdites, transactions).
// Fidélité du serveur local par rapport à Firebase
const L=require('./lib.js');
(async()=>{
const {b,ctx}=await L.setup();
const p=await L.page(ctx,'U');
const r=await p.evaluate(async()=>{
  const {localDB}=await import('/js/db.js'); const db=localDB(); const out={};
  await db.set('t/x',{a:[],b:{},c:[1,null,3],d:{e:{}},n:5,u:undefined});
  out.emptyDropped=await db.get('t/x');
  await db.set('t/arr',['a','b','c']); out.arr=await db.get('t/arr');
  await db.set('t/sparse',{0:'a',5:'b'}); out.sparse=await db.get('t/sparse');
  await db.set('t/half',{0:'a',2:'b'}); out.half=await db.get('t/half');
  try{await db.set('t/bad',{'a.b':1});out.badKey='accepted'}catch(e){out.badKey='refusée'}
  try{await db.set('t/a#b',1);out.badPath='accepted'}catch(e){out.badPath='refusé'}
  await db.set('t/only/leaf',1); await db.remove('t/only/leaf'); out.parentPruned=await db.get('t/only');
  // transaction sans cache : premier appel avec null, puis vraie valeur
  await db.set('t/c',{v:1}); const calls=[]; const tx=await db.tx('t/c',cur=>{calls.push(cur);return cur?{v:cur.v+1}:null}); out.tx={calls,committed:tx.committed,val:await db.get('t/c')};
  const calls2=[]; const tx2=await db.tx('t/c',cur=>{calls2.push(cur);return cur?{v:9}:undefined}); out.txAbortOnNull={calls2,committed:tx2.committed,val:await db.get('t/c')};
  await db.remove('t'); out.cleaned=await db.get('t');
  return out;
});
for(const [k,v] of Object.entries(r)) console.log(k.padEnd(16),JSON.stringify(v));
await b.close();
})();
