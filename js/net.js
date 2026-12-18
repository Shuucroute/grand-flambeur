// Session du joueur : sauvegarde, présence, messages, crédits, classement
//
// Plan de la base (voir aussi database.rules.json) :
//   names/<clé>                 { t }            pseudo réservé (créé une seule fois, jamais écrasé)
//   saves/<clé>_<empreinte>     { d }            sauvegarde ; l'empreinte vient du code secret.
//                                                Le dossier saves/ ne peut pas être listé : sans le code,
//                                                impossible de trouver (ni d'écraser) une sauvegarde.
//   players/<clé>               présence (position, tenue…), effacée à la déconnexion
//   feed/<push>                 événements pour tous (discussion, cacas lancés…), gardés 1 min
//   inbox/<clé>/<push>          messages privés
//   credits/<clé>/<push>        jetons à verser à un joueur (gains des tables partagées)
//   board/<clé>                 classement { n, f (fortune), l, c }
//   tables/<id>/…               tables partagées (voir table.js)
import { nameKey, sha256, safeName } from './util.js';
import { defaultData, levelOf } from './progress.js';

export const MAX_PLAYERS = 10;
const STALE = 15000;      // un joueur sans signe de vie depuis 15 s n'est plus affiché
const GHOST = 30000;      // ... et il est effacé de la base après 30 s
const PRES_MS = 160;      // au plus ~6 mises à jour de position par seconde, seulement quand on bouge
const BEAT_MS = 4000;     // signe de vie complet toutes les 4 s

export class Net {
  constructor(db) {
    this.db = db; this.id = null; this.sid = null; this.data = null;
    this.handlers = {}; this.players = new Map(); this.playersReady = false; this.raw = {};
    this.lastPres = 0; this.lastFull = 0; this.pres = null; this.presKey = ''; this.sent = null;
    this._claiming = new Set();
  }

  async login(rawName, pin) {
    const name = safeName(String(rawName).trim());
    const key = nameKey(name);
    pin = String(pin || '').trim();
    if (key.length < 2) throw new Error('Choisis un pseudo d\'au moins 2 lettres ou chiffres.');
    if (!/^\d{4,8}$/.test(pin)) throw new Error('Le code secret doit faire de 4 à 8 chiffres.');
    const h = await sha256('gf2:' + key + ':' + pin);
    const sid = key + '_' + h.slice(0, 40);
    const db = this.db, def = defaultData(name);

    // Déjà connecté ailleurs ? Casino plein ?
    const all = (await db.get('players')) || {};
    const now = db.now();
    const mine = all[key];
    const online = Object.entries(all).filter(([k, v]) => k !== key && v && now - (v.t || 0) < STALE).length;

    let save = await db.get('saves/' + sid), data;
    if (!save) {
      const taken = await db.get('names/' + key);
      if (taken) throw new Error('Ce pseudo existe déjà et le code secret ne correspond pas.');
      if (mine && now - (mine.t || 0) < 12000) throw new Error('Ce pseudo est en train de jouer.');
      if (online >= MAX_PLAYERS) throw new Error('Le casino est plein (10 joueurs maximum). Réessaie dans un moment.');
      // Réserve le pseudo (transaction : deux personnes ne peuvent pas prendre le même)
      const r = await db.tx('names/' + key, cur => (cur ? undefined : { t: db.now() }));
      if (!r.committed) throw new Error('Ce pseudo vient d\'être pris. Choisis-en un autre.');
      data = def;
      await db.set('saves/' + sid, { d: data });
    } else {
      if (mine && now - (mine.t || 0) < 12000) throw new Error('Ce joueur est déjà connecté sur un autre onglet ou appareil.');
      if (online >= MAX_PLAYERS) throw new Error('Le casino est plein (10 joueurs maximum). Réessaie dans un moment.');
      const d = save.d || {};
      data = { ...def, ...d, name: d.name || name, stats: { ...def.stats, ...(d.stats || {}) } };
    }
    data.level = levelOf(data.xp);
    this.id = key; this.sid = sid; this.data = data;
    db.onDisconnectRemove('players/' + key);
    if (db.onReconnect) db.onReconnect(() => { this.sent = null; this.presence(null, true); });
    this._listen();
    this.saveNow();
    // Sauvegarde immédiate en quittant la page (sinon les 1,5 dernières secondes seraient perdues)
    addEventListener('pagehide', () => { if (this._st) this.saveNow(); });
    return data;
  }

