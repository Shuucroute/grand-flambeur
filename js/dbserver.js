// "Serveur" local qui imite Firebase Realtime Database, pour jouer hors ligne
// ou tester le multijoueur avec plusieurs onglets du même navigateur.
// Il tourne dans un SharedWorker (un seul pour tous les onglets : écritures atomiques,
// transactions fiables) ; à défaut, directement dans la page.
// Il reproduit les comportements de Firebase qui piègent souvent :
//  - les objets et tableaux vides disparaissent, les null effacent ;
//  - les tableaux sont stockés comme des objets { "0": .., "1": .. } et relus en tableau
//    seulement si plus de la moitié des cases existent (sinon objet) ;
//  - les clés contenant . # $ [ ] / sont refusées ;
//  - "onDisconnect" : les chemins demandés sont effacés quand l'onglet se ferme.

const BAD_KEY = /[.#$\[\]\/\u0000-\u001f\u007f]/;

export function checkKey(k) {
  if (k === '' || BAD_KEY.test(k) || k.length > 768) throw new Error(`Clé de base de données interdite : "${k}"`);
}
export function checkPath(p) {
  for (const k of String(p).split('/').filter(Boolean)) checkKey(k);
}

// Valeur prête à être écrite : sans undefined, sans NaN, clés vérifiées.
// (Firebase plante sur undefined et NaN : on les nettoie pour que le jeu ne bloque jamais.)
export function clean(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v !== 'object') return null;
  if (Array.isArray(v)) return v.map(clean);
  const o = {};
  for (const k of Object.keys(v)) { checkKey(k); const c = clean(v[k]); if (c !== null) o[k] = c; }
  return o;
}

// Forme stockée : pas de tableaux, pas de null, pas d'objets vides
export function store(v) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? null : v;
  const o = {};
  const ents = Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v);
  for (const [k, x] of ents) { const s = store(x); if (s !== null) o[k] = s; }
  return Object.keys(o).length ? o : null;
}

// Forme lue, comme Firebase : objets à clés entières "assez remplis" => tableaux
export function fbView(v) {
  if (v === null || typeof v !== 'object') return v ?? null;
  const ks = Object.keys(v);
  let max = -1, allInt = true;
  for (const k of ks) { if (!/^(0|[1-9]\d{0,8})$/.test(k)) { allInt = false; break; } max = Math.max(max, +k); }
  if (allInt && ks.length && max < 2 * ks.length) {
    const a = new Array(max + 1).fill(null);
    for (const k of ks) a[+k] = fbView(v[k]);
    return a;
  }
  const o = {};
  for (const k of ks) o[k] = fbView(v[k]);
  return o;
}

// JSON canonique (clés triées) pour comparer deux valeurs
export function canon(v) {
  const s = store(v);
  const w = x => (x === null || typeof x !== 'object' ? JSON.stringify(x) : '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + w(x[k])).join(',') + '}');
  return w(s);
}

const parts = p => String(p).split('/').filter(Boolean);
const related = (a, b) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/') || a === '' || b === '';

