// Blackjack à plusieurs : 5 places, une croupière qui distribue (personnage non joueur)
import { Table } from '../table.js';
import { G, openModal, bet, wagered, chipRow, selChip, betValues, locked } from '../ui.js';
import { cardHTML, bjValue, randCard } from '../cards.js';
import { esc, fmt } from '../util.js';
import { unlocked, unlockLevel } from '../progress.js';

export const SEATS = 5, TURN_MS = 20000, BET_MS = 15000;
const empty = () => ({ id: '', n: '', bet: 0, cards: [], done: false, res: '', dbl: false });
export function norm(raw) {
  const s = raw || {}, seats = [];
  for (let i = 0; i < SEATS; i++) { const x = (s.seats || {})[i] || {}; seats.push({ ...empty(), ...x, cards: x.cards || [] }); }
  return { ph: s.ph || 'bet', until: s.until || 0, turn: s.turn ?? -1, dealer: s.dealer || [], seats, seen: s.seen || {}, round: s.round || 0 };
}

function nextTurn(s, now) {
  for (let i = s.turn + 1; i < SEATS; i++) {
    const z = s.seats[i];
    if (z.id && z.bet > 0 && !z.done && bjValue(z.cards) < 21) { s.turn = i; s.until = now + TURN_MS; return; }
  }
  s.turn = -1; s.ph = 'dealer'; s.until = now + 900;
}

export async function tick(T, now) {
  const s = norm(T.s), before = JSON.stringify(s);
  // Joueurs partis
  s.seats.forEach((z, i) => {
    if (z.id && !T.online(z.id)) {
      if (z.bet && s.ph === 'bet') T.credit(z.id, z.bet, '');
      s.seats[i] = empty(); if (s.turn === i) nextTurn(s, now);
    }
  });
  for (const [id, x] of T.pending(s.seen)) {
    s.seen[id] = x.n;
    const i = s.seats.findIndex(z => z.id === id), z = s.seats[i];
    if (x.a === 'sit') {
      const k = +x.seat;
      if (i < 0 && k >= 0 && k < SEATS && !s.seats[k].id) s.seats[k] = { ...empty(), id, n: String(x.name || '').slice(0, 16) };
    } else if (x.a === 'leave') {
      if (i >= 0) { if (z.bet && s.ph === 'bet') T.credit(id, z.bet, ''); s.seats[i] = empty(); if (s.turn === i) nextTurn(s, now); }
    } else if (x.a === 'bet') {
      const amt = Math.floor(+x.amt || 0);
      if (i >= 0 && s.ph === 'bet' && amt > 0 && !z.bet) { z.bet = amt; if (!s.until) s.until = now + BET_MS; }
      else if (amt > 0) T.credit(id, amt, '');
    } else if (s.ph === 'play' && s.turn === i && i >= 0 && (x.u === undefined || x.u === s.until)) { // u : jeton du tour (ignore les clics en double/en retard)
      if (x.a === 'hit') { z.cards.push(randCard()); if (bjValue(z.cards) >= 21) { z.done = true; nextTurn(s, now); } else s.until = now + TURN_MS; }
      else if (x.a === 'stand') { z.done = true; nextTurn(s, now); }
      else if (x.a === 'dbl' && z.cards.length === 2 && +x.amt === z.bet) { z.bet *= 2; z.dbl = true; z.cards.push(randCard()); z.done = true; nextTurn(s, now); }
      else if (x.a === 'dbl' && +x.amt > 0) T.credit(id, +x.amt, '');
    } else if (x.a === 'dbl' && +x.amt > 0) T.credit(id, +x.amt, '');
  }

  if (s.ph === 'bet') {
    const seated = s.seats.filter(z => z.id), betting = seated.filter(z => z.bet > 0);
    if (!betting.length) s.until = 0;
    else if (now >= s.until || betting.length === seated.length) {
      s.dealer = [randCard(), randCard()];
      s.seats.forEach(z => { if (z.bet > 0) { z.cards = [randCard(), randCard()]; z.done = false; z.res = ''; } });
      s.ph = 'play'; s.turn = -1; nextTurn(s, now);
    }
  } else if (s.ph === 'play') {
    if (now >= s.until && s.turn >= 0) { s.seats[s.turn].done = true; s.seats[s.turn].res = 'Temps écoulé'; nextTurn(s, now); }
  } else if (s.ph === 'dealer' && now >= s.until) {
    const live = s.seats.some(z => z.bet > 0 && bjValue(z.cards) <= 21 && !(z.cards.length === 2 && bjValue(z.cards) === 21 && !z.dbl));
    if (live && bjValue(s.dealer) < 17) { s.dealer.push(randCard()); s.until = now + 900; }
    else {
      const dv = bjValue(s.dealer), dnat = s.dealer.length === 2 && dv === 21;
      s.seats.forEach(z => {
        if (!(z.bet > 0)) return;
        const pv = bjValue(z.cards), nat = z.cards.length === 2 && pv === 21 && !z.dbl;
        let pay = 0, res;
        if (pv > 21) res = 'Perdu (plus de 21)';
        else if (nat && !dnat) { pay = Math.floor(z.bet * 2.5); res = 'Blackjack !'; }
        else if (dnat && !nat) res = 'Blackjack de la banque';
        else if (dv > 21 || pv > dv) { pay = z.bet * 2; res = 'Gagné'; }
        else if (pv === dv) { pay = z.bet; res = 'Égalité'; }
        else res = 'Perdu';
        z.res = res + (pay ? ' · +' + pay : '');
        if (pay) T.credit(z.id, pay, 'au blackjack');
      });
      s.ph = 'res'; s.until = now + 6000;
    }
  } else if (s.ph === 'res' && now >= s.until) {
    s.seats = s.seats.map(z => (z.id ? { ...empty(), id: z.id, n: z.n } : empty()));
    s.dealer = []; s.ph = 'bet'; s.until = 0; s.turn = -1; s.round++;
  }
  if (JSON.stringify(s) !== before || T.s == null) await T.setState(s);
}