  _listen() {
    const db = this.db, me = this.id;
    db.on('players', v => { this.raw = v || {}; this.playersReady = true; this._refreshPlayers(); });
    db.onAdded('feed', (k, v) => { if (v && v.f !== me) this.emitLocal(v.ty, v.d, v.f); });
    // Messages privés : on lit tout (même reçus hors ligne), on efface, on ignore les trop vieux
    db.onAdded('inbox/' + me, (k, v) => {
      db.remove('inbox/' + me + '/' + k);
      if (v && db.now() - (v.t || 0) < 30000) this.emitLocal(v.ty, v.d, v.f);
    }, { all: true });
    db.on('credits/' + me, v => { for (const k of Object.keys(v || {})) this._claim(k); });
    setInterval(() => { this.presence(null, true); this._refreshPlayers(); }, BEAT_MS);
    setInterval(() => this._cleanup(), 20000);
  }

  _refreshPlayers() {
    const now = this.db.now(), next = new Map();
    for (const [k, p] of Object.entries(this.raw)) if (k !== this.id && p && typeof p.x === 'number' && now - (p.t || 0) < STALE) next.set(k, p);
    const sig = [...next.keys()].join(',') + JSON.stringify([...next.values()]);
    if (sig === this._psig) return;
    this._psig = sig; this.players = next; this.emitLocal('players', next);
  }

  // Ménage fait par un seul joueur (le premier par ordre alphabétique) pour économiser le quota
  async _cleanup() {
    const ids = [this.id, ...this.players.keys()].sort();
    if (ids[0] !== this.id) return;
    const db = this.db, now = db.now();
    try {
      const feed = (await db.get('feed')) || {};
      const upd = {};
      for (const [k, x] of Object.entries(feed)) if (!x || !(now - x.t < 60000)) upd[k] = null;
      if (Object.keys(upd).length) await db.update('feed', upd);
      const up2 = {};
      for (const [k, x] of Object.entries(this.raw)) if (k !== this.id && (!x || !(now - x.t < GHOST))) up2[k] = null;
      if (Object.keys(up2).length) await db.update('players', up2);
    } catch (e) { console.error(e); }
  }

  async _claim(k) {
    if (this._claiming.has(k)) return; this._claiming.add(k);
    let got = null;
    try {
      // Toujours renvoyer null (effacer) : Firebase peut d'abord appeler avec null depuis le cache,
      // la vraie valeur arrive au second appel. Seul un joueur/onglet récupère le crédit.
      const r = await this.db.tx('credits/' + this.id + '/' + k, cur => { got = cur; return null; });
      if (r.committed && got && Number.isFinite(got.a) && got.a > 0) this.emitLocal('credit', got);
    } catch (e) { console.error(e); this._claiming.delete(k); }
  }

  on(type, fn) { (this.handlers[type] ||= []).push(fn); }
  emitLocal(type, d, from) { for (const fn of this.handlers[type] || []) { try { fn(d, from); } catch (e) { console.error(e); } } }

  // À tout le monde (éphémère)
  broadcast(type, d) { this.db.push('feed', { ty: type, d: d ?? null, f: this.id, t: this.db.now() }); }
  // À un joueur précis
  sendTo(id, type, d) { if (id) this.db.push('inbox/' + id, { ty: type, d: d ?? null, f: this.id, t: this.db.now() }); }
  // Donne des jetons à un joueur (même hors ligne : il les récupère à sa prochaine connexion)
  credit(id, a, w) { a = Math.floor(a); if (id && a > 0) this.db.push('credits/' + id, { a, w: w || '', t: this.db.now() }); }

  // Présence : envoie seulement ce qui a changé, et un état complet toutes les 4 s
  presence(st, force) {
    if (st) this.pres = st;
    if (!this.pres || !this.id) return;
    const now = performance.now();
    const k = JSON.stringify(this.pres);
    if (!force && (k === this.presKey || now - this.lastPres < PRES_MS)) return;
    this.presKey = k; this.lastPres = now;
    const path = 'players/' + this.id, t = this.db.now();
    if (force || !this.sent || now - this.lastFull > BEAT_MS) {
      this.lastFull = now; this.sent = { ...this.pres };
      this.db.set(path, { ...this.pres, t }).catch(e => console.error(e));
      return;
    }
    const diff = { t };
    for (const [key, v] of Object.entries(this.pres)) if (this.sent[key] !== v) diff[key] = v;
    this.sent = { ...this.pres };
    this.db.update(path, diff).catch(e => console.error(e));
  }

  save() { clearTimeout(this._st); this._st = setTimeout(() => this.saveNow(), 1500); }
  saveNow() {
    if (!this.sid) return;
    clearTimeout(this._st); this._st = 0;
    const d = this.data;
    this.db.set('saves/' + this.sid + '/d', d).catch(e => console.error(e));
    this.db.set('board/' + this.id, { n: safeName(d.name), f: Math.max(0, Math.floor((d.cash || 0) + (d.chips || 0))), l: d.level | 0, c: d.color, t: this.db.now() }).catch(e => console.error(e));
  }

  leaderboard(cb) { return this.db.top('board', 'f', 20, cb); }
}