export function createServer(persist, opts = {}) {
  let tree = null;
  const ports = new Map(); // port -> { subs: Map(id -> {p, last}), disc: Set(path), seen }
  let saveT = 0;

  const getAt = p => parts(p).reduce((o, k) => (o == null || typeof o !== 'object' ? null : o[k] ?? null), tree);
  function setAt(p, v) {
    const ks = parts(p), val = store(v);
    if (!ks.length) { tree = val; return; }
    if (tree === null || typeof tree !== 'object') tree = {};
    const chain = [tree];
    let o = tree;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] === null || typeof o[ks[i]] !== 'object') { if (val === null) return; o[ks[i]] = {}; }
      o = o[ks[i]]; chain.push(o);
    }
    const last = ks[ks.length - 1];
    if (val === null) delete o[last]; else o[last] = val;
    // Les parents devenus vides disparaissent (comme dans Firebase)
    for (let i = ks.length - 1; i >= 0; i--) {
      if (Object.keys(chain[i]).length) break;
      if (i === 0) tree = null; else delete chain[i - 1][ks[i - 1]];
    }
  }
  function notify(paths) {
    for (const [port, c] of ports) {
      for (const [id, s] of c.subs) {
        if (!paths.some(p => related(p, s.p))) continue;
        const v = fbView(getAt(s.p)), j = JSON.stringify(v);
        if (j === s.last) continue;
        s.last = j; port.postMessage({ t: 'v', id, v });
      }
    }
    // Dans la page (sans SharedWorker) on enregistre tout de suite : la page peut se fermer à tout moment
    if (opts.sync) persist.save(tree);
    else { clearTimeout(saveT); saveT = setTimeout(() => persist.save(tree), 250); }
  }
  function write(list) { // list de [path, value]
    for (const [p] of list) checkPath(p);
    for (const [p, v] of list) setAt(p, v);
    notify(list.map(([p]) => parts(p).join('/')));
  }
  function disconnect(port, drop) {
    const c = ports.get(port); if (!c) return;
    if (c.disc.size) write([...c.disc].map(p => [p, null]));
    if (drop) ports.delete(port);
  }

  const ready = Promise.resolve(persist.load()).then(t => { tree = store(t); }).catch(() => { tree = null; });

  function connect(port) {
    const c = { subs: new Map(), disc: new Set(), seen: Date.now() };
    ports.set(port, c);
    port.onmessage = async e => {
      await ready;
      const m = e.data; c.seen = Date.now();
      const reply = (r, err) => port.postMessage({ t: 'r', q: m.q, r: r === undefined ? null : r, err: err ? String(err.message || err) : undefined });
      try {
        switch (m.t) {
          case 'get': reply(fbView(getAt(m.p))); break;
          case 'set': write([[m.p, m.v]]); reply(true); break;
          case 'update': write(Object.entries(m.v || {}).map(([k, v]) => [parts(m.p).concat(parts(k)).join('/'), v])); reply(true); break;
          case 'tx': {
            const cur = getAt(m.p);
            if (canon(cur) !== m.exp) { reply({ ok: false, v: fbView(cur) }); break; }
            write([[m.p, m.v]]); reply({ ok: true, v: fbView(getAt(m.p)) }); break;
          }
          case 'sub': {
            const s = { p: parts(m.p).join('/'), last: undefined };
            c.subs.set(m.id, s);
            const v = fbView(getAt(s.p)); s.last = JSON.stringify(v); port.postMessage({ t: 'v', id: m.id, v });
            break;
          }
          case 'unsub': c.subs.delete(m.id); break;
          case 'disc': c.disc.add(parts(m.p).join('/')); reply(true); break;
          case 'ping': reply(Date.now()); break;
          case 'bye': c.gone = true; disconnect(port, true); break;
        }
        // Onglet en train de se fermer : on enregistre tout de suite (le worker peut s'arrêter)
        if (c.gone) persist.save(tree);
      } catch (err) { reply(null, err); }
    };
    if (port.start) port.start();
  }
  // Un onglet qui ne donne plus signe de vie (fermé brutalement) est "déconnecté"
  setInterval(() => { const now = Date.now(); for (const [port, c] of ports) if (now - c.seen > 70000) disconnect(port, true); }, 5000);
  return { connect, flush: () => persist.save(tree) };
}

// ----- Persistance -----
function idbStore() {
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('gf2db', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  let dbp = null;
  const db = () => (dbp ||= open());
  return {
    async load() { const d = await db(); return new Promise(res => { const q = d.transaction('kv').objectStore('kv').get('tree'); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); }); },
    async save(t) { const d = await db(); d.transaction('kv', 'readwrite').objectStore('kv').put(t, 'tree'); },
  };
}
export function lsStore(key) {
  return {
    load() { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } },
    save(t) { try { localStorage.setItem(key, JSON.stringify(t)); } catch { /* stockage plein */ } },
  };
}

// Démarrage automatique quand ce fichier est chargé comme SharedWorker
if (typeof SharedWorkerGlobalScope !== 'undefined' && self instanceof SharedWorkerGlobalScope) {
  const srv = createServer(idbStore());
  self.onconnect = e => srv.connect(e.ports[0]);
}
