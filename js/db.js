// Deux "bases de données" avec la même interface :
//  - firebaseDB : Firebase Realtime Database (multijoueur en ligne, gratuit)
//  - localDB    : serveur local dans le navigateur (js/dbserver.js), pour jouer hors ligne
//                 ou tester le multijoueur avec plusieurs onglets. Il imite les pièges de Firebase.
//
// Interface : get, set, update, push, remove, on, onAdded, top, tx, onDisconnectRemove, now, mode
//  - on(p, cb)            : cb(valeur) à chaque changement ; renvoie une fonction pour arrêter
//  - onAdded(p, cb, {all}): cb(clé, valeur) pour chaque enfant ajouté (par défaut seulement les
//                           enfants récents, champ t >= maintenant - 1 s ; all:true = tous)
//  - tx(p, fn)            : transaction ; fn peut être appelée d'abord avec une valeur en cache
//                           (souvent null !) puis rappelée avec la vraie valeur. Renvoyer undefined
//                           annule, null efface.
import { clean, canon, checkPath, createServer, lsStore } from './dbserver.js';

let pushN = 0;
// Clés chronologiques (comme les clés "push" de Firebase) : triables par ordre d'écriture
export const pushId = () => Date.now().toString(36).padStart(9, '0') + (pushN++ % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 7).padEnd(5, '0');
const parts = p => String(p).split('/').filter(Boolean);
const copy = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));

// Enfants ajoutés : récents (champ t), ou tous
function addedFilter(api, cb, opts) {
  const seen = new Set(), start = api.now() - 1000;
  return v => {
    for (const [k, val] of Object.entries(v || {})) {
      if (seen.has(k)) continue; seen.add(k);
      if (!val) continue;
      if (!(opts && opts.all) && !(typeof val.t === 'number' && val.t >= start)) continue;
      cb(k, val);
    }
  };
}

export function localDB() {
  let port = null;
  const waits = new Map(), subs = new Map();
  let q = 0, sid = 0;
  const onMsg = e => {
    const m = e.data;
    if (m.t === 'r') { const w = waits.get(m.q); if (w) { waits.delete(m.q); m.err ? w.rej(new Error(m.err)) : w.res(m.r); } }
    else if (m.t === 'v') { const s = subs.get(m.id); if (s) { s.val = m.v; s.has = true; s.cb(copy(m.v)); } }
  };
  const ready = (async () => {
    // SharedWorker : un seul serveur partagé par tous les onglets
    if ('SharedWorker' in window) {
      try {
        const w = new SharedWorker(new URL('./dbserver.js', import.meta.url), { type: 'module', name: 'gf2db' });
        const p = w.port; p.onmessage = onMsg; p.start();
        const ok = await new Promise(res => {
          const k = ++q; waits.set(k, { res: () => res(true), rej: () => res(false) });
          p.postMessage({ t: 'ping', q: k }); setTimeout(() => res(false), 10000);
        });
        if (ok) { port = p; return; }
        waits.clear();
      } catch (e) { console.warn('SharedWorker indisponible', e); }
    }
    // Sinon : serveur dans la page (un seul onglet)
    // (appels directs, sans file de messages : rien n'est perdu quand la page se ferme)
    const srv = createServer(lsStore('gf2_localdb2'), { sync: true });
    const side = { postMessage: m => queueMicrotask(() => onMsg({ data: m })) };
    srv.connect(side);
    port = { postMessage: m => side.onmessage({ data: m }) };
  })();
  const send = m => ready.then(() => port.postMessage(m));
  const call = m => new Promise((res, rej) => { const k = ++q; waits.set(k, { res, rej }); send({ ...m, q: k }); });
  // Signes de vie + départ propre (déclenche les onDisconnect)
  setInterval(() => send({ t: 'ping', q: 0 }), 5000);
  addEventListener('pagehide', () => { if (port) port.postMessage({ t: 'bye' }); });

  // Valeur en cache (comme le cache local de Firebase) : seulement si on écoute ce chemin ou un parent
  const cached = p => {
    const ps = parts(p);
    for (const s of subs.values()) {
      if (!s.has) continue;
      const sp = parts(s.p);
      if (sp.length <= ps.length && sp.every((k, i) => k === ps[i])) {
        return copy(ps.slice(sp.length).reduce((o, k) => (o == null || typeof o !== 'object' ? null : o[k] ?? null), s.val));
      }
    }
    return null;
  };

  const api = {
    mode: 'local',
    now: () => Date.now(),
    async get(p) { checkPath(p); return call({ t: 'get', p }); },
    async set(p, v) { checkPath(p); return call({ t: 'set', p, v: clean(v) }); },
    async update(p, obj) {
      checkPath(p); const o = {};
      for (const [k, v] of Object.entries(obj || {})) { checkPath(k); o[k] = clean(v); }
      return call({ t: 'update', p, v: o });
    },
    push(p, v) { const k = pushId(); api.set(p + '/' + k, v).catch(e => console.error(e)); return k; },
    async remove(p) { return api.set(p, null); },
    on(p, cb) {
      checkPath(p); const id = ++sid;
      subs.set(id, { p, cb, val: null, has: false });
      send({ t: 'sub', id, p });
      return () => { if (subs.delete(id)) send({ t: 'unsub', id }); };
    },
    onAdded(p, cb, opts) { return api.on(p, addedFilter(api, cb, opts)); },
    top(p, child, n, cb) {
      return api.on(p, v => cb(Object.entries(v || {}).filter(([, x]) => x && typeof x === 'object')
        .map(([key, x]) => ({ key, ...x })).sort((a, b) => (b[child] || 0) - (a[child] || 0)).slice(0, n)));
    },
    async tx(p, fn) {
      checkPath(p);
      let cur = cached(p);
      for (let i = 0; i < 30; i++) {
        const nv = fn(copy(cur));
        if (nv === undefined) return { committed: false, value: cur };
        const r = await call({ t: 'tx', p, exp: canon(cur), v: clean(nv) });
        if (r.ok) return { committed: true, value: r.v };
        cur = r.v;
      }
      throw new Error('Transaction impossible (trop de conflits) : ' + p);
    },
    onDisconnectRemove(p) { checkPath(p); send({ t: 'disc', p, q: 0 }); },
    onReconnect() { /* jamais de coupure en local */ },
  };
  return api;
}

