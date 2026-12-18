// Poker Texas Hold'em entre vrais joueurs (2 à 6), avec un croupier qui distribue
import { Table } from '../table.js';
import { G, openModal, take, wagered, addXp, locked } from '../ui.js';
import { cardHTML, deck52, bestHand, catOf, CAT } from '../cards.js';
import { esc, fmt } from '../util.js';
import { unlocked, unlockLevel } from '../progress.js';

export const SEATS = 6, SB = 5, BB = 10, TURN_MS = 25000;
const empty = () => ({ id: '', n: '', stack: 0, bet: 0, total: 0, folded: false, allin: false, last: '', inHand: false, leave: false });
export function norm(raw) {
  const s = raw || {}, seats = [];
  for (let i = 0; i < SEATS; i++) seats.push({ ...empty(), ...((s.seats || {})[i] || {}) });
  return {
    ph: s.ph || 'wait', until: s.until || 0, seats, board: s.board || [], pot: s.pot || 0, cur: s.cur || 0, turn: s.turn ?? -1,
    pend: s.pend || [], dealer: s.dealer ?? -1, street: s.street || 0, raises: s.raises || 0, msg: s.msg || '',
    deck: s.deck || [], holes: s.holes || {}, show: s.show || {}, seen: s.seen || {}, hand: s.hand || 0,
  };
}
const order = (s, from, pred) => { const out = []; for (let k = 1; k <= SEATS; k++) { const i = (from + k) % SEATS; if (pred(s.seats[i])) out.push(i); } return out; };
const inPlay = z => z.id && z.inHand && !z.folded;
const canAct = z => inPlay(z) && !z.allin;
function put(s, z, a) { a = Math.max(0, Math.min(a, z.stack)); z.stack -= a; z.bet += a; z.total += a; s.pot += a; if (!z.stack) z.allin = true; }

