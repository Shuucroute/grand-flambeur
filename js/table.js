// Table partagée entre joueurs.
// Un des joueurs qui ont la table ouverte fait tourner le croupier (l'"hôte") : il fait avancer la partie.
// Si l'hôte part (ou cache son onglet), un autre joueur reprend automatiquement après quelques secondes.
//   tables/<id>/s                  état de la table (écrit uniquement par l'hôte)
//   tables/<id>/a/<joueur>/<clé>   file d'actions d'un joueur (lue puis effacée par l'hôte)
//   tables/<id>/h                  { id, t } : qui est l'hôte, et quand il a donné signe de vie
//
// Pour les jeux : tick(T, now) est appelé ~3 fois par seconde chez l'hôte seulement.
//   T.pending(s.seen) donne les actions pas encore traitées, dans l'ordre ; le jeu note
//   s.seen[id] = x.n pour chaque action traitée (dans l'état, pour qu'un nouvel hôte reprenne au bon endroit).
//   T.credit(id, jetons, motif) verse des jetons APRÈS l'écriture de l'état (pas de double paiement
//   si l'hôte change en plein milieu).
import { pushId } from './db.js';

const LEASE = 6000;   // l'hôte est remplacé s'il ne donne plus signe de vie pendant 6 s
const RENEW = 2000;

export class Table {
  constructor(net, id, tick) {
    this.net = net; this.db = net.db; this.me = net.id; this.path = 'tables/' + id;
    this.s = undefined; this.a = {}; this.h = null; this.tick = tick; this.busy = false;
    this.onState = null; this.credits = []; this.lastClean = 0; this.closed = false;
    this.unsubs = [
      this.db.on(this.path + '/s', v => { this.s = v; if (this.onState) this.onState(v); }),
      this.db.on(this.path + '/a', v => { this.a = v || {}; }),
      this.db.on(this.path + '/h', v => { this.h = v; }),
    ];
    this.iv = setInterval(() => this.loop(), 300);
  }
  isHost() { return !!this.h && this.h.id === this.me && this.db.now() - this.h.t < LEASE; }
  async loop() {
    if (this.busy || this.closed || this.s === undefined || !this.net.playersReady) return;
    this.busy = true;
    try {
      const now = this.db.now(), h = this.h, hidden = typeof document !== 'undefined' && document.hidden;
      // Un onglet caché ne devient pas hôte (le navigateur ralentit ses minuteries)
      const free = !h || !h.id || now - (h.t || 0) > LEASE || (h.id !== this.me && !this.online(h.id));
      if (!hidden && (free || (h.id === this.me && now - h.t > RENEW))) {
        await this.db.tx(this.path + '/h', cur => {
          const n = this.db.now();
          if (cur && cur.id && cur.id !== this.me && n - (cur.t || 0) < LEASE && this.online(cur.id)) return undefined;
          return { id: this.me, t: n };
        });
      }
      if (this.isHost() && this.tick) {
        this.credits = [];
        await this.tick(this, now);
        // Les jetons sont versés une fois l'état enregistré
        for (const [id, a, w] of this.credits) this.net.credit(id, a, w);
        this.credits = [];
        if (now - this.lastClean > 5000) { this.lastClean = now; this.cleanActions(); }
      }
    } catch (e) { console.error(e); }
    this.busy = false;
  }
  // Action du joueur local (mise en file : deux clics rapides ne s'écrasent pas)
  act(a, extra) {
    const n = pushId();
    return this.db.set(this.path + '/a/' + this.me + '/' + n, { ...(extra || {}), a, n, t: this.db.now() }).catch(e => console.error(e));
  }
  // Pour l'hôte : actions pas encore traitées (après seen[joueur]), dans l'ordre d'envoi
  pending(seen) {
    const out = [];
    for (const [id, q] of Object.entries(this.a || {})) {
      if (!q || typeof q !== 'object' || typeof q.a === 'string') continue; // ancien format
      const last = seen && typeof seen[id] === 'string' ? seen[id] : '';
      const mine = Object.values(q).filter(x => x && typeof x.n === 'string' && x.n > last).sort((x, y) => (x.n < y.n ? -1 : 1));
      mine.forEach((x, i) => out.push([id, x, (x.t || 0) + i * 1e-3]));
    }
    // Ordre global par heure d'envoi, mais toujours dans l'ordre pour un même joueur
    out.sort((x, y) => x[2] - y[2]);
    const byId = {};
    for (const o of out) (byId[o[0]] ||= []).push(o[1]);
    for (const k in byId) byId[k].sort((x, y) => (x.n < y.n ? -1 : 1));
    return out.map(o => [o[0], byId[o[0]].shift()]);
  }
  // Pour l'hôte : verser des jetons (différé après l'écriture de l'état)
  credit(id, a, w) { if (id && a > 0) this.credits.push([id, a, w || '']); }
  setState(s) { this.s = s; return this.db.set(this.path + '/s', s); }
  online(id) { return id === this.me || this.net.players.has(id); }
  // Efface les actions déjà traitées (d'après l'état enregistré) ou très vieilles
  cleanActions() {
    const seen = (this.s && this.s.seen) || {}, now = this.db.now(), upd = {};
    for (const [id, q] of Object.entries(this.a || {})) {
      if (!q || typeof q !== 'object') continue;
      if (typeof q.a === 'string') { upd[id] = null; continue; }
      for (const [k, x] of Object.entries(q)) {
        if (!x || (typeof seen[id] === 'string' && x.n <= seen[id]) || now - (x.t || 0) > 120000) upd[id + '/' + k] = null;
      }
    }
    if (Object.keys(upd).length) this.db.update(this.path + '/a', upd).catch(e => console.error(e));
  }
  close() {
    this.closed = true; clearInterval(this.iv); this.unsubs.forEach(u => u && u());
    if (this.isHost()) this.db.remove(this.path + '/h').catch(() => {});
  }
}