export async function firebaseDB(cfg) {
  const V = '10.12.2';
  cfg = { ...cfg };
  // Configuration copiée sans databaseURL (appli Web enregistrée avant la création de la base)
  if (!cfg.databaseURL && cfg.projectId) cfg.databaseURL = `https://${cfg.projectId}-default-rtdb.europe-west1.firebasedatabase.app`;
  const app = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const d = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-database.js`);
  const db = d.getDatabase(app.initializeApp(cfg));
  const r = p => d.ref(db, p);
  let off = 0, connected = null;
  d.onValue(r('.info/serverTimeOffset'), s => { off = s.val() || 0; });
  // onDisconnect est consommé à chaque coupure : on le réenregistre à chaque reconnexion
  const disc = new Set(), reconnectFns = [];
  // Vérifie que la base répond (mauvaise configuration = erreur claire)
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('La base Firebase ne répond pas (vérifie js/config.js).')), 10000);
    d.onValue(r('.info/connected'), s => {
      const was = connected; connected = !!s.val();
      if (!connected) return;
      clearTimeout(t); res();
      for (const p of disc) d.onDisconnect(r(p)).remove();
      if (was === false) reconnectFns.forEach(f => { try { f(); } catch (e) { console.error(e); } });
    });
  });
  const nice = e => {
    const m = String((e && (e.code || e.message)) || e);
    if (/permission/i.test(m)) return new Error('Accès refusé par Firebase : les règles de la base ne sont pas collées (voir LISEZMOI.md).');
    return e;
  };
  const guard = pr => pr.catch(e => { throw nice(e); });
  const api = {
    mode: 'online',
    now: () => Date.now() + off,
    get: p => guard(d.get(r(p)).then(s => s.val())),
    set: (p, v) => guard(d.set(r(p), clean(v))),
    update: (p, o) => { const c = {}; for (const [k, v] of Object.entries(o || {})) c[k] = clean(v); return guard(d.update(r(p), c)); },
    push(p, v) { const k = d.push(r(p)); d.set(k, clean(v)).catch(e => console.error(nice(e))); return k.key; },
    remove: p => guard(d.remove(r(p))),
    on(p, cb) { return d.onValue(r(p), s => cb(s.val()), e => console.error(nice(e))); },
    onAdded(p, cb, opts) {
      // Nécessite ".indexOn": "t" dans les règles (sinon Firebase télécharge tout le dossier)
      const q = opts && opts.all ? r(p) : d.query(r(p), d.orderByChild('t'), d.startAt(api.now() - 1000));
      return d.onChildAdded(q, s => cb(s.key, s.val()), e => console.error(nice(e)));
    },
    top(p, child, n, cb) {
      return d.onValue(d.query(r(p), d.orderByChild(child), d.limitToLast(n)), s => {
        const out = []; s.forEach(c => { const v = c.val(); if (v && typeof v === 'object') out.push({ key: c.key, ...v }); }); cb(out.reverse());
      }, e => console.error(nice(e)));
    },
    async tx(p, fn) {
      // Attention : Firebase appelle fn d'abord avec la valeur du cache local (souvent null)
      const res = await guard(d.runTransaction(r(p), cur => { const nv = fn(cur); return nv === undefined ? undefined : clean(nv); }));
      return { committed: res.committed, value: res.snapshot.val() };
    },
    onDisconnectRemove(p) { disc.add(p); d.onDisconnect(r(p)).remove(); },
    onReconnect(f) { reconnectFns.push(f); },
  };
  return api;
}