function start(s, now) {
  const players = s.seats.filter(z => z.id && z.stack >= BB && !z.leave);
  s.deck = deck52(); s.board = []; s.pot = 0; s.holes = {}; s.show = {}; s.msg = ''; s.hand++;
  s.seats.forEach(z => { Object.assign(z, { bet: 0, total: 0, folded: false, allin: false, last: '', inHand: players.includes(z) }); });
  s.dealer = order(s, s.dealer < 0 ? SEATS - 1 : s.dealer, z => z.inHand)[0];
  for (const z of s.seats) if (z.inHand) s.holes[z.id] = [s.deck.pop(), s.deck.pop()];
  const o = order(s, s.dealer, z => z.inHand);
  const sb = o.length === 2 ? s.dealer : o[0], bb = o.length === 2 ? o[0] : o[1];
  put(s, s.seats[sb], SB); s.seats[sb].last = 'Petite blinde';
  put(s, s.seats[bb], BB); s.seats[bb].last = 'Grosse blinde';
  s.cur = BB; s.raises = 0; s.street = 0; s.ph = 'hand';
  s.pend = order(s, bb, canAct);
  setTurn(s, now);
}
function setTurn(s, now) {
  s.pend = s.pend.filter(i => canAct(s.seats[i]));
  const alive = s.seats.filter(inPlay);
  if (alive.length < 2) return finish(s, now);
  const actors = alive.filter(z => !z.allin);
  if (!s.pend.length || (actors.length < 2 && actors.every(z => z.bet >= s.cur))) { s.turn = -1; s.until = now + 1400; return; }
  s.turn = s.pend[0]; s.until = now + TURN_MS;
}
function nextStreet(s, now) {
  if (s.street >= 3) return showdown(s, now);
  s.street++;
  const n = s.street === 1 ? 3 : 1; for (let k = 0; k < n; k++) s.board.push(s.deck.pop());
  s.seats.forEach(z => { z.bet = 0; if (canAct(z)) z.last = ''; });
  s.cur = 0; s.raises = 0; s.pend = order(s, s.dealer, canAct);
  setTurn(s, now);
}
function apply(s, i, a, now) {
  const z = s.seats[i], toCall = Math.max(0, s.cur - z.bet), inc = s.street < 2 ? BB : BB * 2;
  if (a === 'raise' && (s.raises >= 4 || z.stack <= toCall)) a = 'call';
  if (a === 'allin') { a = z.stack > toCall ? 'allin' : 'call'; }
  s.pend = s.pend.filter(x => x !== i);
  if (a === 'fold') { z.folded = true; z.last = 'Se couche'; }
  else if (a === 'call') { put(s, z, toCall); z.last = z.allin ? 'Tapis !' : toCall ? 'Suit' : 'Parole'; }
  else {
    put(s, z, a === 'allin' ? z.stack : toCall + inc);
    if (z.bet > s.cur) { s.cur = z.bet; s.raises++; s.pend = order(s, i, canAct).filter(x => x !== i); } // le relanceur ne reparle que si on le relance
    z.last = z.allin ? 'Tapis !' : 'Relance à ' + z.bet;
  }
  setTurn(s, now);
}
function finish(s, now) {
  const alive = s.seats.filter(inPlay);
  if (alive.length === 1) { alive[0].stack += s.pot; s.msg = alive[0].n + ' remporte ' + fmt(s.pot) + ' jetons.'; s.pot = 0; }
  s.ph = 'show'; s.turn = -1; s.pend = []; s.until = now + 4500;
}
function showdown(s, now) {
  const alive = s.seats.filter(inPlay);
  while (s.board.length < 5) s.board.push(s.deck.pop());
  const score = new Map(alive.map(z => [z, bestHand([...(s.holes[z.id] || []), ...s.board])]));
  const levels = [...new Set(alive.map(z => z.total))].sort((a, b) => a - b), won = new Map();
  let prev = 0, lastW = [];
  for (const L of levels) {
    let slice = 0; s.seats.forEach(z => { slice += Math.max(0, Math.min(z.total, L) - prev); });
    const el = alive.filter(z => z.total >= L), top = Math.max(...el.map(z => score.get(z))), w = el.filter(z => score.get(z) === top), sh = Math.floor(slice / w.length);
    w.forEach((z, k) => won.set(z, (won.get(z) || 0) + sh + (k === 0 ? slice - sh * w.length : 0)));
    prev = L; lastW = w;
  }
  let left = 0; s.seats.forEach(z => { left += Math.max(0, z.total - prev); });
  if (left && lastW.length) won.set(lastW[0], (won.get(lastW[0]) || 0) + left);
  won.forEach((v, z) => { z.stack += v; });
  s.msg = [...won].map(([z, v]) => `${z.n} gagne ${fmt(v)} avec ${CAT[catOf(score.get(z))].toLowerCase()}`).join(' · ');
  for (const z of alive) s.show[z.id] = s.holes[z.id];
  s.pot = 0; s.ph = 'show'; s.turn = -1; s.pend = []; s.until = now + 8000;
}

export async function tick(T, now) {
  const s = norm(T.s), before = JSON.stringify(s);
  const leave = i => { const z = s.seats[i]; if (z.inHand && s.ph === 'hand') { z.leave = true; if (!z.folded) { z.folded = true; z.last = 'Parti'; s.pend = s.pend.filter(x => x !== i); if (s.turn === i) setTurn(s, now); else if (s.seats.filter(inPlay).length < 2) finish(s, now); } } else { if (z.stack) T.credit(z.id, z.stack, ''); s.seats[i] = empty(); } };
  s.seats.forEach((z, i) => { if (z.id && !z.leave && !T.online(z.id)) leave(i); });
  for (const [id, x] of T.pending(s.seen)) {
    s.seen[id] = x.n;
    const i = s.seats.findIndex(z => z.id === id), z = s.seats[i], amt = Math.floor(+x.amt || 0);
    if (x.a === 'sit') {
      const k = +x.seat;
      if (i < 0 && k >= 0 && k < SEATS && !s.seats[k].id && amt >= BB) s.seats[k] = { ...empty(), id, n: String(x.name || '').slice(0, 16), stack: amt };
      else if (amt) T.credit(id, amt, '');
    } else if (x.a === 'rebuy') {
      if (i >= 0 && !(z.inHand && s.ph === 'hand') && amt > 0) z.stack += amt; else if (amt) T.credit(id, amt, '');
    } else if (x.a === 'leave') { if (i >= 0 && !z.leave) leave(i); }
    else if (s.ph === 'hand' && s.turn === i && i >= 0 && (x.u === undefined || x.u === s.until)) apply(s, i, x.a, now); // u : jeton du tour
  }
  if (s.ph === 'wait') {
    s.seats.forEach((z, i) => { if (z.leave) { if (z.stack) T.credit(z.id, z.stack, ''); s.seats[i] = empty(); } });
    const ready = s.seats.filter(z => z.id && z.stack >= BB);
    if (ready.length < 2) { s.until = 0; s.msg = s.msg && s.hand ? s.msg : ''; }
    else if (!s.until) s.until = now + 4000;
    else if (now >= s.until) start(s, now);
  } else if (s.ph === 'hand') {
    if (s.turn >= 0 && now >= s.until) { const z = s.seats[s.turn]; apply(s, s.turn, s.cur > z.bet ? 'fold' : 'call', now); }
    else if (s.turn < 0 && now >= s.until) nextStreet(s, now);
  } else if (s.ph === 'show' && now >= s.until) {
    s.seats.forEach((z, i) => { if (z.leave) { if (z.stack) T.credit(z.id, z.stack, ''); s.seats[i] = empty(); } else Object.assign(z, { bet: 0, total: 0, folded: false, allin: false, inHand: false, last: '' }); });
    Object.assign(s, { ph: 'wait', until: 0, board: [], pot: 0, cur: 0, turn: -1, pend: [], holes: {}, show: {}, deck: [] });
  }
  if (JSON.stringify(s) !== before || T.s == null) await T.setState(s);
}

