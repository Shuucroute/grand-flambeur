// Roulette à plusieurs : tout le monde mise sur le même lancer du croupier
import { Table } from '../table.js';
import { G, openModal, bet, wagered, refund, chipRow, selChip, betValues, limit, locked } from '../ui.js';
import { esc, fmt, ri } from '../util.js';
import { unlocked, unlockLevel } from '../progress.js';
import { RED, WHEEL, RSEGS, drawWheel, drawPointer, spinWheel } from '../wheels.js';

export const BET_MS = 20000, SPIN_MS = 5500, RES_MS = 5000;
export const norm = s => ({ ph: 'bet', until: 0, res: 0, round: 0, hist: [], seen: {}, ...(s || {}), hist: (s && s.hist) || [] });
export const payout = (k, v, n) => {
  if (k === 'n' + n) return v * 36;
  if (!n) return 0;
  const red = RED.has(n);
  if ((k === 'red' && red) || (k === 'black' && !red) || (k === 'even' && n % 2 === 0) || (k === 'odd' && n % 2) || (k === 'low' && n <= 18) || (k === 'high' && n > 18)) return v * 2;
  if (k === 'd' + Math.ceil(n / 12)) return v * 3;
  if (k === 'c' + (((n - 1) % 3) + 1)) return v * 3;
  return 0;
};

// Croupier de la roulette (exécuté chez l'hôte) : partagé par la fenêtre et la table 3D
export const rouletteTick = (db, P, getBets) => async (T, now) => {
  const bets = getBets();
  const s = norm(T.s), before = JSON.stringify(s);
  const cur = Object.entries(bets).filter(([, x]) => x && x.r === s.round && x.k);
  if (s.ph === 'bet') {
    for (const [id, x] of Object.entries(bets)) if (x && x.r !== s.round) { const t = Object.values(x.k || {}).reduce((a, c) => a + c, 0); T.credit(id, t, ''); db.remove(P + '/' + id); }
    if (!cur.length) s.until = 0;
    else if (!s.until) s.until = now + BET_MS;
    else if (now >= s.until) { s.res = ri(37); s.ph = 'spin'; s.until = now + SPIN_MS; }
  } else if (s.ph === 'spin' && now >= s.until) {
    for (const [id, x] of cur) {
      const w = Object.entries(x.k).reduce((a, [k, v]) => a + payout(k, +v || 0, s.res), 0);
      if (w) T.credit(id, w, 'à la roulette');
    }
    for (const [id] of cur) db.remove(P + '/' + id);
    s.hist = [s.res, ...s.hist].slice(0, 14); s.ph = 'res'; s.until = now + RES_MS;
  } else if (s.ph === 'res' && now >= s.until) { s.ph = 'bet'; s.until = 0; s.round++; }
  if (JSON.stringify(s) !== before || T.s == null) await T.setState(s);
};