let lingering = null;
export function openBlackjack() {
  openModal('Blackjack', 'au blackjack', (b, onClose) => {
    if (!unlocked(G.data, 'blackjack')) return locked(b, 'Le blackjack', unlockLevel('blackjack'));
    if (lingering) lingering(); // une ancienne table encore en train de se fermer
    const T = new Table(G.net, 'blackjack', tick);
    let stake = betValues()[1] || betValues()[0], html = '', sent = '', xpRound = -1, xpDone = 0;
    const timer = setInterval(() => draw(), 500);
    // Empreinte de l'état : une action envoyée n'est renvoyée qu'après une réponse du croupier
    const stateKey = (s, z) => [s.round, s.ph, s.turn, z ? z.bet + ':' + z.cards.length : '-'].join('|');
    let closed = false;
    // En quittant : on garde la table en vie (au besoin comme croupier) jusqu'à ce que notre départ soit traité,
    // pour que la mise ou le tapis revienne bien. La fenêtre, elle, n'est plus redessinée.
    onClose(() => {
      closed = true; clearInterval(timer); T.onState = null; T.act('leave');
      const t0 = Date.now(), stop = () => { clearInterval(iv); if (lingering === stop) lingering = null; T.close(); };
      const iv = setInterval(() => { if (!norm(T.s).seats.some(z => z.id === G.net.id) || Date.now() - t0 > 15000) stop(); }, 300);
      lingering = stop;
    });
    const draw = () => {
      if (closed) return;
      const s = norm(T.s), me = G.net.id, mine = s.seats.findIndex(z => z.id === me), z = s.seats[mine];
      const left = Math.max(0, Math.ceil((s.until - G.net.db.now()) / 1000));
      // XP comptée quand la donne part réellement (une mise reprise ne rapporte rien)
      if (z && z.bet > 0 && s.ph !== 'bet') { if (xpRound !== s.round) { xpRound = s.round; xpDone = 0; } if (z.bet > xpDone) { wagered(z.bet - xpDone); xpDone = z.bet; } }
      const wait = sent && sent === stateKey(s, z);
      const cd = '<span class="cd"></span>';
      const hideHole = s.ph === 'play' || s.ph === 'bet';
      let ctl = '';
      if (mine < 0) ctl = `<p class="lead">Choisis une place libre pour t'asseoir.</p>`;
      else if (s.ph === 'bet' && !z.bet) ctl = `<div class="row"><span>Mise</span>${chipRow(betValues(), stake, 'bet')}<button data-a="bet" ${wait ? 'disabled' : ''}>Miser ${fmt(stake)}</button></div>`;
      else if (s.ph === 'bet') ctl = `<p class="lead">Mise posée. ${s.until ? 'Distribution dans ' + cd + ' s.' : 'En attente des autres joueurs.'}</p>`;
      else if (s.ph === 'play' && s.turn === mine) ctl = `<div class="btns"><button data-a="hit" ${wait ? 'disabled' : ''}>Carte</button><button data-a="stand" ${wait ? 'disabled' : ''}>Je reste</button><button data-a="dbl" ${!wait && z.cards.length === 2 && G.data.chips >= z.bet ? '' : 'disabled'}>Doubler</button><span class="lead">${cd} s</span></div>`;
      else if (s.ph === 'play') ctl = `<p class="lead">C'est au tour de ${esc(s.seats[s.turn]?.n || '…')} (${cd} s).</p>`;
      else ctl = `<p class="lead">${s.ph === 'dealer' ? 'La croupière joue…' : 'Prochaine donne dans ' + cd + ' s.'}</p>`;
      const out = `<div class="felt bj">
        <div class="dealer"><div class="tag">Croupière ${s.dealer.length && !hideHole ? '<small>' + bjValue(s.dealer) + '</small>' : ''}</div>
          <div class="hand">${s.dealer.map((c, i) => cardHTML(c, hideHole && i === 1)).join('') || '<span class="lead">En attente des mises</span>'}</div></div>
        <div class="bjseats">${s.seats.map((x, i) => `<div class="seat${i === mine ? ' mine' : ''}${s.turn === i ? ' turn' : ''}">
          ${x.id ? `<b>${esc(x.n)}</b><small>${x.bet ? 'Mise ' + fmt(x.bet) : 'Pas de mise'}${x.cards.length ? ' · ' + bjValue(x.cards) : ''}</small>
          <div>${x.cards.map(c => cardHTML(c, false, true)).join('')}</div><em>${esc(x.res)}</em>`
          : `<button class="ghost" data-sit="${i}" ${mine >= 0 ? 'disabled' : ''}>S'asseoir</button>`}</div>`).join('')}</div></div>
        ${ctl}<p class="lead small">Blackjack payé 3 pour 2 · La croupière tire jusqu'à 17 · Mise maximale ${fmt(betValues().at(-1))} (selon ton niveau)</p><p class="msg flash">${esc(flashT)}</p>`;
      // On ne redessine que si quelque chose a changé (sinon les clics se perdent)
      if (out !== html) { html = out; b.innerHTML = out; }
      b.querySelectorAll('.cd').forEach(x => { x.textContent = left; });
    };
    let flashT = '';
    const flash = t => { flashT = t; draw(); };
    T.onState = draw; draw();
    b.onclick = e => {
      const c = e.target.closest('[data-bet]'); if (c) { stake = +c.dataset.bet; selChip(b, 'bet', stake); b.querySelector('[data-a="bet"]').textContent = 'Miser ' + fmt(stake); return; }
      const sit = e.target.closest('[data-sit]'); if (sit && !sit.disabled) { T.act('sit', { seat: +sit.dataset.sit, name: G.data.name }); return; }
      const a = e.target.closest('[data-a]'); if (!a || a.disabled) return;
      const A = a.dataset.a, s = norm(T.s), z = s.seats.find(x => x.id === G.net.id);
      if (!z || (sent && sent === stateKey(s, z))) return;
      if (A === 'bet') { if (s.ph !== 'bet' || z.bet) return; if (!bet(stake, false)) { flash('Pas assez de jetons. Passe au guichet.'); return; } T.act('bet', { amt: stake }); }
      else if (A === 'dbl') { if (z.cards.length !== 2 || !bet(z.bet, false)) return; T.act('dbl', { amt: z.bet, u: s.until }); }
      else T.act(A, { u: s.until });
      flashT = ''; sent = stateKey(s, z); a.disabled = true; draw();
    };
  }, { wide: true });
}