let lingering = null;
export function openPoker() {
  openModal('Poker', 'au poker', (b, onClose) => {
    if (!unlocked(G.data, 'poker')) return locked(b, 'Le poker', unlockLevel('poker'));
    if (lingering) lingering(); // une ancienne table encore en train de se fermer
    const T = new Table(G.net, 'poker', tick);
    const buys = [100, 200, 500, 1000, 2000].filter(v => v <= Math.max(100, G.data.chips));
    let buy = buys.includes(200) ? 200 : buys[0];
    const timer = setInterval(() => draw(), 500);
    let closed = false;
    // En quittant : on garde la table en vie (au besoin comme croupier) jusqu'à ce que notre départ soit traité,
    // pour que la mise ou le tapis revienne bien. La fenêtre, elle, n'est plus redessinée.
    onClose(() => {
      closed = true; clearInterval(timer); T.onState = null; T.act('leave');
      const t0 = Date.now(), stop = () => { clearInterval(iv); if (lingering === stop) lingering = null; T.close(); };
      const iv = setInterval(() => { if (!norm(T.s).seats.some(z => z.id === G.net.id) || Date.now() - t0 > 15000) stop(); }, 300);
      lingering = stop;
    });
    let xpHand = -1, html = '', sent = '', note = '';
    const stateKey = (s, mi) => [s.hand, s.ph, s.street, s.turn, s.cur, mi].join('|');
    function draw() {
      if (closed || !b.isConnected) return;
      const s = norm(T.s), me = G.net.id, mi = s.seats.findIndex(z => z.id === me), z = s.seats[mi];
      // XP à la fin de la main, selon ce qu'on a vraiment mis au pot (la cave ne compte pas)
      if (z && z.inHand && s.ph === 'show' && xpHand !== s.hand) { xpHand = s.hand; if (z.total > 0) { wagered(z.total); addXp(3); } }
      const left = Math.max(0, Math.ceil((s.until - G.net.db.now()) / 1000)), cd = '<span class="cd"></span>';
      const wait = sent && sent === stateKey(s, mi);
      const hole = s.holes[me] || [];
      const seat = (x, i) => {
        if (!x.id) return `<div class="seat empty">${mi < 0 ? `<button class="ghost" data-sit="${i}">S'asseoir</button>` : '<span class="lead">Libre</span>'}</div>`;
        const cards = x.id === me ? hole : s.show[x.id] || (x.inHand && !x.folded ? ['', ''] : []);
        return `<div class="seat${x.folded ? ' out' : ''}${s.turn === i ? ' turn' : ''}${x.id === me ? ' mine' : ''}">
          <b>${esc(x.n)}${s.dealer === i && s.ph !== 'wait' ? ' <span class="btn-d">D</span>' : ''}</b><small>${fmt(x.stack)} jetons</small>
          <div>${cards.map(c => cardHTML(c, !c, true)).join('')}</div><em>${esc(x.last) || '&nbsp;'}${x.bet ? ' · ' + fmt(x.bet) : ''}</em></div>`;
      };
      let ctl;
      if (mi < 0) ctl = `<div class="row"><span>Cave</span><div class="btns chips">${buys.map(v => `<button class="chip${v === buy ? ' sel' : ''}" data-buy="${v}">${fmt(v)}</button>`).join('')}</div><span class="lead">puis choisis une place libre.</span></div>`;
      else if (s.ph === 'hand' && s.turn === mi) {
        const toCall = Math.max(0, s.cur - z.bet), inc = s.street < 2 ? BB : BB * 2;
        ctl = `<div class="btns"><button class="ghost" data-a="fold">Se coucher</button><button data-a="call">${toCall ? 'Suivre ' + fmt(Math.min(toCall, z.stack)) : 'Parler'}</button>
          <button data-a="raise" ${z.stack > toCall && s.raises < 4 ? '' : 'disabled'}>Relancer +${inc}</button><button class="ghost" data-a="allin" ${z.stack > toCall ? '' : 'disabled'}>Tapis</button><span class="lead">${cd} s</span></div>`;
        if (wait) ctl = ctl.replace(/<button /g, '<button disabled ');
      } else {
        const wait = s.ph === 'wait' ? (s.seats.filter(x => x.id && x.stack >= BB).length < 2 ? 'En attente d\'un autre joueur pour commencer.' : 'Prochaine main dans ' + cd + ' s.') : s.ph === 'hand' ? (s.turn >= 0 ? 'Au tour de ' + esc(s.seats[s.turn].n) + ' (' + cd + ' s)' : 'Le croupier distribue…') : '';
        ctl = `<div class="row"><span class="lead">${wait}</span>${!(z.inHand && s.ph === 'hand') ? `<button class="ghost" data-a="rebuy">Recaver 100</button>` : ''}</div>`;
      }
      const mine = hole.length ? CAT[catOf(bestHand([...hole, ...s.board]))] : '';
      const out = `<div class="felt poker"><div class="pseats">${s.seats.map(seat).join('')}</div>
        <div class="pboard">${s.board.map(c => cardHTML(c)).join('') || '<span class="lead">Le croupier attend les joueurs</span>'}<div class="tag">Pot : ${fmt(s.pot)}${mine ? ' · Ta main : ' + mine : ''}</div></div></div>
        ${ctl}<p class="msg">${esc(note || s.msg)}</p><p class="lead small">Blindes 5 / 10 · Relances de 10 puis 20 · Quand tu quittes la table, ton tapis revient dans tes jetons.</p>`;
      if (out !== html) { html = out; b.innerHTML = out; } // redessiner seulement si besoin : sinon les clics se perdent
      b.querySelectorAll('.cd').forEach(x => { x.textContent = left; });
    }
    T.onState = draw; draw();
    b.onclick = e => {
      const by = e.target.closest('[data-buy]'); if (by) { buy = +by.dataset.buy; b.querySelectorAll('[data-buy]').forEach(x => x.classList.toggle('sel', x === by)); return; }
      const sit = e.target.closest('[data-sit]');
      if (sit) { const s = norm(T.s); if (s.seats.some(z => z.id === G.net.id) || s.seats[+sit.dataset.sit].id) return; if (!take(buy)) { note = 'Pas assez de jetons pour cette cave. Passe au guichet.'; draw(); return; } note = ''; T.act('sit', { seat: +sit.dataset.sit, name: G.data.name, amt: buy }); sit.disabled = true; return; }
      const a = e.target.closest('[data-a]'); if (!a || a.disabled) return;
      const s = norm(T.s), mi = s.seats.findIndex(z => z.id === G.net.id);
      if (mi < 0) return;
      if (a.dataset.a === 'rebuy') { if (!take(100)) { note = 'Pas assez de jetons pour recaver.'; draw(); return; } note = ''; T.act('rebuy', { amt: 100 }); }
      else { if (sent && sent === stateKey(s, mi)) return; sent = stateKey(s, mi); T.act(a.dataset.a, { u: s.until }); }
      a.disabled = true; draw();
    };
  }, { wide: true });
}