export function openRoulette() {
  openModal('Roulette', 'à la roulette', (b, onClose) => {
    if (!unlocked(G.data, 'roulette')) return locked(b, 'La roulette', unlockLevel('roulette'));
    let bets = {}; // toutes les mises (tous joueurs)
    const db = G.net.db, P = 'tables/roulette/b';
    const unsubB = db.on(P, v => { bets = v || {}; paint(); });
    const T = new Table(G.net, 'roulette', rouletteTick(db, P, () => bets));
    let chip = betValues()[1] || 1, rot = 0, spunRound = -1;
    const cell = (k, txt, cls) => `<button class="${cls}" data-k="${k}">${txt}<b hidden></b></button>`;
    let grid = cell('n0', '0', 'gr z');
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 12; col++) { const n = col * 3 + (3 - row); grid += cell('n' + n, n, RED.has(n) ? 'rd' : 'bk'); }
      grid += cell('c' + (3 - row), '2:1', 'ot');
    }
    grid += '<span></span>' + cell('d1', '1-12', 'ot s4') + cell('d2', '13-24', 'ot s4') + cell('d3', '25-36', 'ot s4') + '<span></span>';
    grid += '<span></span>' + cell('low', '1-18', 'ot s2') + cell('even', 'Pair', 'ot s2') + cell('red', 'Rouge', 'rd s2') + cell('black', 'Noir', 'bk s2') + cell('odd', 'Impair', 'ot s2') + cell('high', '19-36', 'ot s2') + '<span></span>';
    b.innerHTML = `<div class="wheelwrap"><canvas id="rw" width="480" height="480"></canvas><div class="board r14">${grid}</div></div>
      <div class="row" style="margin-top:10px"><span>Jeton</span>${chipRow(betValues(), chip, 'chip')}<button class="ghost" id="clr">Reprendre mes mises</button></div>
      <p class="msg" id="rm"></p><div class="hist" id="rh"></div><div class="who" id="rwho"></div>
      <p class="lead small">Numéro plein x36 · Colonne et douzaine x3 · Rouge, noir, pair, impair, 1-18, 19-36 x2 (mise comprise). Le croupier lance la bille 20 s après la première mise. Total maximum par lancer : ${fmt(limit() * 5)}.</p>`;
    const cv = b.querySelector('#rw'), m = b.querySelector('#rm');
    drawWheel(cv, RSEGS, rot, 0.5); drawPointer(cv);
    const myBets = () => { const s = norm(T.s), x = bets[G.net.id]; return x && x.r === s.round ? x.k || {} : {}; };
    let closed = false;
    function paint() {
      if (closed || !b.isConnected) return;
      const mine = myBets(), s = norm(T.s);
      b.querySelectorAll('[data-k]').forEach(x => { const v = mine[x.dataset.k], t = x.querySelector('b'); t.hidden = !v; t.textContent = v ? fmt(v) : ''; });
      const left = Math.max(0, Math.ceil((s.until - db.now()) / 1000));
      if (s.ph === 'bet') m.textContent = s.until ? `Faites vos jeux… lancer dans ${left} s` : 'Faites vos jeux. Clique sur le tapis pour miser.';
      else if (s.ph === 'spin') m.textContent = 'Rien ne va plus !';
      else m.textContent = `Le ${s.res} ${s.res ? (RED.has(s.res) ? 'rouge' : 'noir') : 'vert'} !`;
      b.querySelector('#rh').innerHTML = s.hist.map(n => `<span style="background:${n === 0 ? '#0f7a3d' : RED.has(n) ? '#b3172a' : '#151515'}">${n}</span>`).join('');
      const who = Object.entries(bets).filter(([, x]) => x && x.r === s.round).map(([id, x]) => {
        const n = id === G.net.id ? 'Toi' : (G.net.players.get(id)?.n || id);
        return `<span>${esc(n)} · ${fmt(Object.values(x.k || {}).reduce((a, c) => a + c, 0))}</span>`;
      });
      b.querySelector('#rwho').innerHTML = who.length ? 'Mises en jeu : ' + who.join('') : '';
      if (s.ph === 'spin' && spunRound !== s.round) {
        spunRound = s.round;
        wagered(Object.values(mine).reduce((a, c) => a + c, 0)); // XP seulement pour les mises réellement jouées
        spinWheel(cv, RSEGS, rot, WHEEL.indexOf(s.res), Math.max(1500, s.until - db.now() - 300), 0.5, r => { rot = r; });
      }
    }
    T.onState = paint;
    const timer = setInterval(paint, 500);
    // Reprendre ses mises (bouton, ou en quittant la table avant le lancer)
    const takeBack = async () => {
      const s = norm(T.s); if (s.ph !== 'bet') return;
      let got = null;
      const r = await db.tx(P + '/' + G.net.id, cur => { got = cur; return !cur || cur.r === s.round ? null : undefined; });
      if (r.committed && got) refund(Object.values(got.k || {}).reduce((a, c) => a + c, 0));
    };
    onClose(() => { closed = true; clearInterval(timer); T.onState = null; takeBack().finally(() => { unsubB(); T.close(); }); });
    b.onclick = async e => {
      const c = e.target.closest('[data-chip]'); if (c) { chip = +c.dataset.chip; selChip(b, 'chip', chip); return; }
      const s = norm(T.s);
      if (e.target.id === 'clr') { if (s.ph === 'bet') await takeBack(); else m.textContent = 'Trop tard, la bille est lancée.'; return; }
      const k = e.target.closest('[data-k]'); if (!k) return;
      if (s.ph !== 'bet') { m.textContent = 'Attends le prochain tour pour miser.'; return; }
      const total = Object.values(myBets()).reduce((a, c) => a + c, 0);
      if (total + chip > limit() * 5) { m.textContent = 'Limite de mise atteinte pour ce lancer.'; return; }
      if (!bet(chip, false)) { m.textContent = 'Pas assez de jetons. Passe au guichet.'; return; }
      const key = k.dataset.k;
      await db.tx(P + '/' + G.net.id, cur => {
        const base = cur && cur.r === s.round ? { ...(cur.k || {}) } : {};
        base[key] = (base[key] || 0) + chip;
        return { r: s.round, k: base, t: db.now() };
      });
    };
  }, { wide: true });
}
